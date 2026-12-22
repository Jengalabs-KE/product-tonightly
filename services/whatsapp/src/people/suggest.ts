import type { GraphTransport } from '../send/transport.js';
import type { PlanOption, Session } from './types.js';

/**
 * Tilly's picks for a plan. Rules and recorded answers only: no model is called here (the founder's
 * zero-spend rule, 2 Dec). The model path stays behind this interface: an adapter to services/agents
 * (its suggest agent, or its FixtureProvider for the model's wording) can replace `FixtureSuggestions`
 * without a change to the flow. Every place below is invented; any match to a real business is an accident.
 */
export interface SuggestionProvider {
  suggest(occasion: string, startsAt: Date): PlanOption[];
}

type Pick = Omit<PlanOption, 'order' | 'source'>;

const PICKS: Record<string, Pick[]> = {
  dinner: [
    { id: 'saffron-yard', name: 'Saffron Yard', area: 'Westlands', pricePerHead: 'KSh 1,800', fit: 82 },
    { id: 'kikos-kitchen', name: "Kiko's Kitchen", area: 'Kileleshwa', pricePerHead: 'KSh 1,500', fit: 78 },
    { id: 'mercato-verde', name: 'Mercato Verde', area: 'Kilimani', pricePerHead: 'KSh 2,200', fit: 74 },
  ],
  lunch: [
    { id: 'acacia-deli', name: 'Acacia Deli', area: 'Lavington', pricePerHead: 'KSh 1,200', fit: 80 },
    { id: 'sunbird-cafe', name: 'Sunbird Cafe', area: 'Westlands', pricePerHead: 'KSh 1,000', fit: 76 },
    { id: 'kiko-bowls', name: 'Kiko Bowls', area: 'Kilimani', pricePerHead: 'KSh 900', fit: 70 },
  ],
  brunch: [
    { id: 'sunbird-cafe', name: 'Sunbird Cafe', area: 'Westlands', pricePerHead: 'KSh 1,300', fit: 81 },
    { id: 'acacia-deli', name: 'Acacia Deli', area: 'Lavington', pricePerHead: 'KSh 1,400', fit: 77 },
    { id: 'mango-table', name: 'Mango Table', area: 'Karen', pricePerHead: 'KSh 1,700', fit: 72 },
  ],
  drinks: [
    { id: 'lantern-rooftop', name: 'Lantern Rooftop', area: 'Westlands', pricePerHead: 'KSh 1,500', fit: 83 },
    { id: 'baobab-social', name: 'Baobab Social', area: 'Kilimani', pricePerHead: 'KSh 1,200', fit: 79 },
    { id: 'jacaranda-taps', name: 'Jacaranda Taps', area: 'Lavington', pricePerHead: 'KSh 1,000', fit: 71 },
  ],
  'nyama choma': [
    { id: 'mbuzi-corner', name: 'Mbuzi Corner', area: 'Kiambu Rd', pricePerHead: 'KSh 1,600', fit: 80 },
    { id: 'choma-grove', name: 'Choma Grove', area: 'Karen', pricePerHead: 'KSh 1,900', fit: 77 },
    { id: 'kibanda-kings', name: 'Kibanda Kings', area: 'Ngong Rd', pricePerHead: 'KSh 1,300', fit: 73 },
  ],
  party: [
    { id: 'orbit-hall', name: 'Orbit Hall', area: 'Westlands', pricePerHead: 'KSh 1,000', fit: 78 },
    { id: 'lantern-rooftop', name: 'Lantern Rooftop', area: 'Westlands', pricePerHead: 'KSh 1,500', fit: 75 },
    { id: 'baobab-social', name: 'Baobab Social', area: 'Kilimani', pricePerHead: 'KSh 1,200', fit: 70 },
  ],
  coffee: [
    { id: 'sunbird-cafe', name: 'Sunbird Cafe', area: 'Westlands', pricePerHead: 'KSh 600', fit: 80 },
    { id: 'acacia-deli', name: 'Acacia Deli', area: 'Lavington', pricePerHead: 'KSh 700', fit: 76 },
  ],
  breakfast: [
    { id: 'sunbird-cafe', name: 'Sunbird Cafe', area: 'Westlands', pricePerHead: 'KSh 900', fit: 80 },
    { id: 'mango-table', name: 'Mango Table', area: 'Karen', pricePerHead: 'KSh 1,200', fit: 74 },
  ],
  hangout: [
    { id: 'baobab-social', name: 'Baobab Social', area: 'Kilimani', pricePerHead: 'KSh 1,200', fit: 78 },
    { id: 'lantern-rooftop', name: 'Lantern Rooftop', area: 'Westlands', pricePerHead: 'KSh 1,500', fit: 74 },
    { id: 'kiko-bowls', name: 'Kiko Bowls', area: 'Kilimani', pricePerHead: 'KSh 900', fit: 70 },
  ],
  'night out': [
    { id: 'lantern-rooftop', name: 'Lantern Rooftop', area: 'Westlands', pricePerHead: 'KSh 1,500', fit: 80 },
    { id: 'orbit-hall', name: 'Orbit Hall', area: 'Westlands', pricePerHead: 'KSh 1,000', fit: 76 },
    { id: 'baobab-social', name: 'Baobab Social', area: 'Kilimani', pricePerHead: 'KSh 1,200', fit: 72 },
  ],
};

export class FixtureSuggestions implements SuggestionProvider {
  /** Every call, so tests can check what was asked (the occasion and the time; never a person). */
  readonly calls: Array<{ occasion: string; startsAt: Date }> = [];
  suggest(occasion: string, startsAt: Date): PlanOption[] {
    this.calls.push({ occasion, startsAt });
    const list = PICKS[occasion] ?? PICKS['night out']!;
    return list.map((p, i) => ({ ...p, source: 'tilly' as const, order: i }));
  }
}

/** No ideas from Tilly: the crew add their own. What a real chat gets until a list of real places is joined. */
export class NoSuggestions implements SuggestionProvider {
  suggest(): PlanOption[] {
    return [];
  }
}

const MADE_UP_IDS: ReadonlySet<string> = new Set(Object.values(PICKS).flatMap((list) => list.map((p) => p.id)));

/** One of the invented places above (a friend's or the organiser's own idea is never one). */
export const isMadeUp = (o: PlanOption): boolean => o.source === 'tilly' && MADE_UP_IDS.has(o.id);

/** Can this transport reach a real phone? Yes, unless it says plainly that it is the in-memory fake. */
export const reachesPeople = (t: GraphTransport): boolean => t.simulated !== true;

/**
 * The last word on made-up places, below every setting: over a transport that can reach a real phone,
 * whatever list the caller gave, an invented place is dropped.
 */
export function realSuggestionsOnly(p: SuggestionProvider): SuggestionProvider {
  return { suggest: (occasion, startsAt) => p.suggest(occasion, startsAt).filter((o) => !isMadeUp(o)) };
}

/**
 * Takes invented places out of a plan saved by a test run, before a real chat can see it. A plan that
 * already chose one is called off without a word: there is no place to send people to. True when it changed.
 */
export function withoutMadeUp(s: Session): boolean {
  const gone = new Set(s.options.filter(isMadeUp).map((o) => o.id));
  if (!gone.size) return false;
  s.options = s.options.filter((o) => !gone.has(o.id)).map((o, order) => ({ ...o, order }));
  for (const p of Object.values(s.participants)) if (p.vote && gone.has(p.vote)) delete p.vote;
  if (s.winnerId && gone.has(s.winnerId)) {
    delete s.winnerId;
    s.status = 'cancelled';
  }
  return true;
}
