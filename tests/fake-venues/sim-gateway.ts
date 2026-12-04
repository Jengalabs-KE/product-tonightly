/**
 * The booking executor's gateway port on the WhatsApp gateway simulator (B29 part 2).
 *
 * Sends go through the gateway's real send layer (`Sender`: opt-out, consent, templates, the 24-hour window, the
 * idempotency key) to its fake Graph API, whose outbox the tests read. Inbound webhooks are built and signed by the
 * gateway's `InboundBuilder` and go through its signature check, its webhook parser and its de-duplication store.
 *
 * What this adapter does not use: the gateway's own booking flow (`requestBooking`, `bookingTick`,
 * `handleVenueMessage`). `Gateway.handleWebhook` would hand venue messages to that flow, so the receiver below
 * calls the same pieces it does (signature, parser, de-duplication, the service window) and hands the events to
 * the executor instead. In the API that needs a one-line switch in `services/whatsapp` (DESIGN.md, part 2).
 *
 * Every number is in the reserved fake range. Nothing here reaches a network.
 */
import { Gateway, FakeClock, FakeGraph, InboundBuilder, TEMPLATES, isRetryableGraphCode, parseWebhook, testConfig, verifySignature, type TemplateName } from '../../services/whatsapp/src/index.js';
import type { GatewayEvent, GatewayPort, GatewaySendResult, InboundContent, OutboundRequest } from '../../services/agents/src/booking/gateway-port.js';

export interface SimVenue {
  placeId: string;
  name: string;
  /** Fake number, digits only. */
  phone: string;
}

export interface Delivered {
  status: number;
  duplicates: number;
  handled: number;
}

export type GatewayEventHandler = (ev: GatewayEvent, now: Date, body: string) => Promise<unknown>;

const PEOPLE_NUMBER_ID = '100000000000001';
const VENUE_NUMBER_ID = '100000000000009';

export class SimGateway implements GatewayPort {
  readonly clock: FakeClock;
  readonly graph: FakeGraph;
  readonly gw: Gateway;
  readonly inbound: InboundBuilder;
  private readonly byHash = new Map<string, SimVenue>();
  private readonly byPlace = new Map<string, SimVenue>();
  private handler: GatewayEventHandler = async () => undefined;

  constructor(venues: SimVenue[], start: Date, idPrefix = 'SIM') {
    const cfg = testConfig({ venuePhoneNumberId: VENUE_NUMBER_ID, perRecipientGapMs: 0 });
    this.clock = new FakeClock(start);
    this.graph = new FakeGraph([PEOPLE_NUMBER_ID, VENUE_NUMBER_ID]);
    this.gw = new Gateway(cfg, { clock: this.clock, transport: this.graph, random: () => 0 });
    this.inbound = new InboundBuilder({ appSecret: cfg.appSecret, phoneNumberId: VENUE_NUMBER_ID, displayNumber: cfg.displayNumber, businessAccountId: cfg.businessAccountId, idPrefix });
    for (const v of venues) {
      // The venue's own opt-in (its claim flow): the consent the send layer checks before a booking template.
      this.gw.registerVenueOptIn({ venueId: v.placeId, name: v.name, phone: v.phone, method: 'venue_claim_flow', recordedBy: 'sim', evidenceRef: 'sim' });
      const h = this.gw.ctx.hasher.hash(v.phone);
      this.byHash.set(h, v);
      this.byPlace.set(v.placeId, v);
    }
  }

  /** Where inbound events go (the executor). */
  onEvent(handler: GatewayEventHandler): void {
    this.handler = handler;
  }

  async send(req: OutboundRequest): Promise<GatewaySendResult> {
    const v = this.byPlace.get(req.placeId);
    if (!v) return { status: 'failed_perm', reason: 'no venue number on file' };
    const to = this.gw.ctx.hasher.hash(v.phone);
    const m = req.message;
    const message =
      m.type === 'template'
        ? { type: 'template' as const, name: m.name as TemplateName, vars: m.vars, ...(m.buttonPayloads ? { buttonPayloads: m.buttonPayloads } : {}) }
        : { type: 'text' as const, body: m.body };
    const r = await this.gw.ctx.sender.send(to, message, { purpose: `booking_${req.step}`, idempotencyKey: req.key, line: 'venue', bookingId: req.bookingId, essential: true, ...(req.replyTo ? { replyTo: req.replyTo } : {}) });
    if (r.ok) return { status: 'accepted', messageId: r.messageId };
    if (r.reason === 'duplicate') return r.messageId ? { status: 'accepted', messageId: r.messageId, repeat: true } : { status: 'in_flight' };
    if ((r.reason === 'api_error' && isRetryableGraphCode(r.errorCode)) || r.reason === 'budget') return { status: 'failed_temp', detail: r.detail };
    return { status: 'failed_perm', reason: `${r.reason}: ${r.detail}` };
  }

  /** The venue said STOP: the gateway's own opt-out list, so its send layer refuses anything more. */
  optOut(placeId: string, at: Date): void {
    const v = this.byPlace.get(placeId);
    if (v) this.gw.ctx.optOut.add(this.gw.ctx.hasher.hash(v.phone), at);
  }

  /** POST /webhook: the signature, the parser and the de-duplication store of the gateway, then the executor. */
  async receive(raw: string, signature: string | undefined): Promise<Delivered> {
    const out: Delivered = { status: 200, duplicates: 0, handled: 0 };
    if (!verifySignature(raw, signature, this.gw.cfg.appSecret)) return { ...out, status: 401 };
    const now = this.clock.now();
    for (const ev of parseWebhook(JSON.parse(raw))) {
      if (!(now.getTime() - ev.at.getTime() < this.gw.idempotency.ttlMs)) continue;
      const key = ev.kind === 'message' ? `m:${ev.messageId}` : `s:${ev.messageId}:${ev.status}`;
      if (!this.gw.idempotency.claim(key, now)) {
        out.duplicates += 1;
        continue;
      }
      try {
        if (ev.kind === 'status') {
          this.gw.ctx.statuses.update(ev.messageId, ev.status, ev.at, ev.errorCodes);
          await this.handler({ kind: 'status', messageId: ev.messageId, status: ev.status }, now, '');
        } else {
          if (ev.phoneNumberId !== VENUE_NUMBER_ID) continue;
          const who = this.gw.ctx.hasher.hash(ev.from);
          // The venue wrote: the 24-hour window for free-form replies opens on the venue line.
          this.gw.ctx.windows.opened(who, ev.at, 'venue');
          const c = ev.content;
          const content: InboundContent = c.type === 'text' ? { type: 'text', text: c.text } : c.type === 'button' ? { type: 'button', id: c.id, title: c.title } : { type: 'other', waType: c.type };
          const body = c.type === 'text' ? c.text : c.type === 'button' ? c.title : '';
          await this.handler({ kind: 'message', messageId: ev.messageId, placeId: this.byHash.get(who)?.placeId ?? null, ...(ev.replyTo ? { replyTo: ev.replyTo } : {}), content }, now, body);
        }
        out.handled += 1;
      } catch (e) {
        this.gw.idempotency.release(key);
        throw e;
      }
    }
    return out;
  }

  /** The last message we sent to a venue (WhatsApp puts its ID in a reply's context). */
  lastTo(placeId: string): string | undefined {
    const v = this.byPlace.get(placeId);
    return v ? this.graph.last(v.phone)?.messageId : undefined;
  }

  phoneOf(placeId: string): string {
    return this.byPlace.get(placeId)!.phone;
  }
}

/**
 * A stand-in for the `venue_hold_request` template, which the gateway's catalogue does not have yet (B22 owns it).
 * Only for the simulator run of the 7 hold scripts; `removeHoldTemplateStandIn` takes it out again.
 */
export function addHoldTemplateStandIn(): void {
  (TEMPLATES as Record<string, unknown>)['venue_hold_request'] = {
    name: 'venue_hold_request',
    category: 'utility',
    language: 'en',
    audience: 'venue',
    needs: 'venue_booking_requests',
    essential: true,
    body:
      "Hello, this is Tilly, Tonightly's booking assistant (AI), writing for a guest. " +
      'Could you hold a table for {{1}} on {{2}} at {{3}} until {{4}}? The guest confirms or releases it by then. Guest name: {{5}}. ' +
      'Please tap a reply below.',
    params: ['party size', 'day', 'time', 'confirm-by time', 'guest first name'],
    example: ['6', 'Fri 4 Dec', '8pm', '3:20pm', 'Wanjiru'],
    buttons: [
      { type: 'quick_reply', text: 'Yes' },
      { type: 'quick_reply', text: 'No' },
      { type: 'quick_reply', text: 'Suggest another time' },
    ],
    footer: 'Reply STOP to stop booking requests.',
  };
}

export function removeHoldTemplateStandIn(): void {
  delete (TEMPLATES as Record<string, unknown>)['venue_hold_request'];
}
