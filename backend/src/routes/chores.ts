import { Router } from 'express';
import { z } from 'zod';
import type { Db } from '../db.js';
import { canAccess, requireAuth, requireParent, type AuthedRequest } from '../auth.js';
import { isIsoDate, today } from '../dates.js';
import { PlannerError } from '../types.js';
import { choreInput, chorePatch, choresForDay, createChore, deleteChore, listChores, planChore, setChoreDone, updateChore } from '../services/chores.js';
import { idParam } from './util.js';

const date = z.string().refine(isIsoDate, 'Datum moet YYYY-MM-DD zijn');
const tick = z.object({ date, done: z.boolean() });
const plan = z.object({ date, shown: z.boolean() });

export function choreRoutes(db: Db) {
  const r = Router();
  r.use(requireAuth(db));
  const user = (req: unknown) => (req as AuthedRequest).user;

  r.get('/chores', requireParent, (_req, res) => res.json(listChores(db)));
  r.post('/chores', requireParent, (req, res) => res.status(201).json(createChore(db, choreInput.parse(req.body))));
  r.patch('/chores/:id', requireParent, (req, res) => res.json(updateChore(db, idParam(req), chorePatch.parse(req.body))));
  r.delete('/chores/:id', requireParent, (req, res) => { deleteChore(db, idParam(req)); res.status(204).end(); });

  r.get('/kids/:id/chores', (req, res) => {
    const kidId = idParam(req);
    if (!canAccess(user(req), kidId)) throw new PlannerError(403, 'Dat is niet jouw bord');
    const date = typeof req.query.date === 'string' ? req.query.date : today();
    if (!isIsoDate(date)) throw new PlannerError(400, 'date moet YYYY-MM-DD zijn');
    res.json(choresForDay(db, kidId, date));
  });
  r.put('/kids/:id/chores/:choreId', (req, res) => {
    const kidId = idParam(req);
    if (!canAccess(user(req), kidId)) throw new PlannerError(403, 'Dat is niet jouw bord');
    const { date, done } = tick.parse(req.body);
    res.json(setChoreDone(db, user(req), kidId, Number(req.params.choreId), date, done));
  });
  r.put('/kids/:id/chores/:choreId/plan', requireParent, (req, res) => {
    const { date, shown } = plan.parse(req.body);
    res.json(planChore(db, idParam(req), Number(req.params.choreId), date, shown));
  });
  return r;
}
