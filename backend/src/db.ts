import type { DatabaseSync as DatabaseSyncType } from 'node:sqlite';

// Via getBuiltinModule zodat bundelaars (vitest/vite) de module niet proberen te resolven.
const { DatabaseSync } = process.getBuiltinModule('node:sqlite') as typeof import('node:sqlite');
export type Db = DatabaseSyncType;

const SCHEMA = `
create table if not exists profiles(
  id integer primary key,
  name text not null,
  avatar text not null,
  color text not null,
  role text not null check(role in ('kid','parent','family')),
  pin text,
  density text not null default 'normal',
  sort integer not null default 0,
  tag text
);
create table if not exists recurrences(
  id integer primary key,
  profile_id integer not null references profiles(id) on delete cascade,
  title text not null,
  icon text not null,
  color text not null,
  points integer not null default 0,
  weekdays text not null,
  day_part text not null,
  time text,
  active integer not null default 1,
  created_by integer not null
);
create table if not exists cards(
  id integer primary key,
  profile_id integer not null references profiles(id) on delete cascade,
  title text not null,
  icon text not null,
  color text not null,
  points integer not null default 0,
  deadline text,
  planned_date text,
  day_part text,
  time text,
  notes text not null default '',
  created_by integer not null,
  recurrence_id integer references recurrences(id) on delete set null,
  origin_date text,
  skipped integer not null default 0,
  done_at text,
  approved_at text,
  approved_by integer,
  created_at text not null default (datetime('now')),
  unique(recurrence_id, origin_date)
);
create table if not exists chores(
  id integer primary key autoincrement,
  title text not null,
  icon text not null,
  points integer not null default 0,
  profile_id integer references profiles(id) on delete cascade,
  active integer not null default 1,
  weekdays text not null default '[1,2,3,4,5,6,7]'
);
create table if not exists chore_days(
  chore_id integer not null references chores(id) on delete cascade,
  profile_id integer not null references profiles(id) on delete cascade,
  date text not null,
  shown integer not null,
  primary key(chore_id, profile_id, date)
);
create table if not exists rewards(
  id integer primary key,
  title text not null,
  icon text not null,
  cost integer not null,
  active integer not null default 1
);
create table if not exists external_events(
  id integer primary key,
  uid text not null,
  profile_id integer not null,
  title text not null,
  date text not null,
  day_part text not null,
  time text,
  all_day integer not null default 0,
  location text not null default '',
  synced_at text not null
);
create index if not exists external_events_date on external_events(profile_id, date);
create table if not exists external_icons(
  profile_id integer not null,
  title text not null,
  icon text not null,
  primary key(profile_id, title)
);
create table if not exists external_done(
  profile_id integer not null,
  uid text not null,
  date text not null,
  done_at text not null,
  title text not null default '',
  points integer,
  approved_at text,
  approved_by integer,
  primary key(profile_id, uid, date)
);
create table if not exists family_hidden(
  title text primary key
);
create table if not exists external_points(
  profile_id integer not null,
  title text not null,
  points integer not null,
  primary key(profile_id, title)
);
create table if not exists external_points_once(
  profile_id integer not null,
  uid text not null,
  date text not null,
  points integer not null,
  primary key(profile_id, uid, date)
);
create table if not exists sessions(
  token text primary key,
  profile_id integer not null references profiles(id) on delete cascade,
  created_at text not null default (datetime('now'))
);
create table if not exists tutor_settings(
  profile_id integer primary key references profiles(id) on delete cascade,
  enabled integer not null default 1,
  daily_cap integer not null default 40,
  engine text not null default 'claude',
  extra_prompt text not null default '',
  voice integer not null default 0
);
create table if not exists tutor_conversations(
  id integer primary key,
  profile_id integer not null references profiles(id) on delete cascade,
  engine text not null,
  session_id text,
  card_title text,
  started_at text not null default (datetime('now')),
  last_at text not null default (datetime('now')),
  read_by_parent integer not null default 0
);
create table if not exists tutor_messages(
  id integer primary key,
  conversation_id integer not null references tutor_conversations(id) on delete cascade,
  role text not null check(role in ('kid','tutor')),
  text text not null,
  created_at text not null default (datetime('now'))
);
create table if not exists tutor_requests(
  id integer primary key,
  profile_id integer not null references profiles(id) on delete cascade,
  date text not null,
  requested_at text not null,
  granted integer not null default 0,
  decided_at text,
  decided_by integer
);
create index if not exists tutor_messages_conv on tutor_messages(conversation_id, id);
create table if not exists goals(
  profile_id integer primary key references profiles(id) on delete cascade,
  reward_id integer not null references rewards(id) on delete cascade
);
create table if not exists redemptions(
  id integer primary key,
  profile_id integer not null references profiles(id) on delete cascade,
  reward_id integer not null references rewards(id),
  cost integer not null,
  requested_at text not null default (datetime('now')),
  approved_at text,
  approved_by integer,
  denied_at text
);
`;

export function openDb(path: string): Db {
  const db = new DatabaseSync(path);
  db.exec('pragma journal_mode = wal; pragma foreign_keys = on;');
  const hadChores = !!db.prepare("select 1 from sqlite_master where type='table' and name='chores'").get();
  db.exec(SCHEMA);
  migrate(db);
  if (!hadChores) seedChores(db);
  seed(db);
  return db;
}

/** Databases van vóór het gezinsprofiel kennen de rol 'family' nog niet in de check-constraint. */
function migrate(db: Db) {
  const cols = (db.prepare('pragma table_info(profiles)').all() as { name: string }[]).map((c) => c.name);
  if (!cols.includes('tag')) db.exec('alter table profiles add column tag text');
  const ccols = (db.prepare('pragma table_info(cards)').all() as { name: string }[]).map((c) => c.name);
  if (!ccols.includes('chore_id')) db.exec('alter table cards add column chore_id integer');
  db.exec('create unique index if not exists cards_chore_day on cards(chore_id, profile_id, origin_date)');
  const chcols = (db.prepare('pragma table_info(chores)').all() as { name: string }[]).map((c) => c.name);
  if (!chcols.includes('weekdays')) db.exec("alter table chores add column weekdays text not null default '[1,2,3,4,5,6,7]'");
  const tcols = (db.prepare('pragma table_info(tutor_settings)').all() as { name: string }[]).map((c) => c.name);
  if (tcols.length && !tcols.includes('voice')) db.exec('alter table tutor_settings add column voice integer not null default 0');
  const dcols = (db.prepare('pragma table_info(external_done)').all() as { name: string }[]).map((c) => c.name);
  if (!dcols.includes('approved_at')) {
    db.exec(`alter table external_done add column title text not null default '';
      alter table external_done add column points integer;
      alter table external_done add column approved_at text;
      alter table external_done add column approved_by integer;`);
  }
  const sql = (db.prepare("select sql from sqlite_master where type='table' and name='profiles'").get() as { sql: string }).sql;
  if (sql.includes("'family'")) return;
  db.exec(`
    pragma foreign_keys = off;
    begin;
    create table profiles_new(
      id integer primary key,
      name text not null,
      avatar text not null,
      color text not null,
      role text not null check(role in ('kid','parent','family')),
      pin text,
      density text not null default 'normal',
      sort integer not null default 0,
      tag text
    );
    insert into profiles_new select id, name, avatar, color, role, pin, density, sort, tag from profiles;
    drop table profiles;
    alter table profiles_new rename to profiles;
    commit;
    pragma foreign_keys = on;
  `);
}

/** Eenmalig bij het aanmaken van de tabel; wat een ouder daarna weggooit komt niet terug. */
function seedChores(db: Db) {
  const ins = db.prepare('insert into chores(title, icon, points) values (?,?,1)');
  ins.run('Vaatwasser inruimen', '🍽️');
  ins.run('Bordje opgeruimd', '🥣');
  ins.run('Meegeholpen met afruimen', '🧽');
  ins.run('Kamer gepoetst', '🧹');
  ins.run('Zelfstandig gaan slapen', '😴');
}

function seed(db: Db) {
  const count = (db.prepare("select count(*) as n from profiles where role <> 'family'").get() as { n: number }).n;
  if (count > 0) { ensureFamilyProfile(db); return; }
  const ins = db.prepare(
    'insert into profiles(name, avatar, color, role, pin, density, sort, tag) values (?,?,?,?,?,?,?,?)',
  );
  ins.run('Sepp', '🦖', '#7dd3fc', 'kid', null, 'normal', 1, 's');
  ins.run('Liz', '🦄', '#f9a8d4', 'kid', null, 'simple', 2, 'l');
  ins.run('Papa', '👨', '#a7f3d0', 'parent', '1234', 'normal', 3, null);
  ins.run('Mama', '👩', '#fde68a', 'parent', '1234', 'normal', 4, null);
  const rew = db.prepare('insert into rewards(title, icon, cost) values (?,?,?)');
  rew.run('Half uur extra schermtijd', '📱', 20);
  rew.run('Film kiezen', '🎬', 30);
  rew.run('Kiezen wat we eten', '🍕', 40);
  ensureFamilyProfile(db);
}

/** Eén systeemprofiel "Gezin" voor familie-evenementen; bestaande databases krijgen het er bij. */
function ensureFamilyProfile(db: Db) {
  const has = (db.prepare("select count(*) as n from profiles where role='family'").get() as { n: number }).n;
  if (has > 0) return;
  db.prepare("insert into profiles(name, avatar, color, role, pin, density, sort) values ('Gezin','🏠','#fecaca','family',null,'normal',0)").run();
}

export function familyProfileId(db: Db): number {
  return (db.prepare("select id from profiles where role='family' limit 1").get() as { id: number }).id;
}
