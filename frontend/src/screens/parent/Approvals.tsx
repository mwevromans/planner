import { useState } from 'react';
import { api } from '../../api';
import { CardForm } from '../../components/CardForm';
import { celebrate } from '../../components/CardPanel';
import { shortDate } from '../../dates';
import type { Approvals as ApprovalsData, Card } from '../../types';

export function Approvals({ data, onChanged }: { data: ApprovalsData; onChanged: () => void }) {
  const [replan, setReplan] = useState<Card | null>(null);
  const run = async (fn: () => Promise<unknown>, party = false) => { await fn(); if (party) celebrate(); onChanged(); };
  const empty = data.expired.length === 0 && data.cards.length === 0 && data.external.length === 0 && data.redemptions.length === 0 && data.tutor.length === 0;
  return (
    <div className="section">
      {empty && <div className="box muted" style={{ fontWeight: 700 }}>Niets te keuren. Alles is bij 🎈</div>}
      {data.cards.length + data.external.length > 0 && <h2>Afgevinkt, wacht op jouw ✓</h2>}
      <div className="list" style={{ padding: 0 }}>
        {data.cards.map((c) => (
          <div key={c.id} className="list-item">
            <span className="icon">{c.icon}</span>
            <span className="body">
              <div className="title">{c.title} <span className="muted">· ⭐ {c.points}</span></div>
              <div className="sub">{c.profile.avatar} {c.profile.name}{c.planned_date ? ` · ${shortDate(c.planned_date)}` : ''}</div>
            </span>
            <button className="btn btn-good btn-small" onClick={() => run(() => api.approveCard(c.id), true)}>✓</button>
            <button className="btn btn-bad btn-small" onClick={() => run(() => api.rejectCard(c.id))}>✗</button>
          </div>
        ))}
        {data.external.map((e) => (
          <div key={`e${e.doneId}`} className="list-item">
            <span className="icon">{e.icon}</span>
            <span className="body">
              <div className="title">{e.title} <span className="muted">· ⭐ {e.points}</span></div>
              <div className="sub">{e.profile.avatar} {e.profile.name} · {shortDate(e.date)} ·  agenda</div>
            </span>
            <button className="btn btn-good btn-small" onClick={() => run(() => api.approveExternal(e.doneId), true)}>✓</button>
            <button className="btn btn-bad btn-small" onClick={() => run(() => api.rejectExternal(e.doneId))}>✗</button>
          </div>
        ))}
      </div>
      {data.expired.length > 0 && <><h2>Verlopen</h2><p className="muted" style={{ margin: 0, fontWeight: 600 }}>Al meer dan een week te laat. De kinderen zien deze niet meer.</p></>}
      <div className="list" style={{ padding: 0 }}>
        {data.expired.map((c) => (
          <div key={`v${c.id}`} className="list-item">
            <span className="icon">{c.icon}</span>
            <span className="body">
              <div className="title">{c.title}</div>
              <div className="sub">{c.profile.avatar} {c.profile.name} · moest af vóór {shortDate(c.deadline!)}</div>
            </span>
            <button className="btn btn-small" onClick={() => setReplan({ ...c, deadline: null })}>📅 Opnieuw</button>
            <button className="btn btn-bad btn-small" aria-label={`${c.title} weggooien`} onClick={() => { if (confirm(`"${c.title}" weggooien?`)) run(() => api.deleteCard(c.id)); }}>🗑️</button>
          </div>
        ))}
      </div>
      {replan && (
        <div className="overlay" onClick={() => setReplan(null)}>
          <div className="panel" onClick={(e) => e.stopPropagation()}>
            <CardForm profileId={replan.profile_id} initial={replan} onSaved={() => { setReplan(null); onChanged(); }} onCancel={() => setReplan(null)} />
          </div>
        </div>
      )}
      {data.tutor.length > 0 && <h2>Wil meer huiswerkhulp vandaag</h2>}
      <div className="list" style={{ padding: 0 }}>
        {data.tutor.map((t) => (
          <div key={t.id} className="list-item">
            <span className="icon">💬</span>
            <span className="body">
              <div className="title">+20 vragen voor vandaag</div>
              <div className="sub">{t.profile.avatar} {t.profile.name} · vast maximum pas je aan bij Huiswerkhulp</div>
            </span>
            <button className="btn btn-good btn-small" onClick={() => run(() => api.approveTutorRequest(t.id))}>✓</button>
            <button className="btn btn-bad btn-small" onClick={() => run(() => api.denyTutorRequest(t.id))}>✗</button>
          </div>
        ))}
      </div>
      {data.redemptions.length > 0 && <h2>Wil inwisselen</h2>}
      <div className="list" style={{ padding: 0 }}>
        {data.redemptions.map((r) => (
          <div key={r.id} className="list-item">
            <span className="icon">{r.icon}</span>
            <span className="body">
              <div className="title">{r.title} <span className="muted">· ⭐ {r.cost}</span></div>
              <div className="sub">{r.profile.avatar} {r.profile.name}</div>
            </span>
            <button className="btn btn-good btn-small" onClick={() => run(() => api.approveRedemption(r.id), true)}>✓</button>
            <button className="btn btn-bad btn-small" onClick={() => run(() => api.denyRedemption(r.id))}>✗</button>
          </div>
        ))}
      </div>
    </div>
  );
}
