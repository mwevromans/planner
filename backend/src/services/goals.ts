import type { Db } from '../db.js';
import { PlannerError } from '../types.js';
import { balance, reserved } from './points.js';
import { getReward } from './rewards.js';

export interface Goal { rewardId: number; title: string; icon: string; cost: number; saved: number }

/** Beloning waar een kind voor spaart, met wat er al vrij te besteden is. */
export function goalFor(db: Db, profileId: number): Goal | null {
  const r = db.prepare('select w.* from goals g join rewards w on w.id=g.reward_id where g.profile_id=? and w.active=1').get(profileId) as
    { id: number; title: string; icon: string; cost: number } | undefined;
  if (!r) return null;
  const free = Math.max(0, balance(db, profileId) - reserved(db, profileId));
  return { rewardId: r.id, title: r.title, icon: r.icon, cost: r.cost, saved: Math.min(free, r.cost) };
}

export function setGoal(db: Db, profileId: number, rewardId: number | null): Goal | null {
  if (rewardId === null) db.prepare('delete from goals where profile_id=?').run(profileId);
  else {
    if (!getReward(db, rewardId).active) throw new PlannerError(404, 'Beloning niet gevonden');
    db.prepare('insert or replace into goals(profile_id, reward_id) values (?,?)').run(profileId, rewardId);
  }
  return goalFor(db, profileId);
}
