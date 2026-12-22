import { useState } from 'react';
import { api } from '../api';
import { addDays, today } from '../dates';
import type { DayChore, Profile } from '../types';
import { asMember } from '../wall';
import { celebrate } from './CardPanel';
import { PinPad } from './PinPad';

interface Props {
  chores: DayChore[];
  profile: Profile;
  date: string;
  onChanged: () => void;
  /** Op het gezinsscherm is niemand ingelogd: afvinken gebeurt namens het kind. */
  wall?: boolean;
}

/** Klusjes van een dag; één tik vinkt af, nog een tik draait het terug. */
export function ChoreList({ chores, profile, date, onChanged, wall = false }: Props) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [pinFor, setPinFor] = useState<DayChore | null>(null);
  if (chores.length === 0) return null;
  const t = today();
  const mayTick = date === t || date === addDays(t, -1);

  async function toggle(c: DayChore, pin?: string) {
    setBusy(true);
    setError('');
    const done = !c.done_at;
    const send = (token?: string) => api.tickChore(profile.id, c.id, date, done, token);
    try {
      await (wall ? asMember(profile, pin, send) : send());
      if (done) celebrate();
      setPinFor(null);
      onChanged();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Er ging iets mis');
    }
    setBusy(false);
  }

  return (
    <div className="chores">
      <div className="chores-head">🧽 Klusjes <span>{chores.filter((c) => c.done_at).length}/{chores.length}</span></div>
      {chores.map((c) => (
        <button key={c.id} className={`chore ${c.done_at ? 'on' : ''}`} aria-pressed={!!c.done_at} disabled={busy || !mayTick || !!c.approved_at}
          onClick={() => (wall && profile.hasPin ? setPinFor(c) : toggle(c))}>
          <span className="tick">{c.done_at ? '✓' : ''}</span>
          <span className="icon">{c.icon}</span>
          <span className="title">{c.title}</span>
          {c.points > 0 && <span className="stars">{c.done_at && !c.approved_at ? '⏳' : '⭐'} {c.points}</span>}
        </button>
      ))}
      {error && !pinFor && <div className="error">{error}</div>}
      {pinFor && (
        <div className="overlay" onClick={() => { setPinFor(null); setError(''); }}>
          <div className="panel" onClick={(e) => e.stopPropagation()}>
            <p className="muted" style={{ textAlign: 'center' }}>Pincode van {profile.name}</p>
            <PinPad onSubmit={(pin) => { if (!busy) toggle(pinFor, pin); }} error={error} />
          </div>
        </div>
      )}
    </div>
  );
}
