import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from '../api';
import { AllDayRow, allDaySpans } from '../components/AllDay';
import { Avatar } from '../components/Avatar';
import { CardInner, cardStatus } from '../components/Card';
import { WallPanel } from '../components/WallPanel';
import { addDays, DOW, dom, longDate, today, weekLabel, weekStart } from '../dates';
import { usePhone } from '../phone';
import { partLabel, type Card, type FamilyWeek as FamilyWeekData, type Profile } from '../types';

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
  const phone = usePhone();
  const spans = allDaySpans(data?.members.flatMap((m) => m.cards) ?? [], days);
  const profileOf = (c: Card) => data!.members.find((m) => m.profile.id === c.profile_id)!.profile;
  const who = (c: Card) => (profileOf(c).role === 'family' ? null : <Avatar profile={profileOf(c)} size={26} />);
  const tap = (card: Card) => { if (profileOf(card).role !== 'family') setOpen({ card, profile: profileOf(card) }); };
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
        <a className="btn btn-small" href="#/">👤 Inloggen</a>
      </div>
      {!data && <div className="center muted">Laden…</div>}
      {data && phone && (
        <div className="agenda">
          {spans.map((s) => (
            <div key={s.card.id} className={`card ${profileOf(s.card).role !== 'family' ? 'tappable' : ''} ${cardStatus(s.card) !== 'open' ? 'done' : ''}`} style={{ background: s.card.color }} onClick={() => tap(s.card)}>
              {who(s.card)}
              <CardInner card={s.card} />
              <span className="when">{DOW[s.from]}{s.len > 1 ? ` – ${DOW[s.from + s.len - 1]}` : ''}</span>
            </div>
          ))}
          {days.map((d) => (
            <AgendaDay key={d} date={d} today={t} cards={data.members.flatMap((m) => m.cards).filter((c) => !c.all_day && c.planned_date === d).sort((a, b) => order(a) - order(b) || (a.time ?? '').localeCompare(b.time ?? ''))} profileOf={profileOf} onTap={tap} />
          ))}
        </div>
      )}
      {data && !phone && (
        <div className="board-scroll">
          <div className="family-board" style={{ gridTemplateRows: `auto ${spans.length > 0 ? 'auto ' : ''}repeat(${data.members.length}, minmax(90px, auto))` }}>
            <div />
            {days.map((d, i) => (
              <div key={d} className={`day-head ${d === t ? 'today' : ''}`}>
                <button style={{ cursor: 'default' }}><span className="dow">{DOW[i]}</span><span className="dom">{dom(d)}</span></button>
              </div>
            ))}
            <AllDayRow spans={spans} days={7} onTap={tap} who={who} />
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

/** Eén dag in de lijst op de telefoon; vandaag schuift bij openen in beeld. */
function AgendaDay({ date, today, cards, profileOf, onTap }: { date: string; today: string; cards: Card[]; profileOf: (c: Card) => Profile; onTap: (c: Card) => void }) {
  const ref = useRef<HTMLElement>(null);
  useEffect(() => { if (date === today) ref.current?.scrollIntoView({ block: 'nearest' }); }, [date, today]);
  return (
    <section ref={ref} className={date < today ? 'past' : ''}>
      <h2>{date === today ? 'Vandaag · ' : ''}{longDate(date)}</h2>
      {cards.length === 0 && <div className="muted">Niets gepland</div>}
      {cards.map((c) => (
        <div key={c.id} className={`card ${cardStatus(c) !== 'open' ? 'done' : ''} ${profileOf(c).role !== 'family' ? 'tappable' : ''}`} style={{ background: c.color }} onClick={() => onTap(c)}>
          <Avatar profile={profileOf(c)} size={30} />
          <CardInner card={c} showDeadline={false} />
        </div>
      ))}
    </section>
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
        const items = m.cards.filter((c) => !c.all_day && c.planned_date === d).sort((a, b) => order(a) - order(b) || (a.time ?? '').localeCompare(b.time ?? ''));
        return (
          <div key={d} className={`cell ${d === today ? 'today' : ''} ${d < today ? 'past' : ''} ${m.profile.role === 'family' ? 'family-row' : ''}`}>
            {items.map((c) => (
              <div key={c.id} className={`card compact ${cardStatus(c) !== 'open' ? 'done' : ''} ${m.profile.role !== 'family' ? 'tappable' : ''}`} style={{ background: c.color }} title={partLabel(c)}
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
