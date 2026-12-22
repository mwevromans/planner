import { useCallback, useEffect, useState } from 'react';
import { api } from '../../api';
import { IconPicker } from '../../components/CardForm';
import { addDays, DOW, longDate, today } from '../../dates';
import type { Chore, DayChore, Profile } from '../../types';

const EVERY_DAY = [1, 2, 3, 4, 5, 6, 7];

function daysLabel(days: number[]): string {
  if (days.length === 0) return 'los klusje';
  if (days.length === 7) return '🔁 elke dag';
  return `🔁 ${days.map((d) => DOW[d - 1]).join(', ')}`;
}

export function Chores({ kids }: { kids: Profile[] }) {
  const [chores, setChores] = useState<Chore[]>([]);
  const [edit, setEdit] = useState<Chore | 'new' | null>(null);
  const load = useCallback(() => api.chores().then(setChores), []);
  useEffect(() => { load(); }, [load]);
  const who = (c: Chore) => { const k = kids.find((p) => p.id === c.profile_id); return k ? `${k.avatar} ${k.name}` : 'Alle kinderen'; };

  return (
    <div className="section">
      <DayPlan kids={kids} chores={chores} />
      <div className="box" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <h2>🧽 Alle klusjes</h2>
        <p className="muted" style={{ margin: 0, fontWeight: 600 }}>Kies per klusje op welke dagen het terugkomt. Een los klusje plan je hierboven zelf in. De sterren tellen mee zodra jij ze goedkeurt bij "Keuren".</p>
        {chores.map((c) => (
          <div key={c.id} className="list-item" style={{ boxShadow: 'none', background: '#fffdf5' }}>
            <span className="icon">{c.icon}</span>
            <span className="body"><div className="title">{c.title}</div><div className="sub">⭐ {c.points} · {who(c)} · {daysLabel(JSON.parse(c.weekdays))}</div></span>
            {!c.active && <span className="pill off">uit</span>}
            <button className="btn btn-small" onClick={() => setEdit(c)} aria-label={`${c.title} aanpassen`}>✏️</button>
          </div>
        ))}
        <button className="btn btn-primary" onClick={() => setEdit('new')}>＋ Klusje</button>
      </div>
      {edit && (
        <div className="overlay" onClick={() => setEdit(null)}>
          <div className="panel" onClick={(e) => e.stopPropagation()}>
            <ChoreForm kids={kids} initial={edit === 'new' ? undefined : edit} onDone={() => { setEdit(null); load(); }} />
          </div>
        </div>
      )}
    </div>
  );
}

/** Voor één dag klusjes weghalen of toevoegen, los van de herhaling. */
function DayPlan({ kids, chores }: { kids: Profile[]; chores: Chore[] }) {
  const [date, setDate] = useState(today());
  const [lists, setLists] = useState<Record<number, DayChore[]>>({});
  const [error, setError] = useState('');
  const fail = (e: unknown) => setError(e instanceof Error ? e.message : 'Er ging iets mis');

  // Ook opnieuw laden als een klusje is aangepast.
  useEffect(() => {
    let stale = false;
    Promise.all(kids.map(async (k) => [k.id, await api.dayChores(k.id, date)] as const))
      .then((r) => { if (!stale) setLists(Object.fromEntries(r)); }).catch(fail);
    return () => { stale = true; };
  }, [kids, chores, date]);

  async function plan(kidId: number, choreId: number, shown: boolean) {
    setError('');
    try { const list = await api.planChore(kidId, choreId, date, shown); setLists((l) => ({ ...l, [kidId]: list })); } catch (e) { fail(e); }
  }

  return (
    <div className="box" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <div className="weeknav" style={{ flexWrap: 'wrap' }}>
        <h2 style={{ marginRight: 'auto' }}>📅 Per dag</h2>
        <button className="icon-btn" onClick={() => setDate(addDays(date, -1))} aria-label="Vorige dag">‹</button>
        <span className="label" style={{ minWidth: 190 }}>{date === today() ? 'Vandaag · ' : ''}{longDate(date)}</span>
        <button className="icon-btn" onClick={() => setDate(addDays(date, 1))} aria-label="Volgende dag">›</button>
      </div>
      <p className="muted" style={{ margin: 0, fontWeight: 600 }}>Wat je hier weghaalt of toevoegt geldt alleen voor deze dag.</p>
      {error && <div className="error">{error}</div>}
      <div className="two-col">
        {kids.map((k) => {
          const list = lists[k.id] ?? [];
          const rest = chores.filter((c) => c.active && (c.profile_id === null || c.profile_id === k.id) && !list.some((x) => x.id === c.id));
          return (
            <div key={k.id} className="form" style={{ gap: 6 }}>
              <strong>{k.avatar} {k.name}</strong>
              {list.length === 0 && <div className="muted" style={{ fontWeight: 700 }}>Geen klusjes</div>}
              {list.map((c) => (
                <div key={c.id} className="list-item" style={{ boxShadow: 'none', background: '#fffdf5', padding: '6px 10px' }}>
                  <span>{c.icon}</span><span className="body title">{c.title}</span>
                  {c.done_at ? <span className="pill gekregen">✓ klaar</span>
                    : <button className="btn btn-small" onClick={() => plan(k.id, c.id, false)} aria-label={`${c.title} weghalen bij ${k.name}`}>✕</button>}
                </div>
              ))}
              {rest.length > 0 && (
                <select value="" onChange={(e) => plan(k.id, Number(e.target.value), true)} aria-label={`Klusje toevoegen voor ${k.name}`}>
                  <option value="" disabled>＋ Klusje toevoegen…</option>
                  {rest.map((c) => <option key={c.id} value={c.id}>{c.icon} {c.title} (⭐ {c.points})</option>)}
                </select>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

function ChoreForm({ kids, initial, onDone }: { kids: Profile[]; initial?: Chore; onDone: () => void }) {
  const [title, setTitle] = useState(initial?.title ?? '');
  const [icon, setIcon] = useState(initial?.icon ?? '🧹');
  const [points, setPoints] = useState(initial?.points ?? 1);
  const [profileId, setProfileId] = useState<number | null>(initial?.profile_id ?? null);
  const [weekdays, setWeekdays] = useState<number[]>(initial ? JSON.parse(initial.weekdays) : EVERY_DAY);
  const toggle = (d: number) => setWeekdays((w) => (w.includes(d) ? w.filter((x) => x !== d) : [...w, d].sort()));
  const [active, setActive] = useState(initial ? !!initial.active : true);
  const [error, setError] = useState('');
  async function run(fn: () => Promise<unknown>) {
    try { await fn(); onDone(); } catch (err) { setError(err instanceof Error ? err.message : 'Er ging iets mis'); }
  }
  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!title.trim()) return setError('Geef het een naam');
    const input = { title: title.trim(), icon, points, profileId, active, weekdays };
    run(() => (initial ? api.updateChore(initial.id, input) : api.createChore(input)));
  }
  return (
    <form className="form" onSubmit={submit}>
      <div className="panel-head"><span className="icon" style={{ background: '#fde68a' }}>{icon}</span><h2>{initial ? 'Klusje aanpassen' : 'Nieuw klusje'}</h2></div>
      <label>Wat<input type="text" value={title} maxLength={80} onChange={(e) => setTitle(e.target.value)} placeholder="Bijv. vaatwasser inruimen" /></label>
      <label>Voor wie</label>
      <div className="segmented">
        <button type="button" className={profileId === null ? 'on' : ''} onClick={() => setProfileId(null)}>Alle kinderen</button>
        {kids.map((k) => <button key={k.id} type="button" className={profileId === k.id ? 'on' : ''} onClick={() => setProfileId(k.id)}>{k.avatar} {k.name}</button>)}
      </div>
      <label>Herhalen op</label>
      <div className="weekday-picker">{DOW.map((d, i) => <button type="button" key={d} className={weekdays.includes(i + 1) ? 'on' : ''} onClick={() => toggle(i + 1)}>{d}</button>)}</div>
      <div className="segmented">
        <button type="button" onClick={() => setWeekdays(EVERY_DAY)}>Elke dag</button>
        <button type="button" onClick={() => setWeekdays([1, 2, 3, 4, 5])}>Doordeweeks</button>
        <button type="button" onClick={() => setWeekdays([6, 7])}>Weekend</button>
        <button type="button" onClick={() => setWeekdays([])}>Los klusje</button>
      </div>
      {weekdays.length === 0 && <div className="muted" style={{ fontWeight: 600, fontSize: 14 }}>Komt niet vanzelf terug: je zet het zelf op een dag bij "Per dag".</div>}
      <label>Sterren<input type="number" min={0} value={points} onChange={(e) => setPoints(Number(e.target.value))} /></label>
      <label>Icoontje</label><IconPicker value={icon} onChange={setIcon} />
      <label style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}><input type="checkbox" checked={active} onChange={(e) => setActive(e.target.checked)} /> Actief</label>
      {error && <div className="error">{error}</div>}
      <div style={{ display: 'flex', gap: 10 }}>
        {initial && <button type="button" className="btn btn-bad" onClick={() => { if (confirm('Klusje verwijderen? Verdiende sterren blijven staan.')) run(() => api.deleteChore(initial.id)); }}>🗑️</button>}
        <button type="button" className="btn" onClick={onDone} style={{ flex: 1 }}>Annuleren</button>
        <button type="submit" className="btn btn-primary" style={{ flex: 2 }}>Opslaan</button>
      </div>
    </form>
  );
}
