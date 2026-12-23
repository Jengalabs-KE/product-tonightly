import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { signBody } from "../lib";
import { waEnv, waNumber, type WaEnv } from "./wa-helpers";

let e: WaEnv;
beforeAll(async () => {
  e = await waEnv({ WA_BAD_SIGNATURES_PER_MINUTE: "3" });
});
afterAll(async () => {
  await e.close();
});

describe("Meta webhook: subscription check", () => {
  it("answers the challenge with the right verify token, and 403 otherwise", async () => {
    const ok = await e.app.request(`http://api.test/webhooks/whatsapp?hub.mode=subscribe&hub.verify_token=${e.wa.gateway.verifyToken}&hub.challenge=12345`);
    expect(ok.status).toBe(200);
    expect(await ok.text()).toBe("12345");
    const bad = await e.app.request("http://api.test/webhooks/whatsapp?hub.mode=subscribe&hub.verify_token=wrong&hub.challenge=12345");
    expect(bad.status).toBe(403);
  });
});

describe("Meta webhook: signature and replay protection", () => {
  it("refuses a wrong signature, and after a few from one address answers 429", async () => {
    const m = e.inbound.text(waNumber(), "hi", new Date());
    const statuses: number[] = [];
    const ip = `10.9.${Math.floor(Math.random() * 250)}.${Math.floor(Math.random() * 250) + 1}`;
    for (let i = 0; i < 5; i++) {
      const r = await e.app.request("http://api.test/webhooks/whatsapp", {
        method: "POST",
        headers: { "content-type": "application/json", "x-hub-signature-256": "sha256=" + "0".repeat(64), "x-forwarded-for": ip },
        body: m.raw,
      });
      statuses.push(r.status);
    }
    expect(statuses.slice(0, 3)).toEqual([401, 401, 401]);
    expect(statuses.at(-1)).toBe(429);
    const [n] = await e.admin.sql<{ n: number }[]>`select count(*)::int as n from public.whatsapp_inbound where event_key = ${`m:${m.id}`}`;
    expect(n!.n).toBe(0);
  });

  it("a body changed after signing is refused", async () => {
    const m = e.inbound.text(waNumber(), "hi", new Date());
    const r = await e.deliver({ raw: m.raw.replace('"hi"', '"STOP"'), signature: m.signature });
    expect(r.status).toBe(401);
  });

  it("stores each event once, sealed; Meta's repeat delivery does nothing, also after a restart", async () => {
    const from = waNumber();
    const m = e.inbound.text(from, "help", new Date());
    const r1 = await e.deliver(m);
    expect(await r1.json()).toEqual({ received: 1, duplicates: 0, ignored: 0 });
    const r2 = await e.deliver(m);
    expect(await r2.json()).toEqual({ received: 0, duplicates: 1, ignored: 0 });
    const [row] = await e.admin.sql<{ id: number; sealed: Buffer; eventKey: string }[]>`select id, sealed, event_key from public.whatsapp_inbound where event_key = ${`m:${m.id}`}`;
    expect(row!.sealed.toString("latin1")).not.toContain(from);
    expect(row!.sealed.toString("latin1")).not.toContain("help");
    // This event's own job: another file leaves one waiting for its retry in the same database.
    const [jobs] = await e.admin.sql<{ n: number }[]>`select count(*)::int as n from public.jobs
      where kind = 'whatsapp.inbound' and state = 'queued' and (payload ->> 'inboundId')::bigint = ${row!.id}`;
    expect(jobs!.n).toBe(1);

    await e.drain();
    expect(e.lastTo(from)?.text).toContain("Plansy");
    const replies = e.graph.to(from).length;
    const [after] = await e.admin.sql<{ handledAt: Date | null; sealed: Buffer | null; outcome: string }[]>`
      select handled_at, sealed, outcome from public.whatsapp_inbound where event_key = ${`m:${m.id}`}`;
    expect(after!.handledAt).not.toBeNull();
    expect(after!.sealed).toBeNull();
    expect(after!.outcome).toBe("handled");

    // A new worker (restart) and Meta delivering the same body again: still nothing.
    await e.restart();
    const r3 = await e.deliver(m);
    expect(await r3.json()).toEqual({ received: 0, duplicates: 1, ignored: 0 });
    await e.drain();
    expect(e.graph.to(from).length).toBe(replies);
  });

  it("an event older than 7 days is acknowledged and not acted on", async () => {
    const from = waNumber();
    const m = e.inbound.text(from, "help", new Date(Date.now() - 8 * 86_400_000));
    const r = await e.deliver(m);
    expect(await r.json()).toEqual({ received: 0, duplicates: 0, ignored: 1 });
    await e.drain();
    expect(e.graph.to(from)).toHaveLength(0);
  });

  it("a signed body that is not a WhatsApp event is acknowledged so Meta stops retrying", async () => {
    const raw = JSON.stringify({ object: "page", entry: [] });
    const r = await e.deliver({ raw, signature: signBody(raw, e.wa.gateway.appSecret) });
    expect(r.status).toBe(200);
    expect(await r.json()).toEqual({ received: 0, ignored: 1 });
  });

  it("an inbound message is logged with its scope class, never its text", async () => {
    const from = waNumber();
    const m = e.inbound.text(from, "help me write my CV please", new Date());
    await e.deliver(m);
    await e.drain();
    const [row] = await e.admin.sql<{ direction: string; intentClass: string; body: string | null }[]>`
      select direction, intent_class, body from public.whatsapp_messages where wa_message_id = ${m.id}`;
    expect(row).toEqual({ direction: "inbound", intentClass: "other", body: null });
    expect(e.lastTo(from)?.text).toContain("app");
  });
});
