import {
  DndContext, DragOverlay, MouseSensor, TouchSensor, useDroppable, useSensor, useSensors, type DragEndEvent, type DragStartEvent,
} from '@dnd-kit/core';
import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { useSession } from '../session';
import { api } from '../api';
import { go } from '../App';
import { AllDayRow, allDaySpans } from '../components/AllDay';
import { CardGhost, CardView } from '../components/Card';
import { CardPanel } from '../components/CardPanel';
import { CardForm } from '../components/CardForm';
import { ChoreList } from '../components/ChoreList';
import { GoalBar } from '../components/GoalBar';
import { Header } from '../components/Header';
import { Stack } from '../components/Stack';
import { useToast } from '../components/Toast';
import { addDays, DOW, dom, longDate, today, weekLabel, weekStart } from '../dates';
import { usePhone } from '../phone';
import { DAY_PARTS, DAY_PART_LABEL, type Card, type DayChore, type DayPart, type Profile, type WeekView } from '../types';

function Cell({ date, part, cards, family, onTap, isToday, isPast, crowdedAt }: { date: string; part: DayPart; cards: Card[]; family: Card[]; onTap: (c: Card) => void; isToday: boolean; isPast: boolean; crowdedAt: number }) {
  const { setNodeRef, isOver } = useDroppable({ id: `cell:${date}|${part}` });
  // Vol vak: kaarten compacter, zodat de hele week op één scherm blijft.
  const crowded = cards.length + family.length >= crowdedAt;
  return (
    <div ref={setNodeRef} className={`cell ${isToday ? 'today' : ''} ${isPast ? 'past' : ''} ${isOver ? 'over' : ''} ${crowded ? 'crowded' : ''}`}>
      {family.map((c) => <CardView key={`f${c.id}`} card={c} onTap={onTap} draggable={false} family />)}
      {/* Op tijd ingepland: dan is de deadline alleen maar extra tekst. */}
      {cards.map((c) => <CardView key={c.id} card={c} onTap={onTap} showDeadline={!!c.deadline && (date > c.deadline || c.deadline < today())} />)}
    </div>
  );
}

export function WeekBoard({ kidId }: { kidId: number }) {
  const [start, setStart] = useState(() => weekStart(today()));
  const phone = usePhone();
  const [day, setDay] = useState(today);
  const [week, setWeek] = useState<WeekView | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [open, setOpen] = useState<Card | null>(null);
  const [adding, setAdding] = useState(false);
  const [dragging, setDragging] = useState<Card | null>(null);
  const [chores, setChores] = useState<DayChore[]>([]);
  const [toast, showToast] = useToast();
  const t = today();

  const load = useCallback(async () => {
    try { setWeek(await api.week(kidId, start)); } catch (e) { showToast(e instanceof Error ? e.message : 'Laden mislukt'); }
  }, [kidId, start, showToast]);

  useEffect(() => { load(); }, [load]);
  const isKid = profile?.role === 'kid';
  const loadChores = useCallback(() => { if (isKid) api.dayChores(kidId, t).then(setChores).catch(() => undefined); }, [isKid, kidId, t]);
  useEffect(() => { loadChores(); }, [loadChores]);
  useEffect(() => { api.profiles().then((ps) => setProfile(ps.find((p) => p.id === kidId) ?? null)); }, [kidId]);
  useEffect(() => {
    // Als het paneel open staat, hou de kaart vers na herladen.
    if (open && week) {
      const fresh = [...week.cards, ...week.stack, ...week.family].find((c) => c.id === open.id);
      if (fresh && fresh !== open) setOpen(fresh);
    }
  }, [week, open]);

  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 180, tolerance: 8 } }),
  );

  const group = (cards: Card[] | undefined) => {
    const m = new Map<string, Card[]>();
    cards?.filter((c) => !c.all_day).forEach((c) => {
      const k = `${c.planned_date}|${c.day_part}`;
      m.set(k, [...(m.get(k) ?? []), c]);
    });
    return m;
  };
  const byCell = useMemo(() => group(week?.cards), [week]);
  const familyByCell = useMemo(() => group(week?.family), [week]);
  const me = useSession()!.profile;
  const isFamilyCard = (c: Card) => !!week?.family.some((f) => f.id === c.id);

  const days = useMemo(() => Array.from({ length: 7 }, (_, i) => addDays(start, i)), [start]);

  const allDay = useMemo(() => [...(week?.family ?? []), ...(week?.cards ?? [])].filter((c) => c.all_day), [week]);
  const spans = useMemo(() => allDaySpans(allDay, days), [allDay, days]);

  function onDragStart(e: DragStartEvent) { setDragging((e.active.data.current as { card: Card }).card); }

  async function onDragEnd(e: DragEndEvent) {
    setDragging(null);
    const card = (e.active.data.current as { card: Card }).card;
    const target = e.over?.id as string | undefined;
    if (!target || !week) return;
    let plannedDate: string | null = null;
    let dayPart: DayPart | null = null;
    if (target.startsWith('cell:')) {
      const [d, p] = target.slice(5).split('|');
      plannedDate = d; dayPart = p as DayPart;
    }
    if (card.planned_date === plannedDate && card.day_part === dayPart) return;
    // Optimistisch bijwerken
    const moved = { ...card, planned_date: plannedDate, day_part: dayPart };
    setWeek({
      ...week,
      cards: [...week.cards.filter((c) => c.id !== card.id), ...(plannedDate ? [moved] : [])],
      stack: [...week.stack.filter((c) => c.id !== card.id), ...(plannedDate ? [] : [moved])],
    });
    try { await api.moveCard(card.id, plannedDate, dayPart); } catch (err) { showToast(err instanceof Error ? err.message : 'Verplaatsen mislukt'); }
    load();
  }

  if (!profile) return <div className="center muted">Laden…</div>;

  const strip = isKid && start === weekStart(t) && (!phone || day === t) && (chores.length > 0 || week?.goal) && (
    <div className="kid-strip">
      {week?.goal && <button className="goal-btn" onClick={() => go(`/winkel/${kidId}`)}><GoalBar goal={week.goal} /></button>}
      <ChoreList chores={chores} profile={profile} date={t} onChanged={() => { loadChores(); load(); }} />
    </div>
  );

  return (
    <div className={`screen fit density-${profile.density} ${phone ? 'phone-week' : ''}`}>
      <Header profile={profile} balance={week?.balance} streak={week?.streak} pending={week?.pending} onProfileChanged={setProfile}>
        {!phone && (
          <div className="weeknav">
            <button className="icon-btn" onClick={() => setStart(addDays(start, -7))} aria-label="Vorige week">‹</button>
            <span className="label">{weekLabel(start)}</span>
            <button className="icon-btn" onClick={() => setStart(addDays(start, 7))} aria-label="Volgende week">›</button>
            {start !== weekStart(t) && <button className="btn btn-small" onClick={() => setStart(weekStart(t))}>Vandaag</button>}
          </div>
        )}
      </Header>

      {!phone && strip}

      <DndContext sensors={sensors} onDragStart={onDragStart} onDragEnd={onDragEnd} onDragCancel={() => setDragging(null)}>
        <div className="board-wrap">
          {phone ? (
            <PhoneDay days={days} day={day} today={t} byCell={byCell} familyByCell={familyByCell} allDay={allDay} onTap={setOpen}
              onDay={(d) => { setDay(d); setStart(weekStart(d)); }}>{strip}</PhoneDay>
          ) : (
          <div className="board-scroll">
            <div className={`board ${spans.length > 0 ? 'has-allday' : ''}`}>
              <div className="corner day-head" />
              {days.map((d, i) => (
                <div key={d} className={`day-head ${d === t ? 'today' : ''}`}>
                  <button onClick={() => go(`/dag/${kidId}/${d}`)} title="Dag bekijken">
                    <span className="dow">{DOW[i]}</span>
                    <span className="dom">{dom(d)}</span>
                  </button>
                </div>
              ))}
              <AllDayRow spans={spans} days={7} onTap={setOpen} />
              {DAY_PARTS.map((part) => (
                <DayPartRow key={part} part={part} days={days} byCell={byCell} familyByCell={familyByCell} today={t} onTap={setOpen} crowdedAt={profile.density === 'simple' ? 2 : 3} />
              ))}
            </div>
          </div>
          )}
          <Stack cards={week?.stack ?? []} onTap={setOpen} onAdd={() => setAdding(true)} />
        </div>
        <DragOverlay dropAnimation={null}>{dragging ? <CardGhost card={dragging} /> : null}</DragOverlay>
      </DndContext>

      {open && <CardPanel card={open} onClose={() => setOpen(null)} onChanged={load} readOnly={isFamilyCard(open) && me.role !== 'parent'} />}
      {adding && (
        <div className="overlay" onClick={() => setAdding(false)}>
          <div className="panel" onClick={(e) => e.stopPropagation()}>
            <CardForm profileId={kidId} onSaved={() => { setAdding(false); load(); }} onCancel={() => setAdding(false)} />
          </div>
        </div>
      )}
      {toast}
    </div>
  );
}

function PhoneDay({ days, day, today, byCell, familyByCell, allDay, onTap, onDay, children }: { days: string[]; day: string; today: string; byCell: Map<string, Card[]>; familyByCell: Map<string, Card[]>; allDay: Card[]; onTap: (c: Card) => void; onDay: (d: string) => void; children: ReactNode }) {
  // Een lange vakantie zou elke dag een stip geven; alleen losse hele dagen tellen mee.
  const single = allDaySpans(allDay, days).filter((s) => s.len === 1).map((s) => days[s.from]);
  const filled = (d: string) => single.includes(d) || DAY_PARTS.some((p) => byCell.has(`${d}|${p}`) || familyByCell.has(`${d}|${p}`));
  return (
    <>
      <div className="phone-days">
        <button className="step" onClick={() => onDay(addDays(day, -7))} aria-label="Vorige week">‹</button>
        {days.map((d, i) => (
          <button key={d} className={`${d === day ? 'on' : ''} ${d === today ? 'today' : ''}`} aria-pressed={d === day} aria-label={longDate(d)} onClick={() => onDay(d)}>
            <span className="dow">{DOW[i]}</span>
            <span className="dom">{dom(d)}</span>
            <span className={`dot ${filled(d) ? 'filled' : ''}`} />
          </button>
        ))}
        <button className="step" onClick={() => onDay(addDays(day, 7))} aria-label="Volgende week">›</button>
      </div>
      <div className="phone-title">
        <h2>{day === today ? 'Vandaag · ' : ''}{longDate(day)}</h2>
        {day !== today && <button className="btn btn-small" onClick={() => onDay(today)}>Vandaag</button>}
      </div>
      {children}
      <div className="phone-day">
        <AllDayRow spans={allDaySpans(allDay, [day])} days={1} onTap={onTap} />
        {DAY_PARTS.map((part) => (
          <DayPartRow key={part} part={part} days={[day]} byCell={byCell} familyByCell={familyByCell} today={today} onTap={onTap} crowdedAt={Infinity} />
        ))}
      </div>
    </>
  );
}

function DayPartRow({ part, days, byCell, familyByCell, today, onTap, crowdedAt }: { part: DayPart; days: string[]; byCell: Map<string, Card[]>; familyByCell: Map<string, Card[]>; today: string; onTap: (c: Card) => void; crowdedAt: number }) {
  return (
    <>
      <div className="part-head">
        <span>{DAY_PART_LABEL[part].icon}</span>
        <span>{DAY_PART_LABEL[part].label}</span>
      </div>
      {days.map((d) => (
        <Cell key={d} date={d} part={part} cards={byCell.get(`${d}|${part}`) ?? []} family={familyByCell.get(`${d}|${part}`) ?? []} onTap={onTap} isToday={d === today} isPast={d < today} crowdedAt={crowdedAt} />
      ))}
    </>
  );
}
