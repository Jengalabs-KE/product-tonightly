import { isKnownType, typeDef, type NotifyClass } from "./catalogue";
import { configFrom, DEFAULT_CONFIG, type NotifyConfig } from "./config";
import type { NotifyDb, Tx } from "./db";
import { LEASE_MS, loadFacts, type Device, type Row } from "./facts";
import { decide, type Decision } from "./policy";
import { render, type Content } from "./templates";
import { RetryableError, type PushProvider, type PushTicket, type SmsChannel, type WhatsAppChannel, type WhatsAppMessage } from "./channels/types";
import { HANDOFF_TIMEOUT_ERROR, WHATSAPP_HANDOFF_MS, type WhatsAppOutbox } from "./whatsapp-outbox";

export interface Logger {
  info(msg: string, fields?: Record<string, unknown>): void;
  warn(msg: string, fields?: Record<string, unknown>): void;
  error(msg: string, fields?: Record<string, unknown>): void;
}
const quiet: Logger = { info() {}, warn() {}, error() {} };

export interface SendInput {
  userId: string;
  type: string;
  /** IDs and small values only (planId, placeId, eventId, crewId, when, expiresAt...). */
  payload?: Record<string, unknown>;
  /** One message per key per person; a repeat is dropped. */
  dedupeKey?: string;
}

export type Outcome =
  | { id: string; result: "sent"; channel: "push" | "whatsapp" | "sms"; class: NotifyClass }
  | { id: string; result: "deferred"; until: Date; why: string }
  | { id: string; result: "suppressed"; reason: string; why: string }
  | { id: string; result: "retry"; until: Date; why: string }
  | { id: string; result: "failed"; why: string }
  | { id: string; result: "queued" }
  | { id: string | null; result: "duplicate" | "skipped" };

const MAX_PAYLOAD = 2048;

/**
 * Queues a notification inside the caller's transaction, so it exists only if the change behind it
 * commits. Delivery follows within seconds: the insert wakes the worker's `notify.drain` job.
 * Returns the new ID, or null when the dedupe key was already used.
 */
export async function queueNotification(tx: Tx, input: SendInput, now?: Date): Promise<string | null> {
  if (!isKnownType(input.type)) throw new RangeError(`unknown notification type ${input.type}`);
  // Sign-in codes are sent by apps/api's own SMS hook, with the code; never through here.
  if (typeDef(input.type)?.sms) throw new RangeError("sign-in codes are sent by apps/api, not services/notify");
  const payload = input.payload ?? {};
  if (typeof payload !== "object" || Array.isArray(payload)) throw new TypeError("payload must be an object");
  if (JSON.stringify(payload).length > MAX_PAYLOAD) throw new RangeError("payload too large: send IDs, not content");
  if (input.dedupeKey !== undefined && (input.dedupeKey.length === 0 || input.dedupeKey.length > 200)) throw new RangeError("bad dedupe key");
  const at = now ?? new Date();
  const key = input.dedupeKey ?? null;
  // In a dry run (tonightly.notify_dry_run) the key gets a prefix of its own, so a simulated row
  // never makes a real insert with the same key wait; a key a real row already holds is skipped.
  const rows = await tx<{ id: string }[]>`
    with dry as (select coalesce(current_setting('tonightly.notify_dry_run', true), '') = 'on' as on)
    insert into public.notifications (user_id, type, payload, dedupe_key, created_at, updated_at)
    select ${input.userId}, ${input.type}, ${tx.json(payload as never)},
           case when dry.on and ${key}::text is not null then 'dry:' || ${key}::text else ${key}::text end, ${at}, ${at}
      from dry
     where not (dry.on and ${key}::text is not null and exists (
             select 1 from public.notifications r where r.user_id = ${input.userId} and r.dedupe_key = ${key}::text))
    on conflict (user_id, dedupe_key) where dedupe_key is not null do nothing
    returning id`;
  return rows[0]?.id ?? null;
}

export interface NotifierOptions {
  db: NotifyDb;
  push: PushProvider;
  whatsapp?: WhatsAppChannel | null;
  /**
   * WhatsApp through the WhatsApp worker (apps/api's `whatsappNotifyOutbox`): the row is handed over
   * in one transaction and the worker records the outcome. Takes the place of `whatsapp` when set.
   */
  whatsappOutbox?: WhatsAppOutbox | null;
  sms?: SmsChannel | null;
  clock?: () => Date;
  /** Fixed config (tests, dry run). Without it the service reads app_config every minute. */
  config?: NotifyConfig;
  log?: Logger;
  /**
   * The dry run: decide only rows made in this same transaction, and take a person-lock of its own,
   * so a simulation never holds up or claims a real message.
   */
  simulation?: boolean;
  /** Asked just before each message is decided. False: it is dropped as no longer fitting (apps/api's venue guard). */
  mayGo?: (tx: Tx, row: Pick<Row, "type" | "payload">) => Promise<boolean>;
}

type Claimed = { row: Row; decision: Extract<Decision, { action: "send" }>; content: Content; devices: Device[]; claimedAt: Date };

/**
 * The one sender. Everything that wants to reach a person calls `send()` or `queueNotification()`;
 * the worker runs `drain()` and `receipts()`.
 */
export class Notifier {
  private readonly clock: () => Date;
  private readonly log: Logger;
  private cfg: { value: NotifyConfig; at: number } | null = null;

  private get sim(): boolean {
    return this.opts.simulation === true;
  }

  constructor(private readonly opts: NotifierOptions) {
    this.clock = opts.clock ?? (() => new Date());
    this.log = opts.log ?? quiet;
  }

  async config(): Promise<NotifyConfig> {
    if (this.opts.config) return this.opts.config;
    const t = Date.now();
    if (this.cfg && t - this.cfg.at < 60_000) return this.cfg.value;
    const rows = await this.opts.db.service(null, (tx) => tx<{ key: string; value: Record<string, unknown> }[]>`
      select key, value from public.app_config where scope = 'global' and key in ('notify.limits', 'notify.schedule', 'notify.thursday_whatsapp')`);
    const value = configFrom(
      rows.find((r) => r.key === "notify.limits")?.value,
      rows.find((r) => r.key === "notify.schedule")?.value,
      rows.find((r) => r.key === "notify.thursday_whatsapp")?.value,
    );
    this.cfg = { value, at: t };
    return value;
  }

  /** Queue and deliver at once. */
  async send(input: SendInput): Promise<Outcome> {
    const now = this.clock();
    const id = await this.opts.db.service(null, (tx) => queueNotification(tx, input, now));
    if (!id) return { id: null, result: "duplicate" };
    let out: Outcome;
    try {
      out = await this.deliver(id);
    } catch {
      return { id, result: "queued" }; // committed; the drain will deliver it
    }
    // The worker's drain may have taken it first; it is on its way either way.
    return out.result === "skipped" ? { id, result: "queued" } : out;
  }

  /** Everything due: queued rows past their "not before" time, and sends whose worker died. */
  async drain(limit = 100, only: { userId?: string } = {}): Promise<{ processed: number; outcomes: Outcome[] }> {
    const now = this.clock();
    const ids = await this.opts.db.service(null, (tx) => tx<{ id: string }[]>`
      select id from public.notifications
       where ((state = 'queued' and (deliver_after is null or deliver_after <= ${now}))
              or (state = 'sending' and claimed_at <= ${new Date(now.getTime() - LEASE_MS)}))
         and (${only.userId ?? null}::uuid is null or user_id = ${only.userId ?? null}::uuid)
         and (${this.sim}::boolean is false or xmin::text::bigint = (pg_current_xact_id()::text::bigint % 4294967296))
       order by deliver_after nulls first, created_at limit ${limit}`);
    const outcomes: Outcome[] = [];
    // Handed to the WhatsApp worker and never answered: give up (the worker still records a late send).
    if (!this.sim) {
      const lost = await this.opts.db.service(null, (tx) => tx<{ id: string }[]>`
        update public.notifications set state = 'failed', last_error = ${HANDOFF_TIMEOUT_ERROR}, updated_at = ${now}
         where state = 'whatsapp_queued' and claimed_at <= ${new Date(now.getTime() - WHATSAPP_HANDOFF_MS)}
           and (${only.userId ?? null}::uuid is null or user_id = ${only.userId ?? null}::uuid)
        returning id`);
      for (const { id } of lost) outcomes.push({ id, result: "failed", why: HANDOFF_TIMEOUT_ERROR });
    }
    for (const { id } of ids) {
      try {
        outcomes.push(await this.deliver(id));
      } catch (e) {
        this.log.error("notify: deliver failed", { notificationId: id, error: e instanceof Error ? e.message.slice(0, 200) : "unknown" });
        outcomes.push({ id, result: "failed", why: "error" });
      }
    }
    return { processed: ids.length, outcomes };
  }

  /** Decide, then send outside the transaction, then record. */
  async deliver(id: string): Promise<Outcome> {
    const now = this.clock();
    const cfg = await this.config();
    let step: Outcome | Claimed;
    try {
      step = await this.decideStep(id, now, cfg);
    } catch (e) {
      // The deciding step itself failed (a lock timeout, a missing template): count the try, so
      // one bad row cannot be retried for ever at the head of every drain.
      const msg = (e instanceof Error ? e.message : "decide error").slice(0, 300);
      await this.opts.db.service(null, (tx) => tx`
        update public.notifications
           set attempts = least(attempts + 1, 20), last_error = ${msg}, claimed_at = null, updated_at = ${now},
               state = case when attempts + 1 >= ${cfg.maxAttempts} then 'failed' else 'queued' end,
               deliver_after = ${new Date(now.getTime() + 60_000)}
         where id = ${id}
           and (state = 'queued' or (state = 'sending' and claimed_at <= ${new Date(now.getTime() - LEASE_MS)}))`);
      throw e;
    }
    if ("result" in step) return step;
    try {
      return await this.transmit(step, cfg);
    } catch (e) {
      // A channel that throws, or a failed write after a send: try again later, up to the last try.
      return this.retryOrFail(step, cfg, e instanceof Error ? e.message : "send error", true);
    }
  }

  private decideStep(id: string, now: Date, cfg: NotifyConfig): Promise<Outcome | Claimed> {
    return this.opts.db.service(null, async (tx): Promise<Outcome | Claimed> => {
      // A person-lock held elsewhere (a long transaction) must not stall the whole drain.
      if (!this.sim) await tx`set local lock_timeout = '5s'`;
      const [row] = await tx<Row[]>`
        select id, user_id, type, payload, state, channel, class, attempts, created_at, deliver_after, claimed_at, dedupe_key
          from public.notifications
         where id = ${id}
           and ((state = 'queued' and (deliver_after is null or deliver_after <= ${now}))
                or (state = 'sending' and claimed_at <= ${new Date(now.getTime() - LEASE_MS)}))
           and (${this.sim}::boolean is false or xmin::text::bigint = (pg_current_xact_id()::text::bigint % 4294967296))
         for update skip locked`;
      if (!row) return { id, result: "skipped" };
      // One decision at a time per person, so two workers can never both use the last slot.
      await tx`select pg_advisory_xact_lock(hashtextextended(${(this.sim ? "notify-dry:" : "notify:") + row.userId}, 0))`;
      // A send whose worker kept dying: stop after the last try.
      if (row.state === "sending" && row.attempts >= cfg.maxAttempts) {
        await tx`update public.notifications set state = 'failed', claimed_at = null, last_error = 'gave up after the last try', updated_at = ${now} where id = ${id}`;
        return { id, result: "failed", why: "gave up after the last try" };
      }
      const def = typeDef(row.type);
      if (!def) {
        await tx`update public.notifications set state = 'failed', last_error = 'unknown type', claimed_at = null, updated_at = ${now} where id = ${id}`;
        return { id, result: "failed", why: "unknown type" };
      }
      const loaded = await loadFacts(tx, row, def, now);
      if (this.opts.mayGo && !(await this.opts.mayGo(tx, row))) loaded.facts.targetGone = true;
      const d = decide(loaded.facts, cfg);
      if (d.action === "suppress") {
        // Held back, but still worth a line in Activity (in the app, not on the lock screen),
        // unless it no longer applies or the person turned it off.
        // Offers without the marketing consent are not kept either. A party that is off is kept also then (keepsLine).
        const line = d.reason === "type_off" && (def.keepsLine === "always" || (def.keepsLine === "was_let_in" && row.payload.wasLetIn === true));
        const keep = (line || !["stale", "account_inactive", "type_off"].includes(d.reason)) && !(def.marketing && d.reason === "no_consent");
        const content = keep ? render(loaded.ctx) : null;
        await tx`update public.notifications set state = 'suppressed', suppression_reason = ${d.reason}, class = ${d.class},
                   channel = ${keep ? "in_app" : null}, content = ${content ? tx.json(content as never) : null}, claimed_at = null,
                   last_error = ${d.why.slice(0, 300)}, updated_at = ${now} where id = ${id}`;
        return { id, result: "suppressed", reason: d.reason, why: d.why };
      }
      if (d.action === "defer") {
        await tx`update public.notifications set state = 'queued', deliver_after = ${d.until}, class = ${d.class}, claimed_at = null,
                   content = ${tx.json(render(loaded.ctx) as never)}, last_error = ${d.why}, updated_at = ${now} where id = ${id}`;
        return { id, result: "deferred", until: d.until, why: d.why };
      }
      const content = render(loaded.ctx);
      await tx`update public.notifications set state = 'sending', claimed_at = ${now}, attempts = attempts + 1, channel = ${d.channel},
                 class = ${d.class}, content = ${tx.json(content as never)}, updated_at = ${now} where id = ${id}`;
      return { row: { ...row, attempts: row.attempts + 1 }, decision: d, content, devices: loaded.devices, claimedAt: now };
    });
  }

  private async transmit(c: Claimed, cfg: NotifyConfig): Promise<Outcome> {
    const { row, decision: d, content } = c;
    if (d.channel === "sms") {
      // Only sign-in codes may use SMS, and apps/api sends those itself (queueNotification refuses them).
      return this.retryOrFail(c, cfg, "sign-in codes are sent by apps/api", false);
    }
    if (d.channel === "whatsapp") return this.viaWhatsApp(c, cfg);

    const ttl = Math.max(60, Math.round((d.class === "tonight" ? 3 : 12) * 3600));
    const messages = c.devices.map((dev) => ({
      to: dev.pushToken,
      title: content.title,
      body: content.body,
      data: { notificationId: row.id, url: content.url, type: row.type },
      channelId: d.class === "alert" ? ("ideas" as const) : ("plans" as const),
      priority: d.class === "alert" ? ("normal" as const) : ("high" as const),
      ttl,
    }));
    let tickets: PushTicket[];
    try {
      tickets = await this.opts.push.send(messages);
    } catch (e) {
      const retryable = e instanceof RetryableError;
      return this.retryOrFail(c, cfg, e instanceof Error ? e.message : "push error", retryable, e instanceof RetryableError ? e.retryAfterSeconds : null);
    }
    const deliveries = c.devices.map((dev, i) => {
      const t = tickets[i];
      return t?.status === "ok"
        ? { device_id: dev.id, ticket_id: t.id, status: "ok" }
        : { device_id: dev.id, status: "error", error: t?.status === "error" ? t.error : "Unknown" };
    });
    const dead = c.devices.filter((_, i) => {
      const t = tickets[i];
      // Only the push service saying the app is gone removes a device; a token we cannot read is left for its owner (B09) to replace.
      return t?.status === "error" && t.error === "DeviceNotRegistered";
    });
    const removeDead = async () => {
      if (!dead.length) return;
      try {
        await this.removeDevices(row.userId, dead.map((x) => x.id));
      } catch (e) {
        this.log.warn("notify: could not remove devices", { error: e instanceof Error ? e.message.slice(0, 200) : "unknown" });
      }
    };
    if (tickets.some((t) => t.status === "ok")) {
      // Record the send first: a crash after Expo took it but before this line sends it again
      // after the lease (Expo has no idempotency key; the service is at-least-once).
      const out = await this.markSent(c, "push", deliveries, 0);
      await removeDead();
      return out;
    }
    await removeDead();

    // No device took it. WhatsApp if the person can get it there today, else try again later.
    if (d.fallback === "whatsapp" && (this.opts.whatsappOutbox || this.opts.whatsapp)) return this.viaWhatsApp(c, cfg, deliveries);
    const rateLimited = tickets.some((t) => t.status === "error" && t.error === "MessageRateExceeded");
    return this.retryOrFail(c, cfg, "no device took the push", rateLimited, null, deliveries);
  }

  private async viaWhatsApp(c: Claimed, cfg: NotifyConfig, deliveries: unknown[] = []): Promise<Outcome> {
    const planId = typeof c.row.payload.planId === "string" ? c.row.payload.planId : null;
    const m: WhatsAppMessage = {
      userId: c.row.userId,
      type: c.row.type,
      planId,
      class: c.decision.class,
      title: c.content.title,
      body: c.content.body,
      url: c.content.url,
      idempotencyKey: `notify:${c.row.id}`,
    };
    const outbox = this.opts.whatsappOutbox;
    if (outbox) {
      // Hand over: the row and the worker's job commit together, or neither does.
      const handed = await this.opts.db.service(null, async (tx) => {
        const n = await tx`
          update public.notifications set state = 'whatsapp_queued', channel = 'whatsapp', claimed_at = ${this.clock()},
                 deliveries = ${tx.json(deliveries as never)}, last_error = null, updated_at = ${this.clock()}
           where id = ${c.row.id} and state = 'sending' and claimed_at = ${c.claimedAt}`;
        if (n.count === 0) return false;
        await outbox.enqueue(tx, { ...m, notificationId: c.row.id });
        return true;
      });
      if (!handed) this.log.warn("notify: hand-over to WhatsApp skipped (lease taken)", { notificationId: c.row.id });
      return { id: c.row.id, result: "queued" };
    }
    if (!this.opts.whatsapp) return this.retryOrFail(c, cfg, "WhatsApp is not connected", false, null, deliveries);
    const r = await this.opts.whatsapp.send(m);
    if (r.ok) return this.markSent(c, "whatsapp", [...deliveries, { channel: "whatsapp", message_id: r.messageId, status: "ok" }], r.costMinor);
    return this.retryOrFail(c, cfg, `WhatsApp: ${r.reason}`, r.retryable, null, deliveries);
  }

  private async markSent(c: Claimed, channel: "push" | "whatsapp" | "sms", deliveries: unknown[], costMinor: number): Promise<Outcome> {
    const now = this.clock();
    const n = await this.opts.db.service(null, (tx) => tx`
      update public.notifications set state = 'sent', channel = ${channel}, sent_at = ${now}, claimed_at = null,
             deliveries = ${tx.json(deliveries as never)}, cost_minor = cost_minor + ${costMinor}, last_error = null, updated_at = ${now}
       where id = ${c.row.id} and state = 'sending' and claimed_at = ${c.claimedAt}`);
    if (n.count === 0) this.log.warn("notify: send recorded late (lease taken)", { notificationId: c.row.id });
    return { id: c.row.id, result: "sent", channel, class: c.decision.class };
  }

  private async retryOrFail(c: Claimed, cfg: NotifyConfig, why: string, retryable: boolean, afterSeconds: number | null = null, deliveries: unknown[] = []): Promise<Outcome> {
    const now = this.clock();
    const msg = why.slice(0, 300);
    if (retryable && c.row.attempts < cfg.maxAttempts) {
      const wait = Math.max(afterSeconds ?? 0, Math.min(1800, 60 * 4 ** (c.row.attempts - 1)));
      const until = new Date(now.getTime() + wait * 1000);
      await this.opts.db.service(null, (tx) => tx`
        update public.notifications set state = 'queued', deliver_after = ${until}, claimed_at = null, last_error = ${msg},
               deliveries = ${tx.json(deliveries as never)}, updated_at = ${now}
         where id = ${c.row.id} and state = 'sending' and claimed_at = ${c.claimedAt}`);
      this.log.warn("notify: will retry", { notificationId: c.row.id, attempt: c.row.attempts, why: msg });
      return { id: c.row.id, result: "retry", until, why: msg };
    }
    await this.opts.db.service(null, (tx) => tx`
      update public.notifications set state = 'failed', claimed_at = null, last_error = ${msg},
             deliveries = ${tx.json(deliveries as never)}, updated_at = ${now}
       where id = ${c.row.id} and state = 'sending' and claimed_at = ${c.claimedAt}`);
    this.log.warn("notify: failed", { notificationId: c.row.id, why: msg });
    return { id: c.row.id, result: "failed", why: msg };
  }

  private async removeDevices(userId: string, ids: string[]): Promise<void> {
    await this.opts.db.service(null, (tx) => tx`delete from public.devices where user_id = ${userId} and id = any(${ids}::uuid[])`);
    this.log.info("notify: removed devices the push service no longer knows", { count: ids.length });
  }

  /**
   * Receipts for pushes sent 15 minutes to 24 hours ago (Expo keeps them about a day). A receipt
   * of ok marks the message delivered; DeviceNotRegistered removes the device.
   */
  async receipts(limit = 500): Promise<{ checked: number; delivered: number; failed: number; devicesRemoved: number }> {
    const now = this.clock();
    const rows = await this.opts.db.service(null, (tx) => tx<{ id: string; userId: string; deliveries: { device_id: string; ticket_id?: string; status: string; receipt?: string }[] }[]>`
      select id, user_id, deliveries from public.notifications
       where state = 'sent' and channel = 'push'
         and sent_at <= ${new Date(now.getTime() - 15 * 60_000)} and sent_at >= ${new Date(now.getTime() - 24 * 3_600_000)}
       order by sent_at desc limit ${limit}`);
    const ids = rows.flatMap((r) => r.deliveries.filter((d) => d.ticket_id && !d.receipt).map((d) => d.ticket_id!));
    if (ids.length === 0) return { checked: 0, delivered: 0, failed: 0, devicesRemoved: 0 };
    let answers: Awaited<ReturnType<PushProvider["receipts"]>>;
    try {
      answers = await this.opts.push.receipts(ids);
    } catch (e) {
      this.log.warn("notify: receipts unavailable", { error: e instanceof Error ? e.message.slice(0, 200) : "unknown" });
      return { checked: 0, delivered: 0, failed: 0, devicesRemoved: 0 };
    }
    let delivered = 0;
    let failed = 0;
    let removed = 0;
    for (const r of rows) {
      const dead: string[] = [];
      const next = r.deliveries.map((d) => {
        const a = d.ticket_id ? answers[d.ticket_id] : undefined;
        if (!a || d.receipt) return d;
        if (a.status === "error" && a.error === "DeviceNotRegistered") dead.push(d.device_id);
        return { ...d, receipt: a.status === "ok" ? "ok" : a.error, checked_at: now.toISOString() };
      });
      const withTicket = next.filter((d) => d.ticket_id);
      const done = withTicket.every((d) => d.receipt);
      const anyOk = withTicket.some((d) => d.receipt === "ok");
      const state = done ? (anyOk ? "delivered" : "failed") : "sent";
      if (state === "delivered") delivered++;
      if (state === "failed") failed++;
      await this.opts.db.service(null, (tx) => tx`
        update public.notifications set deliveries = ${tx.json(next as never)}, state = ${state},
               delivered_at = ${state === "delivered" ? now : null}, last_error = ${state === "failed" ? "no device confirmed it" : null},
               updated_at = ${now}
         where id = ${r.id} and state = 'sent'`);
      if (dead.length) {
        await this.removeDevices(r.userId, dead);
        removed += dead.length;
      }
    }
    return { checked: ids.length, delivered, failed, devicesRemoved: removed };
  }
}

export { DEFAULT_CONFIG };
