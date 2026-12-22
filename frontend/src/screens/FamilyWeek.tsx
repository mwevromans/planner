import { useCallback, useEffect, useState } from 'react';
import { api } from '../api';
import { Avatar } from '../components/Avatar';
import { CardInner, cardStatus } from '../components/Card';
import { WallPanel } from '../components/WallPanel';
import { addDays, DOW, dom, today, weekLabel, weekStart } from '../dates';
import { DAY_PART_LABEL, type Card, type FamilyWeek as FamilyWeekData, type Profile } from '../types';

/** Weekbord van het hele gezin, voor het wanddashboard. Tik op een kaart om af te vinken. */
export function FamilyWeek() {
  // null = deze week; zo schuift een scherm dat altijd aan staat op maandag vanzelf mee.
  const [picked, setPicked] = useState<string | null>(null);
  const start = picked ?? weekStart(today());
  const setStart = (s: string) => setPicked(s === weekStart(today()) ? null : s);
  const [open, setOpen] = useState<{ card: Card; profile: Profile } | null>(null);
  const [data, setData] = useState<FamilyWeekData | null>(null);
  const t = today();

  const load = useCallback(() => api.familyWeek(start).then(setData).catch(() => undefined), [start]);
  useEffect(() => {
    load();
    const id = window.setInterval(load, 60_000);
    return () => window.clearInterval(id);
  }, [load]);

  const days = Array.from({ length: 7 }, (_, i) => addDays(start, i));
  const order = (c: Card) => ['ochtend', 'middag', 'namiddag', 'avond'].indexOf(c.day_part ?? '');

  return (
    <div className="screen">
      <div className="header">
        <h1 style={{ fontSize: 26 }}>🏠 Gezinsweek</h1>
        <div className="weeknav">
          <button className="icon-btn" onClick={() => setStart(addDays(start, -7))} aria-label="Vorige week">‹</button>
          <span className="label">{weekLabel(start)}</span>
          <button className="icon-btn" onClick={() => setStart(addDays(start, 7))} aria-label="Volgende week">›</button>
          {start !== weekStart(t) && <button className="btn btn-small" onClick={() => setStart(weekStart(t))}>Deze week</button>}
        </div>
        <span className="spacer" />
        <a className="btn btn-small" href="#/overzicht">📅 Vandaag</a>
        <a className="btn btn-ghost muted" href="#/">Inloggen</a>
      </div>
      {!data && <div className="center muted">Laden…</div>}
      {data && (
        <div className="board-scroll">
          <div className="family-board" style={{ gridTemplateRows: `auto repeat(${data.members.length}, minmax(90px, auto))` }}>
            <div />
            {days.map((d, i) => (
              <div key={d} className={`day-head ${d === t ? 'today' : ''}`}>
                <button style={{ cursor: 'default' }}><span className="dow">{DOW[i]}</span><span className="dom">{dom(d)}</span></button>
              </div>
            ))}
            {data.members.map((m) => (
              <MemberRow key={m.profile.id} m={m} days={days} today={t} order={order} onTap={(card) => setOpen({ card, profile: m.profile })} />
            ))}
          </div>
        </div>
      )}
      {open && <WallPanel card={open.card} profile={open.profile} onClose={() => setOpen(null)} onChanged={load} />}
    </div>
  );
}

function MemberRow({ m, days, today, order, onTap }: { m: FamilyWeekData['members'][number]; days: string[]; today: string; order: (c: Card) => number; onTap: (c: Card) => void }) {
  return (
    <>
      <div className="member-head">
        <Avatar profile={m.profile} size={44} />
        <span>{m.profile.name}</span>
      </div>
      {days.map((d) => {
        const items = m.cards.filter((c) => c.planned_date === d).sort((a, b) => order(a) - order(b) || (a.time ?? '').localeCompare(b.time ?? ''));
        return (
          <div key={d} className={`cell ${d === today ? 'today' : ''} ${d < today ? 'past' : ''} ${m.profile.role === 'family' ? 'family-row' : ''}`}>
            {items.map((c) => (
              <div key={c.id} className={`card compact ${cardStatus(c) !== 'open' ? 'done' : ''} ${m.profile.role !== 'family' ? 'tappable' : ''}`} style={{ background: c.color }} title={c.day_part ? DAY_PART_LABEL[c.day_part].label : ''}
                onClick={m.profile.role !== 'family' ? () => onTap(c) : undefined}>
                <CardInner card={c} showDeadline={false} />
              </div>
            ))}
          </div>
        );
      })}
    </>
  );
}
