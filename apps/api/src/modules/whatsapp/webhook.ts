import type { Hono } from "hono";
import type { Deps } from "../../deps";
import { callerIp } from "../../lib/http";
import { ipKey } from "../../lib/limits";
import type { Tx } from "../../lib/db";
import { enqueue } from "../../worker/queue";
import type { WhatsappConfig } from "./config";
import { asksToStop, type InboundEvent, parseWebhook, PayloadError, PhoneHasher, verifySignature, verifySubscription } from "./lib";
import { seal } from "./seal";

/** Events older than this are acknowledged and not acted on: their keys may have left the inbox (7 days). */
export const MAX_EVENT_AGE_MS = 7 * 24 * 3600_000;
/** Meta's own limit per delivery is well under this. */
const MAX_BODY_BYTES = 64 * 1024;

export function eventKey(ev: InboundEvent): string {
  return ev.kind === "message" ? `m:${ev.messageId}` : `s:${ev.messageId}:${ev.status}`;
}

/**
 * The Meta webhook (plan/01 6.3): GET answers Meta's subscription check; POST checks the
 * X-Hub-Signature-256 over the raw body, stores each event once in whatsapp_inbound (sealed) and
 * queues a job for the WhatsApp worker. Nothing is sent to Meta inside this request.
 *
 * - A wrong signature gets 401 and counts against the caller's IP; after too many, 429.
 * - A repeat delivery of the same event (Meta retries until it gets 200) finds its key and does nothing.
 * - A message that asks to stop says so on its job, with the sender's hash and the time: the job is then never
 *   dropped, and the sender sees the STOP before it is handled (waits.ts).
 * - An event older than 7 days is acknowledged and ignored (a replay we may no longer remember).
 * - A signed body that is not for us (another field) is acknowledged, so Meta stops retrying.
 */
export function mountWhatsappWebhook(app: Hono, deps: Deps, cfg: WhatsappConfig, now: () => Date = () => new Date()): void {
  const g = cfg.gateway;
  const hasher = new PhoneHasher(g.phoneHashPepper);

  /** The number (as a hash) that asks us to stop with this event, read as the gateway will read it, or null. */
  const stopFrom = async (tx: Tx, ev: InboundEvent): Promise<string | null> => {
    if (ev.kind !== "message" || !/^\+?\d{8,}$/.test(ev.from)) return null;
    const venueLine = g.venuePhoneNumberId !== undefined && ev.phoneNumberId === g.venuePhoneNumberId;
    if (!venueLine && ev.phoneNumberId !== g.phoneNumberId) return null;
    // Every STOP by a venue's stricter rule is one by the rule for people, so most messages need no look-up.
    if (!asksToStop(ev.content, false)) return null;
    const hash = hasher.hash(ev.from);
    if (!venueLine && g.venuePhoneNumberId) return hash;
    const [venue] = await tx`select 1 from public.venue_messaging_optins where channel = 'whatsapp' and phone_hash = ${hash} limit 1`;
    return !venue || asksToStop(ev.content, true) ? hash : null;
  };

  app.get("/webhooks/whatsapp", (c) => {
    if (!cfg.enabled) return c.text("not found", 404);
    const r = verifySubscription(new URLSearchParams(c.req.query() as Record<string, string>), g.verifyToken);
    return r.ok ? c.text(r.challenge, 200) : c.text("forbidden", 403);
  });

  app.post("/webhooks/whatsapp", async (c) => {
    if (!cfg.enabled) return c.text("not found", 404);
    const ip = callerIp(c, deps.config.trustProxy);
    const raw = Buffer.from(await c.req.arrayBuffer());
    if (raw.length > MAX_BODY_BYTES) return c.json({ error: "too big" }, 413);
    if (!verifySignature(raw, c.req.header("x-hub-signature-256"), g.appSecret)) {
      // Only failures count: Meta's own deliveries are never limited.
      await deps.limiter.hit([{ name: "wa_webhook.bad_signature.minute", windowSeconds: 60, max: cfg.badSignaturesPerMinute }], `ip:${ipKey(ip)}`);
      deps.log.warn("whatsapp webhook bad signature", {});
      return c.json({ error: "bad signature" }, 401);
    }
    let events: InboundEvent[];
    try {
      events = parseWebhook(JSON.parse(raw.toString("utf8")));
    } catch (e) {
      deps.log.warn("whatsapp webhook unreadable", { error: e instanceof PayloadError || e instanceof SyntaxError ? e.message.slice(0, 120) : "unknown" });
      return c.json({ received: 0, ignored: 1 }, 200);
    }
    const t = now().getTime();
    let received = 0;
    let duplicates = 0;
    let ignored = 0;
    await deps.db.service(null, async (tx) => {
      for (const ev of events) {
        if (!(t - ev.at.getTime() < MAX_EVENT_AGE_MS)) {
          ignored++;
          continue;
        }
        const key = eventKey(ev);
        const rows = await tx<{ id: number }[]>`
          insert into public.whatsapp_inbound (event_key, kind, event_at, sealed)
          values (${key}, ${ev.kind}, ${ev.at}, ${seal(g.contactVaultKey, key, JSON.stringify(ev))})
          on conflict (event_key) do nothing returning id`;
        if (!rows.length) {
          duplicates++;
          continue;
        }
        const stop = await stopFrom(tx, ev);
        await enqueue(tx, "whatsapp.inbound", { inboundId: rows[0]!.id, ...(stop ? { stop, stopAt: ev.at.toISOString() } : {}) }, { priority: 3, maxAttempts: 8 });
        received++;
      }
    });
    return c.json({ received, duplicates, ignored }, 200);
  });
}
