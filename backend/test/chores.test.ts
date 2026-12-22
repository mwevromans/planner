import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { addDays, today, weekday } from '../src/dates.js';
import type { Db } from '../src/db.js';
import { balance } from '../src/services/points.js';
import { appWith, as, loginAs, testDb } from './helpers.js';

let db: Db;
let app: ReturnType<typeof appWith>;
let sepp: ReturnType<typeof as>;
let papa: ReturnType<typeof as>;
const t = today();
const klus = { title: 'Hond uitlaten', icon: '🐕', points: 3, profileId: null as number | null, active: true, weekdays: [1, 2, 3, 4, 5, 6, 7] };

beforeEach(async () => {
  db = testDb();
  db.exec('delete from chores');
  app = appWith(db);
  sepp = as(app, await loginAs(app, 'Sepp'));
  papa = as(app, await loginAs(app, 'Papa'));
});
const make = async (p: Partial<typeof klus> = {}) => (await papa.post('/api/chores', { ...klus, ...p })).body.id as number;
const tick = (token: string, kid: number, id: number, date: string, done: boolean) =>
  request(app).put(`/api/kids/${kid}/chores/${id}`).set('Authorization', `Bearer ${token}`).send({ date, done });

describe('klusjes', () => {
  let ts: string; let tp: string;
  beforeEach(async () => { ts = await loginAs(app, 'Sepp'); tp = await loginAs(app, 'Papa'); });

  it('nieuwe database begint met voorbeelden; verwijderde voorbeelden komen niet terug', () => {
    expect((testDb().prepare('select count(*) as n from chores').get() as any).n).toBe(5);
    expect((db.prepare('select count(*) as n from chores').get() as any).n).toBe(0);
  });
  it('alleen een ouder beheert', async () => {
    const id = await make();
    expect((await sepp.get('/api/chores')).status).toBe(403);
    expect((await sepp.post('/api/chores', klus)).status).toBe(403);
    expect((await sepp.patch(`/api/chores/${id}`, { points: 99 })).status).toBe(403);
    expect((await sepp.del(`/api/chores/${id}`)).status).toBe(403);
    expect((await papa.patch(`/api/chores/${id}`, { points: 4 })).body).toMatchObject({ title: 'Hond uitlaten', points: 4, active: 1, profile_id: null });
    expect((await papa.post('/api/chores', { ...klus, profileId: 3 })).status).toBe(400);
  });
  it('overzicht toont klusjes per kind, niet bij ouders; uitgezette niet', async () => {
    await make(); await make({ title: 'Slapen', profileId: 2 }); await make({ title: 'Uit', active: false });
    const m = Object.fromEntries((await request(app).get(`/api/overview?date=${t}`)).body.members.map((x: any) => [x.profile.name, x.chores.map((c: any) => c.title)]));
    expect(m).toEqual({ Gezin: [], Sepp: ['Hond uitlaten'], Liz: ['Hond uitlaten', 'Slapen'], Papa: [], Mama: [] });
  });
  it('afvinken wacht op ouder, daarna sterren; niet op stapel, bord of streak', async () => {
    const id = await make();
    const r = await tick(ts, 1, id, t, true);
    expect(r.status).toBe(200);
    expect(r.body[0].done_at).toBeTruthy();
    await tick(ts, 1, id, t, true);
    expect(balance(db, 1)).toBe(0);
    const pending = (await papa.get('/api/approvals')).body.cards;
    expect(pending).toHaveLength(1);
    await papa.post(`/api/cards/${pending[0].id}/approve`);
    expect(balance(db, 1)).toBe(3);
    const s = (await request(app).get('/api/kids/1/summary')).body;
    expect(s).toMatchObject({ toPlan: 0, todayTotal: 0, streak: 0 });
    expect((await tick(ts, 1, id, t, false)).status).toBe(409);
    // Volgende dag weer een verse lijst; de ander heeft een eigen vinkje.
    expect((await request(app).get(`/api/overview?date=${addDays(t, 1)}`)).body.members[1].chores[0].done_at).toBeNull();
    expect((await request(app).get(`/api/overview?date=${t}`)).body.members[2].chores[0].done_at).toBeNull();
  });
  it('terugdraaien, en opnieuw afvinken na afwijzen', async () => {
    const id = await make();
    await tick(ts, 1, id, t, true);
    expect((await tick(ts, 1, id, t, false)).body[0].done_at).toBeNull();
    await tick(ts, 1, id, t, true);
    await papa.post(`/api/cards/${(await papa.get('/api/approvals')).body.cards[0].id}/reject`);
    expect((await sepp.get('/api/kids/1/chores')).body[0].done_at).toBeNull();
    expect((await sepp.get(`/api/kids/1/week?start=2026-09-07`)).body.stack).toEqual([]);
    expect((await tick(ts, 1, id, t, true)).body[0].done_at).toBeTruthy();
  });
  it('gisteren mag, eerder of morgen niet; niet voor een ander', async () => {
    const id = await make(); const liz = await make({ profileId: 2 });
    expect((await tick(ts, 1, id, addDays(t, -1), true)).status).toBe(200);
    expect((await tick(ts, 1, id, addDays(t, -2), true)).status).toBe(400);
    expect((await tick(tp, 1, id, addDays(t, 1), true)).status).toBe(400);
    expect((await tick(ts, 2, id, t, true)).status).toBe(403);
    expect((await tick(ts, 1, liz, t, true)).status).toBe(404);
  });
  it('herhaling: alleen op de gekozen weekdagen', async () => {
    const wd = weekday(t);
    const id = await make({ weekdays: [wd] });
    expect((await sepp.get(`/api/kids/1/chores?date=${t}`)).body).toHaveLength(1);
    expect((await sepp.get(`/api/kids/1/chores?date=${addDays(t, 7)}`)).body).toHaveLength(1);
    expect((await sepp.get(`/api/kids/1/chores?date=${addDays(t, 1)}`)).body).toHaveLength(0);
    expect((await tick(ts, 1, id, addDays(t, -1), true)).status).toBe(404);
    expect((await papa.patch(`/api/chores/${id}`, { points: 5 })).body.weekdays).toBe(`[${wd}]`);
    expect((await papa.post('/api/chores', { ...klus, weekdays: [8] })).status).toBe(400);
  });
  it('los klusje staat er alleen op de ingeplande dag en alleen bij dat kind', async () => {
    const id = await make({ weekdays: [] });
    const plan = (who: string, kid: number, c: number, date: string, shown: boolean) =>
      request(app).put(`/api/kids/${kid}/chores/${c}/plan`).set('Authorization', `Bearer ${who}`).send({ date, shown });
    expect((await sepp.get('/api/kids/1/chores')).body).toEqual([]);
    expect((await plan(ts, 1, id, t, true)).status).toBe(403);
    expect((await plan(tp, 1, id, t, true)).body.map((c: any) => c.id)).toEqual([id]);
    expect((await papa.get('/api/kids/2/chores')).body).toEqual([]);
    expect((await sepp.get(`/api/kids/1/chores?date=${addDays(t, 1)}`)).body).toEqual([]);
    expect((await tick(ts, 1, id, t, true)).status).toBe(200);
    const liz = await make({ profileId: 2 });
    expect((await plan(tp, 1, liz, t, true)).status).toBe(404);
  });
  it('herhalend klusje kan er één dag af en weer op', async () => {
    const id = await make();
    const plan = (shown: boolean) => request(app).put(`/api/kids/1/chores/${id}/plan`).set('Authorization', `Bearer ${tp}`).send({ date: t, shown });
    expect((await plan(false)).body).toEqual([]);
    expect((await tick(ts, 1, id, t, true)).status).toBe(404);
    expect((await sepp.get(`/api/kids/1/chores?date=${addDays(t, 1)}`)).body).toHaveLength(1);
    expect((await papa.get('/api/kids/2/chores')).body).toHaveLength(1);
    expect((await plan(true)).body).toHaveLength(1);
    expect((db.prepare('select count(*) as n from chore_days').get() as any).n).toBe(0);
  });
  it('verwijderen laat verdiende sterren staan en een nieuw klusje erft geen vinkje', async () => {
    const id = await make();
    await tick(tp, 1, id, t, true);
    await papa.post(`/api/cards/${(await papa.get('/api/approvals')).body.cards[0].id}/approve`);
    expect((await papa.del(`/api/chores/${id}`)).status).toBe(204);
    expect(balance(db, 1)).toBe(3);
    const nieuw = await make({ title: 'Nieuw' });
    expect(nieuw).not.toBe(id);
    const list = (await sepp.get('/api/kids/1/chores')).body;
    expect(list.find((c: any) => c.id === nieuw).done_at).toBeNull();
  });
});
