/**
 * In-memory mocks of every tool, backed by the made-up fixtures.
 * Costs per call follow the research estimates (knowledge/research, finder report):
 * search about $5 per 1,000, a page read about 1 Firecrawl credit, a live social pull about $0.12,
 * a WhatsApp utility template about $0.004.
 */
import { areaByName } from '../../fixtures/areas.js';
import { EVENTS } from '../../fixtures/events.js';
import { PLACES } from '../../fixtures/places.js';
import { PAGES, SOCIAL, WEB_SEARCH, type SearchFixture, type SocialFixture } from '../../fixtures/web.js';
import type { Place, TonightEvent } from '../../types.js';
import type { Clock } from '../../util/clock.js';
import { CounterIds, type IdMaker } from '../../util/ids.js';
import { normalise } from '../../util/text.js';
import type {
  AvailabilityCheck,
  Calendar,
  CalendarEvent,
  Costed,
  EventQuery,
  EventsSearch,
  ExtractedPage,
  MapsTravel,
  MpesaStkPush,
  Notifier,
  PageExtract,
  PlaceQuery,
  PlacesSearch,
  QueueItem,
  Slot,
  SocialPost,
  SocialSearch,
  Tools,
  VerificationQueue,
  WebResult,
  WebSearch,
  WhatsAppMessage,
  WhatsAppSend,
} from '../interfaces.js';

export const TOOL_PRICES = {
  webSearch: 0.005,
  // Our own page reader costs nothing per page (plan/10 section 9); a hosted reader would be about $0.004.
  pageFetch: 0,
  socialPull: 0.12,
  travelTime: 0.005,
  whatsappTemplate: 0.004,
  whatsappService: 0,
};

export class ToolError extends Error {
  constructor(
    message: string,
    readonly code: 'timeout' | 'not_found' | 'not_allowed' | 'failed',
  ) {
    super(message);
    this.name = 'ToolError';
  }
  /** Timeouts and generic failures are worth a retry; the rest are not. */
  get temporary(): boolean {
    return this.code === 'timeout' || this.code === 'failed';
  }
}

const inList = (list: string[] | undefined, v: string) =>
  !list || list.length === 0 || list.some((x) => x.toLowerCase() === v.toLowerCase());
const anyTag = (want: string[] | undefined, have: string[]) =>
  !want || want.length === 0 || want.some((t) => have.includes(t));

export class MockPlaces implements PlacesSearch {
  calls = 0;
  constructor(private readonly places: Place[] = PLACES) {}
  async search(q: PlaceQuery): Promise<Costed<Place[]>> {
    this.calls++;
    const name = q.nameContains ? normalise(q.nameContains) : undefined;
    const data = this.places
      .filter((p) => p.city === q.city)
      .filter((p) => !q.categories?.length || q.categories.includes(p.category))
      .filter((p) => anyTag(q.tags, p.tags))
      .filter((p) => inList(q.areas, p.area))
      .filter((p) => !name || normalise(p.name).includes(name))
      .sort((a, b) => (b.rating ?? 0) - (a.rating ?? 0))
      .slice(0, q.limit ?? 50);
    return { data, costUsd: 0 };
  }
  async get(id: string) {
    return this.places.find((p) => p.id === id);
  }
  async findByName(city: string, name: string) {
    const n = normalise(name);
    return this.places.find((p) => p.city === city && normalise(p.name) === n);
  }
}

export class MockEvents implements EventsSearch {
  calls = 0;
  constructor(private readonly events: TonightEvent[] = EVENTS) {}
  async search(q: EventQuery): Promise<Costed<TonightEvent[]>> {
    this.calls++;
    const from = new Date(q.from).getTime();
    const to = new Date(q.to).getTime();
    const data = this.events
      .filter((e) => e.city === q.city)
      .filter((e) => {
        const s = new Date(e.start).getTime();
        const end = e.end ? new Date(e.end).getTime() : s;
        return s <= to && end >= from;
      })
      .filter((e) => !q.categories?.length || q.categories.includes(e.category))
      .filter((e) => anyTag(q.tags, e.tags))
      .filter((e) => inList(q.areas, e.area))
      .filter((e) => !q.venueId || e.venueId === q.venueId)
      .sort((a, b) => a.start.localeCompare(b.start))
      .slice(0, q.limit ?? 50);
    return { data, costUsd: 0 };
  }
  async findByTitle(city: string, title: string, onDay: string) {
    const n = normalise(title);
    return this.events.find((e) => e.city === city && normalise(e.title) === n && e.start.startsWith(onDay));
  }
}

function matchFixture<T extends { terms: string[] }>(fixtures: T[], query: string): T | undefined {
  const q = normalise(query.replace(/_/g, ' '));
  return fixtures.find((f) => f.terms.every((t) => q.includes(normalise(t))));
}

export class MockWebSearch implements WebSearch {
  calls: string[] = [];
  constructor(private readonly fixtures: SearchFixture[] = WEB_SEARCH) {}
  async search(q: { query: string; count: number; country: string }): Promise<Costed<WebResult[]>> {
    this.calls.push(q.query);
    const f = matchFixture(this.fixtures, q.query);
    return { data: (f?.results ?? []).slice(0, q.count), costUsd: TOOL_PRICES.webSearch };
  }
}

export class MockPageExtract implements PageExtract {
  calls: string[] = [];
  constructor(
    private readonly clock: Clock,
    private readonly pages: Record<string, ExtractedPage | 'timeout'> = PAGES,
  ) {}
  async fetch(url: string, _opts: { timeoutMs: number }): Promise<Costed<ExtractedPage>> {
    this.calls.push(url);
    const page = this.pages[url];
    if (page === 'timeout') throw new ToolError(`Timed out reading ${url}`, 'timeout');
    if (!page) throw new ToolError(`No page at ${url}`, 'not_found');
    return { data: { ...page, fetchedAt: this.clock.now().toISOString() }, costUsd: TOOL_PRICES.pageFetch };
  }
}

export class MockSocial implements SocialSearch {
  calls: string[] = [];
  constructor(private readonly fixtures: SocialFixture[] = SOCIAL) {}
  async search(q: { query: string; city: string; maxPosts: number }): Promise<Costed<SocialPost[]>> {
    this.calls.push(q.query);
    const f = matchFixture(this.fixtures, q.query);
    return { data: (f?.posts ?? []).slice(0, q.maxPosts), costUsd: TOOL_PRICES.socialPull };
  }
}

export class MockMaps implements MapsTravel {
  calls = 0;
  async travelMinutes(q: { fromArea: string; toArea: string; mode: 'drive' | 'walk' | 'matatu'; at: string }): Promise<Costed<number>> {
    this.calls++;
    const a = areaByName(q.fromArea);
    const b = areaByName(q.toArea);
    if (!a || !b) return { data: 30, costUsd: TOOL_PRICES.travelTime };
    const km = haversineKm(a.lat, a.lng, b.lat, b.lng);
    const speed = q.mode === 'walk' ? 4.5 : q.mode === 'matatu' ? 15 : 20; // Nairobi traffic
    return { data: Math.round(5 + (km / speed) * 60), costUsd: TOOL_PRICES.travelTime };
  }
  directionsUrl(placeName: string, area: string): string {
    return `https://maps.example/dir/?destination=${encodeURIComponent(`${placeName}, ${area}, Nairobi`)}`;
  }
  rideLink(toArea: string): string {
    return `https://rides.example/request?to=${encodeURIComponent(`${toArea}, Nairobi`)}`;
  }
}

function haversineKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const r = (d: number) => (d * Math.PI) / 180;
  const dLat = r(lat2 - lat1);
  const dLon = r(lon2 - lon1);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(r(lat1)) * Math.cos(r(lat2)) * Math.sin(dLon / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(h));
}

export class MockAvailability implements AvailabilityCheck {
  booked: { venueRef: string; slot: Slot; reference: string; approvalId: string }[] = [];
  /** Tests set this to make the partner refuse a booking. */
  refuseBookings = false;
  /** venueRef to free slots. Tests set these. */
  slotsByVenue = new Map<string, Slot[]>();
  constructor(private readonly ids: IdMaker) {}
  async slots(q: { venueRef: string; from: string; to: string; partySize: number }): Promise<Costed<Slot[]>> {
    const all = this.slotsByVenue.get(q.venueRef) ?? [];
    const from = new Date(q.from).getTime();
    const to = new Date(q.to).getTime();
    const data = all.filter((s) => {
      const t = new Date(s.start).getTime();
      return t >= from && t <= to && s.partySize >= q.partySize;
    });
    return { data, costUsd: 0 };
  }
  async book(q: { venueRef: string; slot: Slot; guestFirstName: string; approvalId: string }) {
    if (this.refuseBookings) return { data: { ok: false }, costUsd: 0 };
    const reference = this.ids.next('pbk');
    this.booked.push({ venueRef: q.venueRef, slot: q.slot, reference, approvalId: q.approvalId });
    return { data: { ok: true, reference }, costUsd: 0 };
  }
}

export class MockWhatsApp implements WhatsAppSend {
  sent: (WhatsAppMessage & { messageId: string; at: string })[] = [];
  optedIn = new Set<string>();
  stopped = new Set<string>();
  /** Tests queue failures here: each send takes the next one. */
  failNext: ('temporary' | 'permanent')[] = [];
  private byKey = new Map<string, string>();
  constructor(
    private readonly clock: Clock,
    private readonly ids: IdMaker,
    places: Place[] = PLACES,
  ) {
    for (const p of places) if (p.booking.kind === 'whatsapp' && p.booking.optedIn) this.optedIn.add(p.booking.venueRef);
  }
  async canMessage(to: string) {
    return this.optedIn.has(to) && !this.stopped.has(to);
  }
  async send(msg: WhatsAppMessage) {
    if (!(await this.canMessage(msg.to))) throw new ToolError(`${msg.to} has not opted in or said stop`, 'not_allowed');
    if (msg.kind === 'template' && !msg.template) throw new ToolError('Template message without a template', 'not_allowed');
    if (!msg.idempotencyKey) throw new ToolError('Message without an idempotency key', 'not_allowed');
    // The gateway refuses a repeat: same key, same message, nothing sent again.
    const seen = this.byKey.get(msg.idempotencyKey);
    if (seen) return { data: { messageId: seen }, costUsd: 0 };
    const fail = this.failNext.shift();
    if (fail === 'temporary') throw new ToolError('Gateway busy (503)', 'failed');
    if (fail === 'permanent') throw new ToolError('Number is not on WhatsApp', 'not_allowed');
    const messageId = this.ids.next('wam');
    this.byKey.set(msg.idempotencyKey, messageId);
    this.sent.push({ ...msg, messageId, at: this.clock.now().toISOString() });
    return { data: { messageId }, costUsd: msg.kind === 'template' ? TOOL_PRICES.whatsappTemplate : TOOL_PRICES.whatsappService };
  }
  async recordStop(to: string) {
    this.stopped.add(to);
  }
  deepLink(venueRef: string, text: string) {
    return `https://wa.me/message/${encodeURIComponent(venueRef)}?text=${encodeURIComponent(text)}`;
  }
}

export class MockMpesa implements MpesaStkPush {
  requests: { payerRef: string; amountKes: number; payeeTill: string; reference: string; approvalId: string }[] = [];
  constructor(private readonly ids: IdMaker) {}
  async request(q: { payerRef: string; amountKes: number; payeeTill: string; reference: string; approvalId: string }) {
    this.requests.push(q);
    return { data: { checkoutRequestId: this.ids.next('stk') }, costUsd: 0 };
  }
}

export class MockCalendar implements Calendar {
  invites: { userRef: string; event: CalendarEvent }[] = [];
  async invite(q: { userRef: string; event: CalendarEvent }) {
    this.invites.push(q);
    return { data: { ok: true }, costUsd: 0 };
  }
}

export class MockQueue implements VerificationQueue {
  items: (QueueItem & { queueId: string })[] = [];
  constructor(private readonly ids: IdMaker) {}
  async insert(item: QueueItem) {
    const queueId = this.ids.next('vq');
    this.items.push({ ...item, queueId });
    return { queueId };
  }
}

export class MockNotifier implements Notifier {
  sent: { userRef: string; text: string; buttons?: string[]; subjectId: string }[] = [];
  async notify(q: { userRef: string; text: string; buttons?: string[]; subjectId: string }) {
    this.sent.push(q);
  }
}

export interface MockTools extends Tools {
  places: MockPlaces;
  events: MockEvents;
  web: MockWebSearch;
  pages: MockPageExtract;
  social: MockSocial;
  maps: MockMaps;
  availability: MockAvailability;
  whatsapp: MockWhatsApp;
  mpesa: MockMpesa;
  calendar: MockCalendar;
  queue: MockQueue;
  notifier: MockNotifier;
}

export function createMockTools(clock: Clock, ids: IdMaker = new CounterIds()): MockTools {
  return {
    places: new MockPlaces(),
    events: new MockEvents(),
    web: new MockWebSearch(),
    pages: new MockPageExtract(clock),
    social: new MockSocial(),
    maps: new MockMaps(),
    availability: new MockAvailability(ids),
    whatsapp: new MockWhatsApp(clock, ids),
    mpesa: new MockMpesa(ids),
    calendar: new MockCalendar(),
    queue: new MockQueue(ids),
    notifier: new MockNotifier(),
  };
}
