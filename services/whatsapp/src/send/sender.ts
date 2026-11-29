import type { CostMeter, BillingCategory } from '../cost/meter.js';
import type { ConsentLog } from '../privacy/consent.js';
import type { PhoneHash } from '../privacy/hash.js';
import type { OptOutList } from '../privacy/optout.js';
import type { ContactVault } from '../privacy/vault.js';
import { TEMPLATES, templateComponents } from '../templates/catalogue.js';
import type { Clock } from '../util/clock.js';
import type { Logger } from '../util/logger.js';
import { type OutboundMessage, validateMessage } from './messages.js';
import type { SendRateLimiter } from './rate-limit.js';
import type { StatusTracker } from './status.js';
import type { GraphTransport } from './transport.js';
import type { ServiceWindows } from './windows.js';

export interface SendOptions {
  /** Why we send it, for the audit log ("vote_saved", "booking_request"). */
  purpose: string;
  /** The message this replies to, shown as a quote in WhatsApp. */
  replyTo?: string;
  planId?: string;
  bookingId?: string;
  /** Only for the one confirmation after STOP. */
  allowOptedOut?: boolean;
  /** Free-form message counts as essential for the budget (booking talk with a venue). */
  essential?: boolean;
}

export type SendFailure =
  | 'opted_out'
  | 'no_contact'
  | 'window_closed'
  | 'no_consent'
  | 'budget'
  | 'invalid'
  | 'api_error';

export type SendResult =
  | { ok: true; messageId: string; costUsd: number; attempts: number }
  | { ok: false; reason: SendFailure; detail: string; attempts: number; errorCode?: number };

/** Graph API error codes worth another try (rate limits, temporary server trouble). */
const RETRYABLE_CODES = new Set([4, 80007, 130429, 131000, 131016, 131056, 133004]);
/** The person has stopped marketing messages from us (Meta tells us on send). */
const MARKETING_OPTED_OUT = 131050;

export interface SenderDeps {
  transport: GraphTransport;
  phoneNumberId: string;
  clock: Clock;
  meter: CostMeter;
  limiter: SendRateLimiter;
  statuses: StatusTracker;
  windows: ServiceWindows;
  vault: ContactVault;
  optOut: OptOutList;
  consent: ConsentLog;
  logger: Logger;
  maxAttempts?: number;
  baseBackoffMs?: number;
  random?: () => number;
}

/**
 * The only way a message leaves this service. Before every send it checks, in order:
 * opt-out, contact, message shape, 24-hour window (free-form) or consent (templates),
 * daily budget, rate limits. Then it sends with retry on temporary errors and tracks status.
 */
export class Sender {
  private readonly maxAttempts: number;
  private readonly baseBackoffMs: number;
  private readonly random: () => number;

  constructor(private readonly d: SenderDeps) {
    this.maxAttempts = d.maxAttempts ?? 4;
    this.baseBackoffMs = d.baseBackoffMs ?? 500;
    this.random = d.random ?? Math.random;
  }

  async send(to: PhoneHash, message: OutboundMessage, opts: SendOptions): Promise<SendResult> {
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

    const windowOpen = this.d.windows.isOpen(to, now);
    let category: BillingCategory;
    let essential = opts.essential ?? false;
    if (message.type === 'template') {
      const t = TEMPLATES[message.name];
      if (!t) return fail('invalid', `unknown template ${message.name}`);
      if (!this.d.consent.has(to, t.needs)) return fail('no_consent', `no ${t.needs} consent`);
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
      return fail('invalid', (e as Error).message);
    }

    await this.d.limiter.acquire(to);

    let attempts = 0;
    let lastCode: number | undefined;
    let lastDetail = '';
    while (attempts < this.maxAttempts) {
      attempts++;
      let status = 0;
      let json: unknown = null;
      try {
        const res = await this.d.transport.request({ method: 'POST', path: `${this.d.phoneNumberId}/messages`, body });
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
        if (!messageId) return fail('api_error', 'no message id in response', attempts);
        const sentAt = this.d.clock.now();
        this.d.meter.record(messageId, category, spend.estimateUsd, sentAt);
        this.d.statuses.track({
          messageId,
          to,
          purpose: opts.purpose,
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
        this.d.consent.record({ subject: to, kind: 'wa_marketing', granted: false, source: 'whatsapp_reply', noticeVersion: 'meta-131050', at: now });
        return fail('opted_out', 'recipient stopped marketing messages in WhatsApp', attempts, lastCode);
      }
      if (lastCode === 131047) return fail('window_closed', lastDetail, attempts, lastCode);
      const retryable = status === 429 || status >= 500 || (lastCode !== undefined && RETRYABLE_CODES.has(lastCode));
      if (!retryable) break;
      await this.backoff(attempts);
    }
    this.d.logger.warn('send.failed', { to, purpose: opts.purpose, code: lastCode, detail: lastDetail, attempts });
    return fail('api_error', lastDetail, attempts, lastCode);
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
