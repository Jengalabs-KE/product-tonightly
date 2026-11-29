import { type DiscoveryQueueClient, MockDiscoveryQueue } from './clients/discovery.js';
import { type HuddleClient, MockHuddleClient } from './clients/huddle.js';
import { MockTillyClient, type TillyClient } from './clients/tilly.js';
import type { GatewayConfig } from './config.js';
import { CostMeter, type DailyReport } from './cost/meter.js';
import { ContactLinks, type FlowContext } from './flows/context.js';
import * as notify from './flows/notify.js';
import { handleUserMessage } from './flows/user.js';
import { bookingDeliveryFailed, bookingTick, type BookingRequestInput, decideCounter, handleVenueMessage, registerVenueOptIn, requestBooking, type VenueOptInInput } from './flows/venue.js';
import { type ConsentKind, ConsentLog } from './privacy/consent.js';
import { memberRefFor, PhoneHasher } from './privacy/hash.js';
import { OptOutList } from './privacy/optout.js';
import { normalisePhone } from './privacy/redact.js';
import { forgetContact, sweepRetention } from './privacy/retention.js';
import { EncryptedContactVault } from './privacy/vault.js';
import { SendRateLimiter } from './send/rate-limit.js';
import { Sender } from './send/sender.js';
import { StatusTracker } from './send/status.js';
import { FetchTransport, type GraphTransport } from './send/transport.js';
import { ServiceWindows } from './send/windows.js';
import { type MediaStore, MemoryMediaStore } from './store/media.js';
import { BookingStore, PendingPosters, PlanThreads, VenueDirectory } from './store/state.js';
import { type Clock, systemClock } from './util/clock.js';
import { type Logger, silentLogger } from './util/logger.js';
import { IdempotencyStore } from './webhook/dedupe.js';
import { type InboundEvent, parseWebhook, PayloadError } from './webhook/parse.js';
import { verifySignature, verifySubscription } from './webhook/verify.js';

/** Hosts that template links may point to: our own sites, plus Google Maps for directions. */
function linkHosts(cfg: GatewayConfig): string[] {
  const own = [cfg.appLinkBase, cfg.planLinkBase].map((u) => new URL(u).hostname.toLowerCase());
  return [...new Set([...own, 'maps.google.com', 'www.google.com', 'google.com', 'maps.app.goo.gl'])];
}

export interface GatewayDeps {
  clock?: Clock;
  logger?: Logger;
  transport?: GraphTransport;
  huddle?: HuddleClient;
  tilly?: TillyClient;
  discovery?: DiscoveryQueueClient;
  media?: MediaStore;
  onBudgetAlert?: (level: 'warn' | 'over' | 'hard_stop', report: DailyReport) => void;
  random?: () => number;
}

export interface WebhookResult {
  status: number;
  handled: number;
  duplicates: number;
  ignored: number;
  error?: string;
}

/**
 * The WhatsApp gateway: one object that receives webhooks, runs the flows, and exposes the
 * commands the Tilly agents service and Huddle engine call (see `Command`).
 */
export class Gateway {
  readonly ctx: FlowContext;
  readonly idempotency = new IdempotencyStore();

  constructor(readonly cfg: GatewayConfig, deps: GatewayDeps = {}) {
    const clock = deps.clock ?? systemClock;
    const logger = deps.logger ?? silentLogger;
    const transport = deps.transport ?? new FetchTransport(cfg.graphBaseUrl, cfg.accessToken);
    const vault = new EncryptedContactVault(cfg.contactVaultKey);
    const consent = new ConsentLog();
    const optOut = new OptOutList();
    const windows = new ServiceWindows();
    const statuses = new StatusTracker();
    const meter = new CostMeter(cfg.dailyBudgetUsd, (level, report) => {
      logger.warn('budget.alert', { level, spentUsd: report.spentUsd, budgetUsd: report.budgetUsd });
      deps.onBudgetAlert?.(level, report);
    }, undefined, cfg.timeZone);
    const limiter = new SendRateLimiter(clock, cfg.sendRatePerSecond, cfg.perRecipientGapMs);
    const sender = new Sender({ transport, phoneNumberId: cfg.phoneNumberId, clock, meter, limiter, statuses, windows, vault, optOut, consent, logger, allowedLinkHosts: linkHosts(cfg), ...(deps.random ? { random: deps.random } : {}) });
    this.ctx = {
      cfg,
      clock,
      logger,
      hasher: new PhoneHasher(cfg.phoneHashPepper),
      vault,
      consent,
      optOut,
      windows,
      statuses,
      meter,
      sender,
      graph: transport,
      huddle: deps.huddle ?? new MockHuddleClient(),
      tilly: deps.tilly ?? new MockTillyClient(),
      discovery: deps.discovery ?? new MockDiscoveryQueue(),
      media: deps.media ?? new MemoryMediaStore(),
      threads: new PlanThreads(),
      venues: new VenueDirectory(),
      bookings: new BookingStore(),
      pendingPosters: new PendingPosters(),
      contacts: new ContactLinks(),
      posterCounts: new Map(),
    };
  }

  // ---- Webhook -----------------------------------------------------------

  handleVerify(query: URLSearchParams): { status: number; body: string } {
    const r = verifySubscription(query, this.cfg.verifyToken);
    return r.ok ? { status: 200, body: r.challenge } : { status: 403, body: 'forbidden' };
  }

  /**
   * POST /webhook. Checks the signature on the raw bytes, then handles each event once.
   * Returns 200 when every event was handled (or was a repeat), so Meta stops retrying.
   * If an event fails, its id is released and we return 500 so Meta delivers it again.
   */
  async handleWebhook(rawBody: Buffer | string, signature: string | undefined): Promise<WebhookResult> {
    const result: WebhookResult = { status: 200, handled: 0, duplicates: 0, ignored: 0 };
    if (!verifySignature(rawBody, signature, this.cfg.appSecret)) {
      this.ctx.logger.warn('webhook.bad_signature', {});
      return { ...result, status: 401, error: 'bad signature' };
    }
    let events: InboundEvent[];
    try {
      events = parseWebhook(JSON.parse(rawBody.toString()));
    } catch (e) {
      const msg = e instanceof PayloadError || e instanceof SyntaxError ? e.message : 'unreadable payload';
      this.ctx.logger.warn('webhook.bad_payload', { msg });
      // Signed by Meta but not for us (another field): acknowledge so it is not retried forever.
      return { ...result, status: 200, ignored: 1, error: msg };
    }
    const now = this.ctx.clock.now();
    for (const ev of events) {
      // Signed bodies carry no expiry. An event older than the de-duplication window could be a
      // replay we no longer remember, so it is acknowledged and not acted on.
      if (!(now.getTime() - ev.at.getTime() < this.idempotency.ttlMs)) {
        this.ctx.logger.warn('webhook.too_old', { kind: ev.kind });
        result.ignored++;
        continue;
      }
      const key = ev.kind === 'message' ? `m:${ev.messageId}` : `s:${ev.messageId}:${ev.status}`;
      if (!this.idempotency.claim(key, this.ctx.clock.now())) {
        result.duplicates++;
        continue;
      }
      try {
        const handled = ev.kind === 'message' ? await this.onMessage(ev) : await this.onStatus(ev);
        if (handled) result.handled++;
        else result.ignored++;
      } catch (e) {
        this.idempotency.release(key);
        this.ctx.logger.error('webhook.handler_failed', { kind: ev.kind, error: (e as Error).message });
        result.status = 500;
        result.error = 'handler failed';
      }
    }
    return result;
  }

  private async onMessage(ev: Extract<InboundEvent, { kind: 'message' }>): Promise<boolean> {
    // Only messages to our own number, with a readable timestamp.
    if (ev.phoneNumberId !== this.cfg.phoneNumberId || Number.isNaN(ev.at.getTime())) return false;
    const c = this.ctx;
    const who = c.hasher.hash(ev.from);
    // The number is needed to reply; it is kept only in the encrypted vault.
    c.vault.put(who, normalisePhone(ev.from), ev.at);
    c.consent.markBack(who);
    c.windows.opened(who, ev.at);
    const venue = c.venues.byPhone(who);
    if (venue) await handleVenueMessage(c, ev, venue);
    else await handleUserMessage(c, ev, who);
    return true;
  }

  private async onStatus(ev: Extract<InboundEvent, { kind: 'status' }>): Promise<boolean> {
    const c = this.ctx;
    const known = c.statuses.update(ev.messageId, ev.status, ev.at, ev.errorCodes);
    c.meter.settle(ev.messageId, ev.status, ev.pricing);
    if (ev.status === 'failed') await bookingDeliveryFailed(c, ev.messageId, ev.errorCodes);
    return known;
  }

  // ---- Commands from the agents service, the Huddle engine and the app ----

  registerVenueOptIn(input: VenueOptInInput) {
    return registerVenueOptIn(this.ctx, input);
  }

  /** App users who turn on WhatsApp updates in Settings. Returns their WhatsApp member ref. */
  registerContact(input: { memberRef: string; phone: string; consent: ConsentKind[]; noticeVersion: string }): { waRef: string } {
    const c = this.ctx;
    const now = c.clock.now();
    const h = c.hasher.hash(input.phone);
    c.vault.put(h, normalisePhone(input.phone), now);
    c.contacts.link(input.memberRef, h);
    for (const kind of input.consent) c.consent.record({ subject: h, kind, granted: true, source: 'app_settings', noticeVersion: input.noticeVersion, at: now });
    return { waRef: memberRefFor(h) };
  }

  /** Consent changes made in the app (for example marketing on or off). */
  recordConsent(input: { memberRef: string; kind: ConsentKind; granted: boolean; noticeVersion: string }): boolean {
    const h = this.ctx.contacts.resolve(input.memberRef);
    if (!h) return false;
    this.ctx.consent.record({ subject: h, kind: input.kind, granted: input.granted, source: 'app_settings', noticeVersion: input.noticeVersion, at: this.ctx.clock.now() });
    return true;
  }

  /** Adds an app member's WhatsApp to a plan thread (they joined in the app). */
  addToPlan(planId: string, memberRef: string, planEnd: Date): boolean {
    const h = this.ctx.contacts.resolve(memberRef);
    if (!h) return false;
    this.ctx.threads.add(planId, h, this.ctx.clock.now(), planEnd);
    return true;
  }

  sendPlanInvite(planId: string, memberRef: string) {
    return notify.sendPlanInvite(this.ctx, planId, memberRef);
  }
  sendVoteReminders(planId: string, requestId?: string) {
    return notify.sendVoteReminders(this.ctx, planId, requestId);
  }
  notifyItsOn(planId: string, slot: Date) {
    return notify.notifyItsOn(this.ctx, planId, slot);
  }
  sendPlanReminder(planId: string, placeName: string, slot: Date, directionsLink: string) {
    return notify.sendPlanReminder(this.ctx, planId, placeName, slot, directionsLink);
  }
  requestBooking(input: BookingRequestInput) {
    return requestBooking(this.ctx, input);
  }
  /** The organiser's answer to a counter-offer, from the app (same organiser check as the WhatsApp button). */
  counterDecision(input: { bookingId: string; memberRef: string; answer: 'accept' | 'decline'; offered: Date }) {
    return decideCounter(this.ctx, input.memberRef, input.bookingId, input.answer, input.offered);
  }
  sendSquareUp(input: { memberRef: string; planName: string; amount: string; payeeFirstName: string; splitLink: string; planId: string }) {
    return notify.sendSquareUp(this.ctx, input.memberRef, input.planName, input.amount, input.payeeFirstName, input.splitLink, input.planId);
  }
  sendTakePrompt(input: { memberRef: string; placeName: string; takeLink: string }) {
    return notify.sendTakePrompt(this.ctx, input.memberRef, input.placeName, input.takeLink);
  }

  /** Data subject deletion request (account deleted in the app). */
  async forgetPerson(memberRef: string): Promise<boolean> {
    const h = this.ctx.contacts.resolve(memberRef);
    if (!h) return false;
    await forgetContact(this.ctx, h);
    return true;
  }

  costReport(): DailyReport {
    return this.ctx.meter.report(this.ctx.clock.now());
  }

  /** Run every minute: booking timers; hourly is enough for retention, but it is cheap. */
  async tick(): Promise<void> {
    await bookingTick(this.ctx);
    await sweepRetention(this.ctx, this.idempotency);
    this.ctx.sender.sweepKeys(this.ctx.clock.now());
  }
}
