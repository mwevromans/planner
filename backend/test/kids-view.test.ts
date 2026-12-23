import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import type { Db } from '../src/db.js';
import { addDays, today, weekStart } from '../src/dates.js';
import { appWith, as, loginAs, testDb } from './helpers.js';

let db: Db;
let app: ReturnType<typeof appWith>;
let sepp: ReturnType<typeof as>;
let papa: ReturnType<typeof as>;
const t = today();
beforeEach(async () => {
  db = testDb();
  app = appWith(db);
  sepp = as(app, await loginAs(app, 'Sepp'));
  papa = as(app, await loginAs(app, 'Papa'));
});
const card = async (p: object) => (await papa.post('/api/cards', { title: 'Taak', icon: '📚', color: '#fde68a', profileId: 1, ...p })).body.id as number;
const wall = async (date = t) => (await request(app).get(`/api/overview?date=${date}`)).body.members.find((m: any) => m.profile.id === 1);
const goal = (token: string, kid: number, rewardId: number | null) => request(app).put(`/api/kids/${kid}/goal`).set('Authorization', `Bearer ${token}`).send({ rewardId });

describe('nog te doen en verlopen', () => {
  it('ongeplande taak staat vandaag op het gezinsscherm, niet op andere dagen; afgevinkt blijft hij die dag staan', async () => {
    const id = await card({ deadline: addDays(t, 2) });
    expect((await wall()).todo.map((c: any) => c.id)).toEqual([id]);
    expect((await wall(addDays(t, 1))).todo).toEqual([]);
    await sepp.post(`/api/cards/${id}/done`);
    expect((await wall()).todo).toHaveLength(1);
    db.prepare('update cards set done_at=? where id=?').run(`${addDays(t, -2)}T10:00:00.000Z`, id);
    expect((await wall()).todo).toEqual([]);
  });
  it('na meer dan een week te laat verdwijnt een taak bij het kind en ziet de ouder hem bij verlopen', async () => {
    const net = await card({ deadline: addDays(t, -7) });
    const oud = await card({ deadline: addDays(t, -8) });
    const week = async () => (await sepp.get(`/api/kids/1/week?start=${weekStart(t)}`)).body.stack.map((c: any) => c.id);
    expect(await week()).toEqual([net]);
    expect((await wall()).todo.map((c: any) => c.id)).toEqual([net]);
    expect((await papa.get('/api/approvals')).body.expired.map((c: any) => [c.id, c.profile.name])).toEqual([[oud, 'Sepp']]);
    await papa.patch(`/api/cards/${oud}`, { deadline: addDays(t, 3) });
    expect(await week()).toEqual([net, oud]);
    expect((await papa.get('/api/approvals')).body.expired).toEqual([]);
  });
  it('eigen taken van een ouder verlopen niet', async () => {
    await card({ profileId: 3, deadline: addDays(t, -30) });
    expect((await papa.get('/api/approvals')).body.expired).toEqual([]);
  });
});

describe('sterren onderweg en spaardoel', () => {
  it('afgevinkt telt als onderweg tot een ouder keurt', async () => {
    const id = await card({ points: 4 });
    await sepp.post(`/api/cards/${id}/done`);
    expect(await wall()).toMatchObject({ balance: 0, pending: 4 });
    expect((await sepp.get(`/api/kids/1/week?start=${weekStart(t)}`)).body).toMatchObject({ balance: 0, pending: 4 });
    await papa.post(`/api/cards/${id}/approve`);
    expect(await wall()).toMatchObject({ balance: 4, pending: 0 });
  });
  it('kind kiest een spaardoel, voortgang telt mee, wissen kan, niet voor een ander', async () => {
    const token = await loginAs(app, 'Sepp');
    const id = await card({ points: 12 });
    await sepp.post(`/api/cards/${id}/done`);
    await papa.post(`/api/cards/${id}/approve`);
    expect((await goal(token, 1, 2)).body.goal).toEqual({ rewardId: 2, title: 'Film kiezen', icon: '🎬', cost: 30, saved: 12 });
    expect((await wall()).goal.saved).toBe(12);
    expect((await goal(token, 2, 2)).status).toBe(403);
    expect((await goal(token, 1, 99)).status).toBe(404);
    await papa.patch('/api/rewards/2', { active: false });
    expect((await wall()).goal).toBeNull();
    expect((await goal(token, 1, null)).body.goal).toBeNull();
  });
  it('beloning met spaardoel kan verwijderd worden', async () => {
    await goal(await loginAs(app, 'Sepp'), 1, 2);
    expect((await papa.del('/api/rewards/2')).status).toBe(204);
    expect((await wall()).goal).toBeNull();
  });
});
