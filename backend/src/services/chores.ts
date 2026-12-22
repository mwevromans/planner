import { z } from 'zod';
import type { Db } from '../db.js';
import { addDays, nowIso, today, weekday } from '../dates.js';
import { PlannerError, type Card, type Chore, type Profile } from '../types.js';
import { isParent } from '../auth.js';
import { getProfile } from './profiles.js';

const CARD_COLOR = '#fde68a';

export const choreInput = z.object({
  title: z.string().trim().min(1).max(80),
  icon: z.string().min(1).max(8),
  points: z.number().int().min(0).max(1000),
  /** null = alle kinderen. */
  profileId: z.number().int().nullable(),
  active: z.boolean(),
  /** Leeg = los klusje, alleen op dagen waarop een ouder het inplant. */
  weekdays: z.array(z.number().int().min(1).max(7)),
});
export const chorePatch = choreInput.partial();

export interface DayChore { id: number; title: string; icon: string; points: number; done_at: string | null; approved_at: string | null }

export function listChores(db: Db): Chore[] {
  return db.prepare('select * from chores order by active desc, id').all() as unknown as Chore[];
}

function getChore(db: Db, id: number): Chore {
  const c = db.prepare('select * from chores where id=?').get(id) as unknown as Chore | undefined;
  if (!c) throw new PlannerError(404, 'Klusje niet gevonden');
  return c;
}

const daysJson = (days: number[]) => JSON.stringify([...new Set(days)].sort());

function getKid(db: Db, id: number): Profile {
  const p = getProfile(db, id);
  if (p.role !== 'kid') throw new PlannerError(400, 'Klusjes zijn alleen voor kinderen');
  return p;
}

export function createChore(db: Db, input: z.infer<typeof choreInput>): Chore {
  if (input.profileId !== null) getKid(db, input.profileId);
  const r = db.prepare('insert into chores(title, icon, points, profile_id, active, weekdays) values (?,?,?,?,?,?)')
    .run(input.title, input.icon, input.points, input.profileId, input.active ? 1 : 0, daysJson(input.weekdays));
  return getChore(db, Number(r.lastInsertRowid));
}

export function updateChore(db: Db, id: number, patch: z.infer<typeof chorePatch>): Chore {
  const cur = getChore(db, id);
  if (patch.profileId != null) getKid(db, patch.profileId);
  db.prepare('update chores set title=?, icon=?, points=?, profile_id=?, active=?, weekdays=? where id=?').run(
    patch.title ?? cur.title, patch.icon ?? cur.icon, patch.points ?? cur.points,
    patch.profileId === undefined ? cur.profile_id : patch.profileId,
    patch.active === undefined ? cur.active : patch.active ? 1 : 0,
    patch.weekdays === undefined ? cur.weekdays : daysJson(patch.weekdays), id,
  );
  return getChore(db, id);
}

/** Wat al is afgevinkt blijft staan, met de verdiende sterren. */
export function deleteChore(db: Db, id: number): void {
  getChore(db, id);
  db.prepare('delete from chores where id=?').run(id);
}

const isFor = (c: Chore, kidId: number) => !!c.active && (c.profile_id === null || c.profile_id === kidId);
const repeatsOn = (c: Chore, date: string) => (JSON.parse(c.weekdays) as number[]).includes(weekday(date));

/** Zet een klusje voor één dag wel of niet op de lijst van een kind, los van de herhaling. */
export function planChore(db: Db, kidId: number, choreId: number, date: string, shown: boolean): DayChore[] {
  const kid = getKid(db, kidId);
  const chore = getChore(db, choreId);
  if (!isFor(chore, kid.id)) throw new PlannerError(404, 'Klusje niet gevonden');
  if (shown === repeatsOn(chore, date)) {
    db.prepare('delete from chore_days where chore_id=? and profile_id=? and date=?').run(chore.id, kid.id, date);
  } else {
    db.prepare('insert or replace into chore_days(chore_id, profile_id, date, shown) values (?,?,?,?)').run(chore.id, kid.id, date, shown ? 1 : 0);
  }
  return choresForDay(db, kid.id, date);
}

/** Klusjes van een kind op een dag: volgens herhaling en dagplanning, plus wat die dag is afgevinkt en intussen uit staat of weg is. */
export function choresForDay(db: Db, kidId: number, date: string): DayChore[] {
  const ticked = db
    .prepare('select * from cards where profile_id=? and origin_date=? and chore_id is not null and done_at is not null')
    .all(kidId, date) as unknown as (Card & { chore_id: number })[];
  const planned = new Map((db.prepare('select chore_id, shown from chore_days where profile_id=? and date=?').all(kidId, date) as { chore_id: number; shown: number }[])
    .map((r) => [r.chore_id, !!r.shown]));
  const out = new Map<number, DayChore>();
  for (const c of listChores(db)) {
    if (isFor(c, kidId) && (planned.get(c.id) ?? repeatsOn(c, date))) {
      out.set(c.id, { id: c.id, title: c.title, icon: c.icon, points: c.points, done_at: null, approved_at: null });
    }
  }
  for (const t of ticked) {
    out.set(t.chore_id, { id: t.chore_id, title: t.title, icon: t.icon, points: t.points, done_at: t.done_at, approved_at: t.approved_at });
  }
  return [...out.values()].sort((a, b) => a.id - b.id);
}

/**
 * Een afgevinkt klusje is een kaart met chore_id en zonder geplande dag. Zo lopen goedkeuren en
 * sterren via de bestaande weg, en blijven het weekbord en de streak er buiten.
 */
export function setChoreDone(db: Db, user: Profile, kidId: number, choreId: number, date: string, done: boolean): DayChore[] {
  const kid = getKid(db, kidId);
  const t = today();
  // Gisteren mag ook: "zelfstandig gaan slapen" vink je pas de volgende ochtend af.
  if (date > t || (!isParent(user) && date < addDays(t, -1))) throw new PlannerError(400, 'Afvinken kan alleen voor vandaag en gisteren');
  if (done) {
    if (!choresForDay(db, kid.id, date).some((c) => c.id === choreId)) throw new PlannerError(404, 'Dit klusje staat niet op deze dag');
    const chore = getChore(db, choreId);
    db.prepare(
      `insert into cards(profile_id, title, icon, color, points, created_by, chore_id, origin_date, done_at) values (?,?,?,?,?,?,?,?,?)
       on conflict(chore_id, profile_id, origin_date) do update
         set title=excluded.title, icon=excluded.icon, points=excluded.points, done_at=excluded.done_at where done_at is null`,
    ).run(kid.id, chore.title, chore.icon, CARD_COLOR, chore.points, user.id, chore.id, date, nowIso());
  } else {
    const card = db.prepare('select * from cards where chore_id=? and profile_id=? and origin_date=?').get(choreId, kid.id, date) as unknown as Card | undefined;
    if (card?.approved_at && !isParent(user)) throw new PlannerError(409, 'Al goedgekeurd door papa of mama');
    if (card) db.prepare('delete from cards where id=?').run(card.id);
  }
  return choresForDay(db, kid.id, date);
}
