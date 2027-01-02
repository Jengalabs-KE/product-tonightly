import type { CostMeter, BillingCategory } from '../cost/meter.js';
import type { ConsentKind, ConsentLog } from '../privacy/consent.js';
import type { PhoneHash } from '../privacy/hash.js';
import type { OptOutList } from '../privacy/optout.js';
import type { ContactVault } from '../privacy/vault.js';
import { paramKinds, TEMPLATES, type TemplateName, templateComponents } from '../templates/catalogue.js';
import type { Clock } from '../util/clock.js';
import type { Logger } from '../util/logger.js';
import { type OutboundMessage, validateMessage } from './messages.js';
import type { SendRateLimiter } from './rate-limit.js';
import type { StatusTracker } from './status.js';
import type { GraphTransport } from './transport.js';
import type { Line, ServiceWindows } from './windows.js';

export interface SendOptions {
  /** Why we send it, for the audit log ("vote_saved", "booking_request"). */
  purpose: string;
  /** The message this replies to, shown as a quote in WhatsApp. */
  replyTo?: string;
  planId?: string;
  bookingId?: string;
  /** The venue whose request this is about: another venue may use the same number, and its move does not hold this one. */
  venueId?: string;
  /** Only for the one confirmation after STOP. */
  allowOptedOut?: boolean;
  /** Free-form message counts as essential for the budget (booking talk with a venue). */
  essential?: boolean;
  /**
   * One key per logical message (for example "its_on:<plan>:<slot>:<member>"). A send with a key
   * that already went out, or is going out now, is refused as a duplicate (plan 03, 8.4).
   */
  idempotencyKey?: string;
  /** Which of our numbers sends it. Venue booking talk goes on the venue line; everything else on the people line. */
  line?: Line;
}

export type SendFailure =
  /** Another venue on this number switched off and that is still to be carried out. It may go after that. */
  | 'later'
  | 'opted_out'
  | 'no_contact'
  | 'window_closed'
  | 'no_consent'
  | 'budget'
  | 'invalid'
  | 'duplicate'
  | 'not_approved'
  | 'api_error';

export type SendResult =
  | { ok: true; messageId: string; costUsd: number; attempts: number }
  | {
      ok: false;
      reason: SendFailure;
      detail: string;
      attempts: number;
      errorCode?: number;
      /** For `duplicate`: the message that already went out under this key, if it did. */
      messageId?: string;
    };

/** The id of a message that went out, now or under the same key earlier (a retried unit of work). */
export function sentMessageId(r: SendResult): string | undefined {
  return r.ok ? r.messageId : r.reason === 'duplicate' ? r.messageId : undefined;
}

/** Graph API error codes worth another try (rate limits, temporary server trouble). */
const RETRYABLE_CODES = new Set([4, 80007, 130429, 131000, 131016, 131056, 133004]);
/** A Graph API error code (or HTTP status) worth trying again later. */
export function isRetryableGraphCode(code: number | undefined): boolean {
  return code === undefined || code === 429 || (code >= 500 && code < 600) || RETRYABLE_CODES.has(code);
}
/** The person has stopped marketing messages from us (Meta tells us on send). */
const MARKETING_OPTED_OUT = 131050;

/**
 * Where idempotency keys live. In the API worker they are rows in the database, so a restart or a
 * second worker cannot send the same message twice. The in-memory store is for tests and the simulator.
 */
export interface SendKeyStore {
  /**
   * `claimed: true` the first time: the key is now claimed. Otherwise it was claimed before; if that
   * send went out, `messageId` says which message.
   */
  claim(key: string, now: Date): Promise<{ claimed: true } | { claimed: false; messageId?: string }>;
  /** The message went out. */
  sent(key: string, messageId: string, now: Date): Promise<void>;
  /** Not sent: a later retry may try again. */
  release(key: string): Promise<void>;
  /** Retention. */
  sweep(now: Date): Promise<number>;
}

/** How long a sent message's idempotency key is remembered. */
export const IDEMPOTENCY_TTL_MS = 7 * 24 * 60 * 60 * 1000;

export class MemorySendKeys implements SendKeyStore {
  /** In flight (0) or sent (time sent, ms). */
  private readonly keys = new Map<string, number>();
  private readonly ids = new Map<string, string>();
  // Each method finishes before its first await, so a send running at the same time sees the claim.
  async claim(key: string): Promise<{ claimed: true } | { claimed: false; messageId?: string }> {
    if (this.keys.has(key)) {
      const id = this.ids.get(key);
      return id ? { claimed: false, messageId: id } : { claimed: false };
    }
    this.keys.set(key, 0);
    return { claimed: true };
  }
  async sent(key: string, messageId: string, now: Date): Promise<void> {
    this.keys.set(key, now.getTime());
    this.ids.set(key, messageId);
  }
  async release(key: string): Promise<void> {
    this.keys.delete(key);
  }
  async sweep(now: Date): Promise<number> {
    let removed = 0;
    for (const [k, at] of this.keys) {
      if (at > 0 && now.getTime() - at >= IDEMPOTENCY_TTL_MS) {
        this.keys.delete(k);
        this.ids.delete(k);
        removed++;
      }
    }
    return removed;
  }
}

/** What a message to a person needs their yes for. Venue talk and poster questions have consents of their own. */
export type PersonKind = Extract<ConsentKind, 'wa_plan_updates' | 'wa_marketing'>;

export interface SenderDeps {
  transport: GraphTransport;
  /** The people number. */
  phoneNumberId: string;
  /** The venue number; when missing, venue messages go from the people number. */
  venuePhoneNumberId?: string;
  /** Durable idempotency keys (default: in memory). */
  keys?: SendKeyStore;
  /**
   * Only templates Meta approved may go out. Missing: every catalogue template is allowed (tests,
   * the simulator, the Meta test number). The API worker passes the approved list from message_templates.
   */
  templateApproved?: (name: TemplateName) => boolean;
  clock: Clock;
  meter: CostMeter;
  limiter: SendRateLimiter;
  statuses: StatusTracker;
  windows: ServiceWindows;
  vault: ContactVault;
  optOut: OptOutList;
  consent: ConsentLog;
  /**
   * Does the person behind this number say no in their own settings, now? Asked before every try, because a no given
   * in the app reaches `consent` later, by a job. `plain`: a message with no template, which may be the answer to
   * something they just wrote. When it can not be asked, it throws and nothing is sent. Missing: `consent` decides alone.
   */
  personSaysNo?: (to: PhoneHash, kind: PersonKind, plain: boolean) => Promise<boolean>;
  /**
   * Is there a no that was given but not carried out yet: a STOP that came in and is still to be handled, an account
   * that is gone, a venue that switched off on its page? Asked before every try of every message, on both lines, but
   * for the one answer to STOP. `plain`: as above. When it can not be asked, it throws and nothing is sent.
   * 'later': the no is another venue's on this number, so the message is only held until it is carried out.
   * `venueId`: the venue whose request the message is about, if it is about one.
   */
  noWaits?: (to: PhoneHash, line: Line, plain: boolean, venueId?: string) => Promise<boolean | 'later'>;
  logger: Logger;
  maxAttempts?: number;
  baseBackoffMs?: number;
  random?: () => number;
  /** Hosts that link variables in templates may point to. Empty or missing: any https host. */
  allowedLinkHosts?: string[];
}

/**
 * The only way a message leaves this service. Before every send it checks, in order:
 * opt-out, contact, message shape, 24-hour window (free-form) or consent (templates),
 * daily budget, rate limits, a no that still waits (`noWaits`) and the person's own setting (`personSaysNo`). Then it sends with retry on temporary errors and tracks status.
 */
export class Sender {
  private readonly maxAttempts: number;
  private readonly baseBackoffMs: number;
  private readonly random: () => number;
  private readonly keys: SendKeyStore;

  constructor(private readonly d: SenderDeps) {
    this.maxAttempts = d.maxAttempts ?? 4;
    this.baseBackoffMs = d.baseBackoffMs ?? 500;
    this.random = d.random ?? Math.random;
    this.keys = d.keys ?? new MemorySendKeys();
  }

  async send(to: PhoneHash, message: OutboundMessage, opts: SendOptions): Promise<SendResult> {
    const key = opts.idempotencyKey;
    if (key !== undefined) {
      const c = await this.keys.claim(key, this.d.clock.now());
      if (!c.claimed) {
        this.d.logger.info('send.blocked', { to, purpose: opts.purpose, reason: 'duplicate' });
        return { ok: false, reason: 'duplicate', detail: 'this message was already sent', attempts: 0, ...(c.messageId ? { messageId: c.messageId } : {}) };
      }
    }
    let r: SendResult | undefined;
    try {
      r = await this.sendOnce(to, message, opts);
      return r;
    } finally {
      if (key !== undefined) {
        if (r?.ok) await this.keys.sent(key, r.messageId, this.d.clock.now());
        // Not sent: a later retry may try again. A crash before this line leaves the key claimed,
        // so the message is never sent twice (at most once; plan 03, 8.4).
        else await this.keys.release(key);
      }
    }
  }

  /** Retention for idempotency keys. */
  sweepKeys(now: Date): Promise<number> {
    return this.keys.sweep(now);
  }

  /** The Graph API phone number id for a line. */
  numberFor(line: Line = 'people'): string {
    return line === 'venue' && this.d.venuePhoneNumberId ? this.d.venuePhoneNumberId : this.d.phoneNumberId;
  }

  private async sendOnce(to: PhoneHash, message: OutboundMessage, opts: SendOptions): Promise<SendResult> {
    const now = this.d.clock.now();
    const fail = (reason: SendFailure, detail: string, attempts = 0, errorCode?: number): SendResult => {
      this.d.logger.info('send.blocked', { to, purpose: opts.purpose, reason, detail });
      return { ok: false, reason, detail, attempts, ...(errorCode !== undefined ? { errorCode } : {}) };
    };

    if (this.d.optOut.has(to) && !opts.allowOptedOut) return fail('opted_out', 'recipient sent STOP');
    const phone = this.d.vault.get(to);
    if (!phone) return fail('no_contact', 'no number on file');

    try {
      validateMessage(message);
    } catch (e) {
      return fail('invalid', (e as Error).message);
    }

    const line: Line = opts.line ?? 'people';
    const windowOpen = this.d.windows.isOpen(to, now, line);
    let category: BillingCategory;
    let essential = opts.essential ?? false;
    if (message.type === 'template') {
      const t = TEMPLATES[message.name];
      if (!t) return fail('invalid', `unknown template ${message.name}`);
      if (this.d.templateApproved && !this.d.templateApproved(message.name)) return fail('not_approved', `template ${message.name} is not approved by Meta yet`);
      if (!this.d.consent.has(to, t.needs)) return fail('no_consent', `no ${t.needs} consent`);
      const badLink = this.disallowedLink(message.name, message.vars);
      if (badLink) return fail('invalid', badLink);
      category = t.category;
      essential = essential || t.essential;
    } else {
      if (!windowOpen) return fail('window_closed', 'free-form messages need an open 24-hour window; use a template');
      category = 'service';
    }

    const spend = this.d.meter.check(category, { essential: essential || Boolean(opts.allowOptedOut), windowOpen }, now);
    if (!spend.allowed) return fail('budget', spend.reason ?? 'over budget');

    let body: Record<string, unknown>;
    try {
      body = this.toApiPayload(phone, message, opts.replyTo);
    } catch (e) {
      this.d.meter.release(spend.reservation);
      return fail('invalid', (e as Error).message);
    }

    await this.d.limiter.acquire(to);

    let attempts = 0;
    let lastCode: number | undefined;
    let lastDetail = '';
    while (attempts < this.maxAttempts) {
      // A STOP or a consent withdrawal can land while we wait for the limiter or a retry: check again.
      let refused: SendFailure | null;
      try {
        refused = await this.refusedNow(to, message, opts);
      } catch (e) {
        this.d.meter.release(spend.reservation);
        throw e;
      }
      if (refused) {
        this.d.meter.release(spend.reservation);
        return fail(refused, 'the recipient says no, or opted out while the message was waiting', attempts);
      }
      attempts++;
      let status = 0;
      let json: unknown = null;
      try {
        const res = await this.d.transport.request({ method: 'POST', path: `${this.numberFor(line)}/messages`, body });
        status = res.status;
        json = res.json;
      } catch (e) {
        // Network error or timeout. Meta may or may not have the message; Cloud API has no
        // idempotency key, so a retry can rarely duplicate. We accept that for a timeout.
        lastDetail = (e as Error).message;
        await this.backoff(attempts);
        continue;
      }
      if (status >= 200 && status < 300) {
        const messageId = (json as { messages?: Array<{ id?: string }> })?.messages?.[0]?.id;
        if (!messageId) {
          this.d.meter.release(spend.reservation);
          return fail('api_error', 'no message id in response', attempts);
        }
        const sentAt = this.d.clock.now();
        this.d.meter.record(messageId, category, spend.estimateUsd, sentAt, spend.reservation);
        this.d.statuses.track({
          messageId,
          to,
          purpose: opts.purpose,
          line,
          createdAt: sentAt,
          ...(message.type === 'template' ? { template: message.name } : {}),
          ...(opts.planId ? { planId: opts.planId } : {}),
          ...(opts.bookingId ? { bookingId: opts.bookingId } : {}),
        });
        this.d.logger.info('send.ok', { to, purpose: opts.purpose, messageId, category, attempts });
        return { ok: true, messageId, costUsd: spend.estimateUsd, attempts };
      }
      const err = (json as { error?: { code?: number; message?: string } })?.error;
      lastCode = err?.code;
      lastDetail = err?.message ?? `HTTP ${status}`;
      if (lastCode === MARKETING_OPTED_OUT) {
        this.d.meter.release(spend.reservation);
        this.d.consent.record({ subject: to, kind: 'wa_marketing', granted: false, source: 'whatsapp_reply', noticeVersion: 'meta-131050', at: now });
        return fail('opted_out', 'recipient stopped marketing messages in WhatsApp', attempts, lastCode);
      }
      if (lastCode === 131047) {
        this.d.meter.release(spend.reservation);
        return fail('window_closed', lastDetail, attempts, lastCode);
      }
      const retryable = status === 429 || status >= 500 || (lastCode !== undefined && RETRYABLE_CODES.has(lastCode));
      if (!retryable) break;
      await this.backoff(attempts);
    }
    this.d.meter.release(spend.reservation);
    this.d.logger.warn('send.failed', { to, purpose: opts.purpose, code: lastCode, detail: lastDetail, attempts });
    return fail('api_error', lastDetail, attempts, lastCode);
  }

  private async refusedNow(to: PhoneHash, message: OutboundMessage, opts: SendOptions): Promise<SendFailure | null> {
    const plain = message.type !== 'template';
    const waits = !opts.allowOptedOut && this.d.noWaits ? await this.d.noWaits(to, opts.line ?? 'people', plain, opts.venueId) : false;
    if (waits) return waits === 'later' ? 'later' : 'opted_out';
    const kind = this.personKind(message, opts);
    if (kind && this.d.personSaysNo && (await this.d.personSaysNo(to, kind, plain))) return 'no_consent';
    // After the wait for that answer, so nothing that came in meanwhile is missed.
    if (this.d.optOut.has(to) && !opts.allowOptedOut) return 'opted_out';
    if (message.type === 'template' && !this.d.consent.has(to, TEMPLATES[message.name].needs)) return 'no_consent';
    return null;
  }

  /** The yes this message needs from the person. None for venue talk, and for the answers STOP and a claim code always get. */
  private personKind(message: OutboundMessage, opts: SendOptions): PersonKind | null {
    if (opts.line === 'venue' || opts.allowOptedOut) return null;
    if (message.type !== 'template') return 'wa_plan_updates';
    const { needs } = TEMPLATES[message.name];
    return needs === 'wa_plan_updates' || needs === 'wa_marketing' ? needs : null;
  }

  /** Link variables may point only to our own sites (and maps for directions). */
  private disallowedLink(name: TemplateName, vars: string[]): string | null {
    const hosts = this.d.allowedLinkHosts;
    if (!hosts?.length) return null;
    const kinds = paramKinds(name);
    for (let i = 0; i < vars.length; i++) {
      if (kinds[i] !== 'link') continue;
      let host: string;
      try {
        host = new URL(vars[i]!).hostname.toLowerCase();
      } catch {
        return `value ${i + 1} is not a link`;
      }
      if (!hosts.includes(host)) return `value ${i + 1} links to ${host}, which is not one of our sites`;
    }
    return null;
  }

  private async backoff(attempt: number): Promise<void> {
    if (attempt >= this.maxAttempts) return;
    const wait = this.baseBackoffMs * 2 ** (attempt - 1) * (1 + this.random() * 0.25);
    await this.d.clock.sleep(Math.round(wait));
  }

  toApiPayload(to: string, m: OutboundMessage, replyTo?: string): Record<string, unknown> {
    const base: Record<string, unknown> = { messaging_product: 'whatsapp', recipient_type: 'individual', to };
    if (replyTo) base.context = { message_id: replyTo };
    switch (m.type) {
      case 'text':
        return { ...base, type: 'text', text: { body: m.body, preview_url: m.previewUrl ?? false } };
      case 'buttons':
        return {
          ...base,
          type: 'interactive',
          interactive: {
            type: 'button',
            ...(m.header ? { header: { type: 'text', text: m.header } } : {}),
            body: { text: m.body },
            ...(m.footer ? { footer: { text: m.footer } } : {}),
            action: { buttons: m.buttons.map((b) => ({ type: 'reply', reply: { id: b.id, title: b.title } })) },
          },
        };
      case 'list':
        return {
          ...base,
          type: 'interactive',
          interactive: {
            type: 'list',
            ...(m.header ? { header: { type: 'text', text: m.header } } : {}),
            body: { text: m.body },
            ...(m.footer ? { footer: { text: m.footer } } : {}),
            action: { button: m.buttonLabel, sections: m.sections },
          },
        };
      case 'template':
        return {
          ...base,
          type: 'template',
          template: {
            name: m.name,
            language: { code: TEMPLATES[m.name].language },
            components: templateComponents(m.name, m.vars, m.buttonPayloads ?? [], m.urlSuffixes ?? []),
          },
        };
    }
  }
}
