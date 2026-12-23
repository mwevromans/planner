import { useCallback, useEffect, useState } from 'react';
import { api } from '../api';
import { Avatar } from '../components/Avatar';
import { CardInner, cardStatus } from '../components/Card';
import { GoalBar } from '../components/GoalBar';
import { ChoreList } from '../components/ChoreList';
import { WallPanel } from '../components/WallPanel';
import { addDays, longDate, today } from '../dates';
import { DAY_PARTS, DAY_PART_LABEL, type Card, type Overview as OverviewData, type Profile } from '../types';

export function Overview() {
  // null = vandaag; zo schuift een scherm dat altijd aan staat na middernacht vanzelf mee.
  const [picked, setPicked] = useState<string | null>(null);
  const date = picked ?? today();
  const setDate = (d: string) => setPicked(d === today() ? null : d);
  const [open, setOpen] = useState<{ card: Card; profile: Profile } | null>(null);
  const [data, setData] = useState<OverviewData | null>(null);
  const load = useCallback(() => api.overview(date).then(setData).catch(() => undefined), [date]);
  useEffect(() => {
    load();
    const id = window.setInterval(load, 60_000);
    return () => window.clearInterval(id);
  }, [load]);
  if (!data) return <div className="center muted">Laden…</div>;
  const isToday = date === today();
  // Ouders zonder plannen delen één blokje; dat scheelt lege vakken.
  const quiet = data.members.filter((k) => k.profile.role === 'parent' && k.cards.length === 0);
  return (
    <div className="screen">
      <div className="header">
        <div className="weeknav">
          <button className="icon-btn" onClick={() => setDate(addDays(date, -1))} aria-label="Vorige dag">‹</button>
          <h1 className="day-title">📅 {isToday ? 'Vandaag · ' : ''}{longDate(data.date)}</h1>
          <button className="icon-btn" onClick={() => setDate(addDays(date, 1))} aria-label="Volgende dag">›</button>
          {!isToday && <button className="btn btn-small" onClick={() => setDate(today())}>Vandaag</button>}
        </div>
        <span className="spacer" />
        <a className="btn btn-small" href="#/gezin">📺 Hele week</a>
        <a className="btn btn-small" href="#/">👤 Inloggen</a>
      </div>
      <div className="overview">
        {data.members.filter((k) => !quiet.includes(k)).map((k) => (
          <div key={k.profile.id} className={`kid ${k.profile.role === 'family' ? 'family-col' : ''}`}>
            <div className="kid-head">
              <Avatar profile={k.profile} size={56} />
              <span>{k.profile.name}</span>
              <span className="chips">
                {k.balance !== null && <span className="chip">⭐ {k.balance}{k.pending > 0 && <span className="pending">⏳ +{k.pending}</span>}</span>}
                {k.streak !== null && k.streak > 0 && <span className="chip">🔥 {k.streak}</span>}
              </span>
            </div>
            {k.goal && <GoalBar goal={k.goal} />}
            {k.cards.length + k.todo.length + k.chores.length === 0 && <div className="muted" style={{ fontWeight: 700 }}>Niets gepland {isToday ? 'vandaag' : 'deze dag'} 🎈</div>}
            {(['heledag', ...DAY_PARTS] as const).map((part) => {
              const items = k.cards.filter((c) => (c.all_day ? 'heledag' : c.day_part) === part);
              const head = part === 'heledag' ? { icon: '📅', label: 'Hele dag' } : DAY_PART_LABEL[part];
              if (items.length === 0) return null;
              return (
                <div key={part}>
                  <div className="chores-head" style={{ justifyContent: 'flex-start', marginBottom: 6 }}>{head.icon} {head.label}</div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                    {items.map((c) => (
                      <div key={c.id} className={`card big ${cardStatus(c) !== 'open' ? 'done' : ''} ${k.profile.role !== 'family' ? 'tappable' : ''}`} style={{ background: c.color }}
                        onClick={k.profile.role !== 'family' ? () => setOpen({ card: c, profile: k.profile }) : undefined}>
                        <CardInner card={c} />
                      </div>
                    ))}
                  </div>
                </div>
              );
            })}
            {k.todo.length > 0 && (
              <div className="chores">
                <div className="chores-head">📌 Nog te doen <span>{k.todo.filter((c) => c.done_at).length}/{k.todo.length}</span></div>
                {k.todo.map((c) => (
                  <div key={c.id} className={`card big tappable ${cardStatus(c) !== 'open' ? 'done' : ''}`} style={{ background: c.color }} role="button" onClick={() => setOpen({ card: c, profile: k.profile })}>
                    <CardInner card={c} />
                  </div>
                ))}
              </div>
            )}
            <ChoreList chores={k.chores} profile={k.profile} date={data.date} onChanged={load} wall />
          </div>
        ))}
        {quiet.length > 0 && (
          <div className="kid quiet">
            {quiet.map((k) => <span key={k.profile.id} className="who"><Avatar profile={k.profile} size={40} />{k.profile.name}</span>)}
            <span className="muted">Niets gepland 🎈</span>
          </div>
        )}
      </div>
      {open && <WallPanel card={open.card} profile={open.profile} onClose={() => setOpen(null)} onChanged={load} />}
    </div>
  );
}
