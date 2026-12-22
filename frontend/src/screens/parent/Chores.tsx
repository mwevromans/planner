import { useCallback, useEffect, useState } from 'react';
import { api } from '../../api';
import { IconPicker } from '../../components/CardForm';
import type { Chore, Profile } from '../../types';

export function Chores({ kids }: { kids: Profile[] }) {
  const [chores, setChores] = useState<Chore[]>([]);
  const [edit, setEdit] = useState<Chore | 'new' | null>(null);
  const load = useCallback(() => api.chores().then(setChores), []);
  useEffect(() => { load(); }, [load]);
  const who = (c: Chore) => { const k = kids.find((p) => p.id === c.profile_id); return k ? `${k.avatar} ${k.name}` : 'Alle kinderen'; };

  return (
    <div className="section">
      <div className="box" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <h2>🧽 Klusjes</h2>
        <p className="muted" style={{ margin: 0, fontWeight: 600 }}>Elke dag opnieuw af te vinken op het scherm Vandaag. De sterren tellen mee zodra jij ze goedkeurt bij "Keuren".</p>
        {chores.map((c) => (
          <div key={c.id} className="list-item" style={{ boxShadow: 'none', background: '#fffdf5' }}>
            <span className="icon">{c.icon}</span>
            <span className="body"><div className="title">{c.title}</div><div className="sub">⭐ {c.points} · {who(c)}</div></span>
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

function ChoreForm({ kids, initial, onDone }: { kids: Profile[]; initial?: Chore; onDone: () => void }) {
  const [title, setTitle] = useState(initial?.title ?? '');
  const [icon, setIcon] = useState(initial?.icon ?? '🧹');
  const [points, setPoints] = useState(initial?.points ?? 1);
  const [profileId, setProfileId] = useState<number | null>(initial?.profile_id ?? null);
  const [active, setActive] = useState(initial ? !!initial.active : true);
  const [error, setError] = useState('');
  async function run(fn: () => Promise<unknown>) {
    try { await fn(); onDone(); } catch (err) { setError(err instanceof Error ? err.message : 'Er ging iets mis'); }
  }
  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!title.trim()) return setError('Geef het een naam');
    const input = { title: title.trim(), icon, points, profileId, active };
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
