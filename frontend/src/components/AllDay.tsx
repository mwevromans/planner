import type { ReactNode } from 'react';
import type { Card } from '../types';
import { CardInner, cardStatus } from './Card';

export interface Span { card: Card; from: number; len: number }

/** Voegt dezelfde hele-dag-afspraak op opeenvolgende dagen samen. Met sterren of een vinkje blijft elke dag los. */
export function allDaySpans(cards: Card[], days: string[]): Span[] {
  const plain = (c: Card) => c.points === 0 && !c.done_at;
  const sorted = cards.filter((c) => c.all_day && days.includes(c.planned_date!))
    .sort((a, b) => a.profile_id - b.profile_id || a.title.localeCompare(b.title) || a.planned_date!.localeCompare(b.planned_date!));
  const spans: Span[] = [];
  for (const card of sorted) {
    const at = days.indexOf(card.planned_date!);
    const last = spans[spans.length - 1];
    if (last && last.card.profile_id === card.profile_id && last.card.title === card.title && last.from + last.len === at && plain(last.card) && plain(card)) last.len++;
    else spans.push({ card, from: at, len: 1 });
  }
  return spans.sort((a, b) => a.from - b.from || b.len - a.len);
}

/** Rij boven de dagdelen (rijkop plus balken); hoort in een raster met de rijkop als eerste kolom. */
export function AllDayRow({ spans, days, onTap, who }: { spans: Span[]; days: number; onTap: (c: Card) => void; who?: (c: Card) => ReactNode }) {
  if (spans.length === 0) return null;
  return (
    <>
      <div className="part-head"><span>📅</span><span>Hele dag</span></div>
      <div className="allday" style={{ gridTemplateColumns: `repeat(${days}, minmax(0, 1fr))` }}>
        {spans.map(({ card, from, len }) => (
          <div key={card.id} role="button" tabIndex={0} className={`card tappable ${len === 1 && days > 1 ? 'one' : ''} ${cardStatus(card) !== 'open' ? 'done' : ''}`} style={{ background: card.color, gridColumn: `${from + 1} / span ${len}` }}
            onClick={() => onTap(card)} onKeyDown={(e) => { if (e.key === 'Enter') onTap(card); }}>
            {who?.(card)}
            <CardInner card={card} />
          </div>
        ))}
      </div>
    </>
  );
}
