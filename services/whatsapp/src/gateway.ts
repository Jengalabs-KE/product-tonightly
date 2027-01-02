import { type ClaimClient, MockClaimClient } from './clients/claims.js';
import { type DiscoveryQueueClient, MockDiscoveryQueue } from './clients/discovery.js';
import { type HuddleClient, MockHuddleClient } from './clients/huddle.js';
import { MockTillyClient, type TillyClient } from './clients/tilly.js';
import type { GatewayConfig } from './config.js';
import { CostMeter, type DailyReport } from './cost/meter.js';
import { ContactLinks, type FlowContext } from './flows/context.js';
import * as notify from './flows/notify.js';
import { handleUserMessage } from './flows/user.js';
import { bookingDeliveryFailed, bookingTick, type BookingRequestInput, closeAtNumber, decideCounter, handleVenueMessage, registerStoppedVenue, registerVenueOptIn, requestBooking, stopVenues, type VenueOptInInput, venueOptOut } from './flows/venue.js';
import { type ConsentKind, ConsentLog } from './privacy/consent.js';
import { memberRefFor, type PhoneHash, PhoneHasher } from './privacy/hash.js';
import { OptOutList } from './privacy/optout.js';
import { normalisePhone } from './privacy/redact.js';
import { forgetContact, sweepRetention } from './privacy/retention.js';
import { EncryptedContactVault } from './privacy/vault.js';
import { SendRateLimiter } from './send/rate-limit.js';
import { Sender, type SenderDeps, type SendKeyStore } from './send/sender.js';
import { StatusTracker } from './send/status.js';
import { FetchTransport, type GraphTransport } from './send/transport.js';
import { type Line, ServiceWindows } from './send/windows.js';
import { asksToStop, classify } from './flows/scope-guard.js';
import { copy, NOTICE_VERSIONS } from './templates/copy.js';
import type { TemplateName } from './templates/catalogue.js';
import { type Change, cloneSnapshot, diffSnapshots, emptySnapshot, type Snapshot } from './store/snapshot.js';
import { DAY } from './util/clock.js';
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
  claims?: ClaimClient;
  media?: MediaStore;
  /** Durable idempotency keys for sends (the API worker keeps them in the database). */
  sendKeys?: SendKeyStore;
  /** Only these templates may go out (the ones Meta approved). Missing: all catalogue templates. */
  templateApproved?: (name: TemplateName) => boolean;
  /** A person's own setting in the app, asked before every message to them (send/sender.ts). */
  personSaysNo?: SenderDeps['personSaysNo'];
  /** A no that was given and is not carried out yet (Sender). The host reads its queue. */
  noWaits?: SenderDeps['noWaits'];
  onBudgetAlert?: (level: 'warn' | 'over' | 'hard_stop', report: DailyReport) => void;
  random?: () => number;
}

/** Why and since when a number is forgotten. `reason` is what the proof of consent says about the yes that ends. */
export interface Forget {
  stays?: boolean;
  reason?: string;
  at?: Date;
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
  private readonly sealedVault: EncryptedContactVault;

  constructor(readonly cfg: GatewayConfig, deps: GatewayDeps = {}) {
    if (cfg.venuePhoneNumberId && cfg.venuePhoneNumberId === cfg.phoneNumberId) throw new Error('the venue number must differ from the people number');
    const clock = deps.clock ?? systemClock;
    const logger = deps.logger ?? silentLogger;
    const transport = deps.transport ?? new FetchTransport(cfg.graphBaseUrl, cfg.accessToken);
    const vault = new EncryptedContactVault(cfg.contactVaultKey);
    const consent = new ConsentLog();
    const optOut = new OptOutList();
    this.sealedVault = vault;
    const windows = new ServiceWindows(DAY, Boolean(cfg.venuePhoneNumberId));
    const statuses = new StatusTracker();
    const meter = new CostMeter(cfg.dailyBudgetUsd, (level, report) => {
      logger.warn('budget.alert', { level, spentUsd: report.spentUsd, budgetUsd: report.budgetUsd });
      deps.onBudgetAlert?.(level, report);
    }, undefined, cfg.timeZone);
    const limiter = new SendRateLimiter(clock, cfg.sendRatePerSecond, cfg.perRecipientGapMs);
    const sender = new Sender({
      transport,
      phoneNumberId: cfg.phoneNumberId,
      ...(cfg.venuePhoneNumberId ? { venuePhoneNumberId: cfg.venuePhoneNumberId } : {}),
      ...(deps.sendKeys ? { keys: deps.sendKeys } : {}),
      ...(deps.templateApproved ? { templateApproved: deps.templateApproved } : {}),
      clock,
      meter,
      limiter,
      statuses,
      windows,
      vault,
      optOut,
      consent,
      ...(deps.personSaysNo ? { personSaysNo: deps.personSaysNo } : {}),
      ...(deps.noWaits ? { noWaits: deps.noWaits } : {}),
      logger,
      allowedLinkHosts: linkHosts(cfg),
      ...(deps.random ? { random: deps.random } : {}),
    });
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
      claims: deps.claims ?? new MockClaimClient(),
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
        const handled = await this.handleEvent(ev);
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

  /**
   * One event from a webhook, already checked and de-duplicated by the caller. The API checks the
   * signature and stores each event once (its inbox), then the WhatsApp worker calls this.
   * Returns false for an event that is not for us.
   */
  handleEvent(ev: InboundEvent): Promise<boolean> {
    return ev.kind === 'message' ? this.onMessage(ev) : this.onStatus(ev);
  }

  /** Is this message a STOP, read as `handleEvent` reads it? The host never makes a STOP wait behind other messages. */
  asksToStop(ev: InboundEvent): boolean {
    if (ev.kind !== 'message') return false;
    return this.lineOf(ev.phoneNumberId) !== null && asksToStop(ev.content, this.asVenue(ev));
  }

  /** Is this read as a venue's booking talk? */
  private asVenue(ev: Extract<InboundEvent, { kind: 'message' }>): boolean {
    return (this.lineOf(ev.phoneNumberId) === 'venue' || !this.cfg.venuePhoneNumberId) && this.ctx.venues.byPhone(this.ctx.hasher.hash(ev.from)) !== undefined;
  }

  /**
   * A person sent this before we forgot their number, and it is read only now. It is about what is gone: acted on, a
   * START or JOIN would start the number again. A STOP still holds (`stopNumber`). A venue's booking talk is its own.
   * `gone`: when the host knows an account on this number to have gone, of which nothing was held here.
   */
  sentBeforeForgotten(ev: InboundEvent, gone: Date | null = null): boolean {
    if (ev.kind !== 'message' || this.asVenue(ev)) return false;
    return [this.ctx.consent.forgottenAt(this.ctx.hasher.hash(ev.from)), gone].some((at) => at && ev.at <= at);
  }

  /**
   * A STOP whose words are gone before it could be handled (the host keeps a message for a short time only): it still
   * holds, for this number and for the venue behind it. No answer goes out, there is nothing left to answer.
   */
  async stopNumber(who: PhoneHash, sentAt: Date): Promise<void> {
    const c = this.ctx;
    c.optOut.add(who, sentAt);
    c.consent.withdrawAll(who, 'whatsapp_reply', NOTICE_VERSIONS.stop, c.clock.now());
    const venue = c.venues.byPhone(who);
    if (venue) await stopVenues(c, venue, sentAt);
    await closeAtNumber(c, who);
  }

  /** Would this message lift a STOP? Only START does. */
  asksToStart(ev: InboundEvent): boolean {
    return ev.kind === 'message' && classify(ev.content).kind === 'start';
  }

  /** Which of our numbers an event came in on, or null if it is not ours. */
  lineOf(phoneNumberId: string): Line | null {
    if (phoneNumberId === this.cfg.phoneNumberId) return 'people';
    if (this.cfg.venuePhoneNumberId && phoneNumberId === this.cfg.venuePhoneNumberId) return 'venue';
    return null;
  }

  private async onMessage(ev: Extract<InboundEvent, { kind: 'message' }>): Promise<boolean> {
    // Only messages to our own numbers, with a readable timestamp.
    const line = this.lineOf(ev.phoneNumberId);
    if (!line || Number.isNaN(ev.at.getTime())) return false;
    const c = this.ctx;
    const who = c.hasher.hash(ev.from);
    // The number is needed to reply; it is kept only in the encrypted vault.
    c.vault.put(who, normalisePhone(ev.from), ev.at);
    c.consent.markBack(who);
    c.windows.opened(who, ev.at, line);
    const intent = classify(ev.content);
    if (intent.kind === 'claim') {
      await this.onClaim(ev, who, line, intent.code);
      return true;
    }
    const venue = c.venues.byPhone(who);
    const twoNumbers = Boolean(this.cfg.venuePhoneNumberId);
    if (line === 'venue') {
      // The venue number takes booking talk only.
      if (venue) await handleVenueMessage(c, ev, venue);
      else {
        await this.venueLineOnly(ev, who);
        if (intent.kind === 'stop') await closeAtNumber(c, who);
      }
    } else if (venue && !twoNumbers) {
      await handleVenueMessage(c, ev, venue);
    } else {
      await handleUserMessage(c, ev, who);
      // A venue's number that sends STOP to the people number has said stop to us: its booking
      // requests stop too, its open requests close and Tilly is told.
      if (asksToStop(ev.content, venue !== undefined && ev.content.type === 'text')) {
        if (venue) await stopVenues(c, venue, ev.at);
        await closeAtNumber(c, who);
      }
    }
    return true;
  }

  private async venueLineOnly(ev: Extract<InboundEvent, { kind: 'message' }>, who: PhoneHash): Promise<void> {
    const c = this.ctx;
    const now = c.clock.now();
    const intent = classify(ev.content);
    const reply = (body: string, allowOptedOut = false) =>
      c.sender.send(who, { type: 'text', body }, { purpose: 'venue_line_only', replyTo: ev.messageId, idempotencyKey: `reply:${ev.messageId}:venue_line_only`, line: 'venue', allowOptedOut });
    // STOP and START work on either number (an opt-out is per number, for both lines).
    if (intent.kind === 'stop') {
      c.optOut.add(who, ev.at);
      c.consent.withdrawAll(who, 'whatsapp_reply', NOTICE_VERSIONS.stop, now);
      await reply(copy.stopped, true);
      return;
    }
    if (intent.kind === 'start') {
      if (!c.optOut.lift(who, ev.at)) return; // sent before the STOP, delivered after it: the STOP stands
      c.consent.record({ subject: who, kind: 'wa_plan_updates', granted: true, source: 'whatsapp_reply', noticeVersion: NOTICE_VERSIONS.join, at: now });
      await reply(copy.started);
      return;
    }
    if (c.optOut.has(who)) return;
    await reply(copy.venueLineOnly(`https://wa.me/${this.cfg.displayNumber}`));
  }

  /** "CLAIM <code>" from a venue's own WhatsApp (see clients/claims.ts). */
  private async onClaim(ev: Extract<InboundEvent, { kind: 'message' }>, who: PhoneHash, line: Line, code: string): Promise<void> {
    const c = this.ctx;
    const now = c.clock.now();
    const r = await c.claims.verifyByWhatsapp({ code, phoneHash: who, at: now });
    let body: string;
    if (r.ok) {
      const stopped = c.optOut.has(who);
      if (r.bookingOptIn) {
        // The venue wrote to us from its own number and agreed on the venue page: that is its own opt-in.
        // A code is not a START, though: a number that sent STOP gets nothing until it asks for it.
        const input: VenueOptInInput = { venueId: r.placeId, name: r.venueName, phone: normalisePhone(ev.from), method: 'venue_claim_flow', recordedBy: `claim:${r.claimId}`, evidenceRef: `venue_claims:${r.claimId}:terms:${r.termsVersion}` };
        if (stopped) await registerStoppedVenue(c, input);
        else registerVenueOptIn(c, input);
      }
      const optedIn = r.bookingOptIn && !stopped;
      const confirmed = r.purpose === 'optin' && optedIn ? copy.optInConfirmed(r.venueName) : r.purpose === 'optin' ? copy.optInCodeRight(r.venueName) : copy.claimVerified(r.venueName, optedIn);
      // Booking requests start with a START on the venue number, when there is one.
      const elsewhere = line === 'people' && this.cfg.venuePhoneNumberId ? this.cfg.venueDisplayNumber : undefined;
      body = r.bookingOptIn && stopped ? `${confirmed} ${copy.claimStillStopped(elsewhere ? `https://wa.me/${elsewhere}?text=START` : undefined)}` : confirmed;
      if (r.termsNotFinal) body = `${body} ${copy.venueTermsNotFinal}`;
    } else {
      body =
        r.reason === 'wrong_number' ? copy.claimWrongNumber(r.venueName ?? 'that venue') : r.reason === 'needs_review' ? copy.claimNeedsReview(r.venueName ?? 'that venue') : r.reason === 'terms_not_final' ? copy.venueTermsNotFinal : copy.claimUnknown;
    }
    c.logger.info('claim.whatsapp', { ok: r.ok, ...(r.ok ? {} : { reason: r.reason }) });
    await c.sender.send(who, { type: 'text', body }, { purpose: 'claim_reply', replyTo: ev.messageId, idempotencyKey: `reply:${ev.messageId}:claim`, line, allowOptedOut: r.ok, essential: true });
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

  /** The booking number on record is one that sent STOP: the venue moves to it, with booking requests off until its START. */
  registerStoppedVenue(input: VenueOptInInput) {
    return registerStoppedVenue(this.ctx, input);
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
  /** One person's Plan message for services/notify (same keys as the Plan-wide sends above). */
  notifyMember(memberRef: string, notice: notify.MemberNotice) {
    return notify.notifyMember(this.ctx, memberRef, notice);
  }
  /** The send key of that message, or null for somebody who is not on WhatsApp. */
  noticeKey(memberRef: string, notice: notify.MemberNotice): string | null {
    return notify.noticeKey(this.ctx, memberRef, notice);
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

  /**
   * The number is forgotten: its account was deleted in the app, or it was silent for 12 months. Their yes goes first,
   * so that a number that writes again later starts with none. `stays`: an account that stays has this number, so it
   * keeps its yes and its link. A venue that takes booking requests on this number keeps it for those.
   */
  async forgetPerson(memberRef: string, why: Forget = {}): Promise<boolean> {
    const h = this.ctx.contacts.resolve(memberRef);
    if (!h) return false;
    if (!why.stays) this.withdraw(h, why.reason ?? NOTICE_VERSIONS.accountDeleted);
    await forgetContact(this.ctx, h, { keepNumber: this.ctx.venues.byPhone(h)?.optedIn === true, keepLinks: why.stays === true, ...(why.at ? { at: why.at } : {}) });
    return true;
  }

  costReport(): DailyReport {
    return this.ctx.meter.report(this.ctx.clock.now());
  }

  /** Run every minute: booking timers; hourly is enough for retention, but it is cheap. */
  async tick(): Promise<void> {
    await bookingTick(this.ctx);
    await sweepRetention(this.ctx, this.idempotency);
    await this.ctx.sender.sweepKeys(this.ctx.clock.now());
  }

  // ---- State, for a host that keeps it in a database -----------------------

  /** Everything this gateway remembers, as plain rows (store/snapshot.ts). */
  exportState(): Snapshot {
    const c = this.ctx;
    const s = emptySnapshot();
    for (const { hash } of this.sealedVault.entries()) {
      const v = this.sealedVault.sealed(hash)!;
      s.contact.set(hash, { sealed: v.sealed, lastSeen: v.lastSeen.toISOString(), windows: c.windows.entriesFor(hash) });
    }
    c.optOut.exportRows(s);
    c.consent.exportRows(s);
    c.contacts.exportRows(s);
    c.threads.exportRows(s);
    c.venues.exportRows(s);
    c.bookings.exportRows(s);
    c.pendingPosters.exportRows(s);
    c.statuses.exportRows(s);
    c.meter.exportRows(s);
    for (const [k, n] of c.posterCounts) s.posterCount.set(k, { n });
    return cloneSnapshot(s);
  }

  /**
   * The delivery and cost rows of a message that just went out. The host saves them at once: the
   * message cannot be unsent, so its rows must stay when the rest of the unit of work is lost.
   */
  sentRows(messageId: string): Change[] {
    const s = emptySnapshot();
    const sent = this.ctx.statuses.get(messageId);
    if (sent) {
      const one = new StatusTracker();
      one.track(sent);
      one.exportRows(s);
    }
    this.ctx.meter.exportMessage(messageId, s);
    return diffSnapshots(emptySnapshot(), s);
  }

  /** Loads rows saved by `exportState`. Call it once, on a new gateway, before any event. */
  importState(s: Snapshot): void {
    const c = this.ctx;
    for (const [hash, raw] of s.contact) {
      const r = raw as { sealed: string; lastSeen: string; windows?: Partial<Record<Line, string>> };
      this.sealedVault.loadSealed(hash as PhoneHash, r.sealed, new Date(r.lastSeen));
      if (r.windows) c.windows.load(hash as PhoneHash, r.windows);
    }
    c.optOut.importRows(s);
    c.consent.importRows(s);
    c.contacts.importRows(s);
    c.threads.importRows(s);
    c.venues.importRows(s);
    c.bookings.importRows(s);
    c.pendingPosters.importRows(s);
    c.statuses.importRows(s);
    c.meter.importRows(s);
    for (const [k, raw] of s.posterCount) c.posterCounts.set(k, (raw as { n: number }).n);
  }

  /** The current state of an opted-in or opted-out venue, by place. */
  venueState(venueId: string) {
    return this.ctx.venues.get(venueId);
  }

  /**
   * Ops paused or un-paused a venue (venue_messaging_optins.paused), or the venue opted out on the
   * venue page. Opting out there works like the venue's own STOP: its open requests close.
   */
  async setVenueStatus(input: { venueId: string; paused?: boolean; optedOut?: boolean }): Promise<boolean> {
    const v = this.ctx.venues.get(input.venueId);
    if (!v) return false;
    if (input.paused !== undefined) this.ctx.venues.upsert({ ...v, ...(input.paused ? { paused: true } : { paused: false }) });
    if (input.optedOut) await venueOptOut(this.ctx, v);
    return true;
  }

  /** The person turned WhatsApp updates off in the app: withdraws the plan-update and marketing consent and unlinks the app account. */
  unregisterContact(memberRef: string, noticeVersion: string): boolean {
    const c = this.ctx;
    const h = c.contacts.resolve(memberRef);
    if (!h) return false;
    this.withdraw(h, noticeVersion);
    if (!memberRef.startsWith('wa:')) c.contacts.unlink(memberRef);
    return true;
  }

  private withdraw(h: PhoneHash, noticeVersion: string): void {
    const { consent, clock } = this.ctx;
    for (const kind of ['wa_plan_updates', 'wa_marketing'] as ConsentKind[]) {
      if (consent.has(h, kind)) consent.record({ subject: h, kind, granted: false, source: 'app_settings', noticeVersion, at: clock.now() });
    }
  }
}
