import { familyProfileId, type Db } from '../db.js';
import { addDays, localDate, today } from '../dates.js';
import type { Card } from '../types.js';
import { balance, pendingPoints, streak } from './points.js';
import { goalFor, type Goal } from './goals.js';
import { materializeWeek } from './recurrences.js';
import { externalCards } from './caldav.js';

export interface WeekView {
  weekStart: string;
  cards: Card[];
  stack: Card[];
  /** Familie-evenementen in deze week (alleen-lezen op een persoonlijk bord). */
  family: Card[];
  balance: number;
  /** Sterren van afgevinkte taken die nog op een ouder wachten. */
  pending: number;
  goal: Goal | null;
  streak: number;
}

const ORDER = `order by planned_date, case day_part when 'ochtend' then 1 when 'middag' then 2 when 'namiddag' then 3 else 4 end, time is null, time, id`;

const PART_RANK: Record<string, number> = { ochtend: 1, middag: 2, namiddag: 3, avond: 4 };

/** Eigen kaarten plus alleen-lezen afspraken uit de gekoppelde agenda, op dag, dagdeel en tijd. */
export function cardsForRange(db: Db, profileId: number, from: string, toExclusive: string): Card[] {
  const cards = ownAndExternal(db, profileId, from, toExclusive);
  if (profileId !== familyProfileId(db)) return cards;
  const hidden = new Set((db.prepare('select title from family_hidden').all() as { title: string }[]).map((r) => r.title));
  return cards.map((c) => ({ ...c, kids_hidden: hidden.has(c.title) }));
}

/** Gezinsafspraak met deze titel wel of niet tonen op de borden van de kinderen. */
export function setFamilyHidden(db: Db, title: string, hidden: boolean): void {
  if (hidden) db.prepare('insert or ignore into family_hidden(title) values (?)').run(title);
  else db.prepare('delete from family_hidden where title=?').run(title);
}

function ownAndExternal(db: Db, profileId: number, from: string, toExclusive: string): Card[] {
  const own = db
    .prepare(`select * from cards where profile_id=? and skipped=0 and planned_date >= ? and planned_date < ? ${ORDER}`)
    .all(profileId, from, toExclusive) as unknown as Card[];
  const ext = externalCards(db, profileId, from, toExclusive);
  if (ext.length === 0) return own;
  return [...own, ...ext].sort((a, b) =>
    (a.planned_date ?? '').localeCompare(b.planned_date ?? '')
    || PART_RANK[a.day_part ?? ''] - PART_RANK[b.day_part ?? '']
    || Number(a.time === null) - Number(b.time === null)
    || (a.time ?? '').localeCompare(b.time ?? ''));
}

const EXPIRED_AFTER_DAYS = 7;
/** Taak van een kind op de stapel die al langer dan een week te laat is; daar beslist een ouder over. */
const EXPIRED = `done_at is null and deadline is not null and deadline < ? and profile_id in (select id from profiles where role='kid')`;
const STACK = 'skipped=0 and planned_date is null and chore_id is null';
const expiryLimit = () => addDays(today(), -EXPIRED_AFTER_DAYS);

export function stackFor(db: Db, profileId: number): Card[] {
  return db
    .prepare(`select * from cards where profile_id=? and ${STACK} and not (${EXPIRED}) order by deadline is null, deadline, id`)
    .all(profileId, expiryLimit()) as unknown as Card[];
}

export function expiredCards(db: Db): Card[] {
  return db.prepare(`select * from cards where ${STACK} and ${EXPIRED} order by deadline, id`).all(expiryLimit()) as unknown as Card[];
}

/** Voor het gezinsscherm: wat nog open ligt, plus wat vandaag is afgevinkt (om terug te kunnen draaien). */
export function todoFor(db: Db, profileId: number): Card[] {
  return stackFor(db, profileId).filter((c) => !c.done_at || localDate(c.done_at) === today());
}

export function getWeek(db: Db, profileId: number, weekStart: string): WeekView {
  materializeWeek(db, profileId, weekStart);
  const fam = familyProfileId(db);
  if (fam !== profileId) materializeWeek(db, fam, weekStart);
  return {
    weekStart,
    cards: cardsForRange(db, profileId, weekStart, addDays(weekStart, 7)),
    stack: stackFor(db, profileId),
    family: fam === profileId ? [] : cardsForRange(db, fam, weekStart, addDays(weekStart, 7)).filter((c) => !c.kids_hidden),
    balance: balance(db, profileId),
    pending: pendingPoints(db, profileId),
    goal: goalFor(db, profileId),
    streak: streak(db, profileId, today()),
  };
}
