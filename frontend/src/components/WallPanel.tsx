import { useState } from 'react';
import { api, ApiError } from '../api';
import { longDate } from '../dates';
import { DAY_PART_LABEL, type Card, type Profile } from '../types';
import { asMember } from '../wall';
import { Avatar } from './Avatar';
import { cardStatus } from './Card';
import { celebrate } from './CardPanel';
import { PinPad } from './PinPad';

/** Afvinken op het gezinsscherm, namens de eigenaar van de kaart en zonder het scherm in te loggen. */
export function WallPanel({ card, profile, onClose, onChanged }: { card: Card; profile: Profile; onClose: () => void; onChanged: () => void }) {
  const [askPin, setAskPin] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const status = cardStatus(card);
  const finish = status === 'open';

  async function toggle(pin?: string) {
    setBusy(true);
    setError('');
    try {
      await asMember<unknown>(profile, pin, (token) => (finish ? api.done(card.id, token) : api.undone(card.id, token)));
      if (finish) celebrate();
      onChanged();
      onClose();
    } catch (e) {
      setError(e instanceof ApiError ? (askPin && e.status === 401 ? 'Pincode klopt niet' : e.message) : 'Kan de planner niet bereiken');
      setBusy(false);
    }
  }

  return (
    <div className="overlay" onClick={onClose}>
      <div className="panel" onClick={(e) => e.stopPropagation()}>
        <div className="panel-head">
          <span className="icon" style={{ background: card.color }}>{card.icon}</span>
          <div style={{ flex: 1 }}>
            <h2>{card.title}</h2>
            {card.planned_date && card.day_part && <div className="muted">{longDate(card.planned_date)} · {DAY_PART_LABEL[card.day_part].label}{card.time ? ` · ${card.time}` : ''}</div>}
          </div>
          <Avatar profile={profile} size={56} />
        </div>
        {card.notes && <p style={{ whiteSpace: 'pre-wrap', fontWeight: 600 }}>{card.notes}</p>}
        {status === 'done' && <div className="status good">✓ Klaar</div>}
        {status === 'wait' && <div className="status wait">⏳ Klaar! Papa of mama kijkt nog even na voor de {card.points} punten.</div>}
        {askPin ? (
          <>
            <p className="muted" style={{ textAlign: 'center' }}>Pincode van {profile.name}</p>
            <PinPad onSubmit={(pin) => { if (!busy) toggle(pin); }} error={error} />
          </>
        ) : error && <div className="error" style={{ marginBottom: 10 }}>{error}</div>}
        <div className="actions">
          {!askPin && !card.approved_at && (
            <button className={`btn ${finish ? 'btn-good' : ''}`} style={{ flex: '1 1 100%' }} disabled={busy} onClick={() => (profile.hasPin ? setAskPin(true) : toggle())}>
              {finish ? '🎉 Klaar!' : 'Toch niet klaar'}
            </button>
          )}
          <button className="btn btn-ghost" onClick={onClose} style={{ flex: '1 1 100%' }}>Sluiten</button>
        </div>
      </div>
    </div>
  );
}
