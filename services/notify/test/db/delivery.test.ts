import { afterAll, describe, expect, it } from "vitest";
import { MockPush, MockWhatsApp } from "../../src/channels/mock";
import { DEFAULT_CONFIG } from "../../src/config";
import { Notifier, queueNotification, type SendInput } from "../../src/service";
import { zoned } from "../../src/time";
import { clock, closeAll, owner, pastSend, person, plan, rows, service } from "./world";

const TZ = "Africa/Nairobi";
const at = (hhmm: string, date = "2027-02-05") => zoned(date, hhmm, TZ);

afterAll(closeAll);

function notifier(start: Date, o: { push?: MockPush; whatsapp?: MockWhatsApp | null } = {}) {
  const c = clock(start);
  const push = o.push ?? new MockPush();
  const whatsapp = o.whatsapp === undefined ? new MockWhatsApp() : o.whatsapp;
  const n = new Notifier({ db: service(), push, whatsapp, clock: c.now, config: DEFAULT_CONFIG });
  return { n, c, push, whatsapp };
}
const queue = (input: SendInput, now: Date) => service().service(null, (tx) => queueNotification(tx, input, now));

describe("B09's queued rows are delivered", () => {
  it("an insert wakes one notify.drain job, however many rows a statement adds", async () => {
    const a = await person("Amani");
    const b = await person("Wanjiru");
    const sql = owner();
    await sql`delete from public.jobs where kind = 'notify.drain'`;
    await sql`insert into public.notifications (user_id, type, payload) values (${a.id}, 'plan_invite', '{}'), (${b.id}, 'plan_invite', '{}')`;
    await sql`insert into public.notifications (user_id, type, payload) values (${a.id}, 'plan_invite', '{}')`;
    const jobs = await sql`select id from public.jobs where kind = 'notify.drain' and state = 'queued'`;
    expect(jobs).toHaveLength(1);
  });

  it("drain sends It's on by push with the rendered words, and records the ticket", async () => {
    const amani = await person("Amani");
    const otieno = await person("Otieno");
    const p = await plan(amani, { start: at("20:00", "2027-02-06"), members: [{ person: otieno }], placeName: "Saffron Yard" });
    const { n, push } = notifier(at("14:00"));
    await owner()`insert into public.notifications (user_id, type, payload, created_at) values (${otieno.id}, 'plan_locked', ${owner().json({ planId: p.id })}, ${at("13:59")})`;
    const r = await n.drain(100, { userId: otieno.id });
    expect(r.outcomes.filter((o) => o.result === "sent")).toHaveLength(1);
    const [row] = await rows(otieno.id);
    expect(row).toMatchObject({ state: "sent", channel: "push", class: "plan", attempts: 1 });
    expect(row!.content).toEqual({ title: "It's on", body: "It's on: Tomorrow, 8pm at Saffron Yard.", url: `tonightly://plan/${p.id}` });
    expect(row!.deliveries).toEqual([{ device_id: expect.any(String), ticket_id: expect.stringMatching(/^mock-ticket-/), status: "ok" }]);
    expect(JSON.stringify(row!.deliveries)).not.toContain("ExponentPushToken");
    expect(push.sent.map((m) => m.data)).toEqual([{ notificationId: row!.id, url: `tonightly://plan/${p.id}`, type: "plan_locked" }]);
  });

  it("drain sends a friend's home-safe news by push with the rendered words, not failed as an unknown type", async () => {
    const amani = await person("Amani");
    const otieno = await person("Otieno");
    const p = await plan(amani, { start: at("20:00"), status: "booked", members: [{ person: otieno }] });
    // 00:40 after tonight's plan: inside quiet hours, but the plan is tonight, so it goes straight out.
    const { n, push } = notifier(at("00:40", "2027-02-06"));
    // The row as apps/api's night route queues it (tellCrewHomeSafe): one for each other member.
    await owner()`insert into public.notifications (user_id, type, payload, created_at)
                  values (${otieno.id}, 'night_home_safe', ${owner().json({ planId: p.id, memberId: amani.id, firstName: "Amani" })}, ${at("00:39", "2027-02-06")})`;
    const r = await n.drain(100, { userId: otieno.id });
    expect(r.outcomes.filter((o) => o.result === "sent")).toHaveLength(1);
    expect(r.outcomes.filter((o) => o.result === "failed")).toHaveLength(0);
    const [row] = await rows(otieno.id);
    expect(row).toMatchObject({ state: "sent", channel: "push", class: "tonight", attempts: 1, lastError: null });
    expect(row!.content).toEqual({ title: "Home safe", body: "Amani got home safe.", url: `tonightly://plan/${p.id}/directions` });
    expect(push.sent.map((m) => ({ title: m.title, body: m.body, data: m.data }))).toEqual([
      { title: "Home safe", body: "Amani got home safe.", data: { notificationId: row!.id, url: `tonightly://plan/${p.id}/directions`, type: "night_home_safe" } },
    ]);
  });

  it("a friend's home-safe news for a plan that was called off is dropped as stale, not sent", async () => {
    const amani = await person("Amani");
    const otieno = await person("Otieno");
    const p = await plan(amani, { start: at("20:00"), status: "booked", members: [{ person: otieno }] });
    await queue({ userId: otieno.id, type: "night_home_safe", payload: { planId: p.id, memberId: amani.id, firstName: "Amani" } }, at("23:30"));
    await owner()`update public.plans set status = 'cancelled' where id = ${p.id}`;
    const { n, push } = notifier(at("23:31"));
    await n.drain(100, { userId: otieno.id });
    expect((await rows(otieno.id))[0]).toMatchObject({ state: "suppressed", suppressionReason: "stale" });
    expect(push.sent).toHaveLength(0);
  });

  it("a budget limit check (plan_limit_check) is an in-app type: kept for Activity, never sent, never failed", async () => {
    const amani = await person("Amani");
    const otieno = await person("Otieno");
    const p = await plan(amani, { start: at("20:00", "2027-02-06"), members: [{ person: otieno }], placeName: "Saffron Yard", status: "voting" });
    const { n, push } = notifier(at("14:00"));
    // The row as askLimitChecks writes it: the person's own numbers, nothing else.
    await owner()`insert into public.notifications (user_id, type, payload, created_at)
                  values (${otieno.id}, 'plan_limit_check', ${owner().json({ planId: p.id, hidden: 4, of: 6 })}, ${at("13:59")})`;
    const r = await n.drain(100, { userId: otieno.id });
    expect(r.outcomes.filter((o) => o.result === "failed")).toHaveLength(0);
    const [row] = await rows(otieno.id);
    expect(row).toMatchObject({ state: "suppressed", channel: "in_app", suppressionReason: "no_channel", lastError: "in-app only: shown in Activity, never pushed" });
    expect(push.sent).toHaveLength(0);
  });

  it("a type the catalogue does not know is marked failed, not retried for ever", async () => {
    const a = await person("Amani");
    await owner()`insert into public.notifications (user_id, type) values (${a.id}, 'test')`;
    const { n } = notifier(new Date());
    await n.drain();
    expect((await rows(a.id))[0]).toMatchObject({ state: "failed", lastError: "unknown type" });
  });
});

describe("consent and switches, from the real tables", () => {
  it("no notification consent: held back, kept for Activity", async () => {
    const a = await person("Achieng", { notifications: null });
    const p = await plan(a, { start: at("20:00", "2027-02-06") });
    const { n, push } = notifier(at("14:00"));
    await queue({ userId: a.id, type: "plan_locked", payload: { planId: p.id } }, at("14:00"));
    await n.drain(100, { userId: a.id });
    expect((await rows(a.id))[0]).toMatchObject({ state: "suppressed", suppressionReason: "no_consent", channel: "in_app" });
    expect((await rows(a.id))[0]!.content?.title).toBe("It's on");
    expect(push.sent).toHaveLength(0);
  });
  it("a withdrawn consent wins over an older yes", async () => {
    const a = await person("Farah");
    await owner()`insert into public.consents (user_id, type, granted, wording_version, surface) values (${a.id}, 'notifications', false, 'C-1', 'settings')`;
    const p = await plan(a, { start: at("20:00", "2027-02-06") });
    const { n } = notifier(at("14:00"));
    await queue({ userId: a.id, type: "plan_locked", payload: { planId: p.id } }, at("14:00"));
    await n.drain(100, { userId: a.id });
    expect((await rows(a.id))[0]).toMatchObject({ suppressionReason: "no_consent" });
  });
  it("a type switched off in notification_prefs", async () => {
    const a = await person("Priya");
    await owner()`insert into public.notification_prefs (user_id, type, push, whatsapp) values (${a.id}, 'plan_invite', false, false)`;
    const p = await plan(a, { status: "voting" });
    const { n } = notifier(at("14:00"));
    await queue({ userId: a.id, type: "plan_invite", payload: { planId: p.id } }, at("14:00"));
    await n.drain(100, { userId: a.id });
    expect((await rows(a.id))[0]).toMatchObject({ state: "suppressed", suppressionReason: "type_off", channel: null, content: null });
  });
  it("a suspended account gets nothing", async () => {
    const a = await person("Sifa", { status: "suspended" });
    const p = await plan(a, { status: "voting" });
    const { n } = notifier(at("14:00"));
    await queue({ userId: a.id, type: "plan_invite", payload: { planId: p.id } }, at("14:00"));
    await n.drain(100, { userId: a.id });
    expect((await rows(a.id))[0]).toMatchObject({ suppressionReason: "account_inactive" });
  });
  it("a Plan called off before It's on went out: stale", async () => {
    const a = await person("Kamau");
    const p = await plan(a, { start: at("20:00", "2027-02-06") });
    await queue({ userId: a.id, type: "plan_locked", payload: { planId: p.id } }, at("14:00"));
    await owner()`update public.plans set status = 'cancelled' where id = ${p.id}`;
    const { n } = notifier(at("14:01"));
    await n.drain(100, { userId: a.id });
    expect((await rows(a.id))[0]).toMatchObject({ suppressionReason: "stale" });
  });
});

describe("quiet hours, end to end", () => {
  it("23:30: waits until 09:00, then goes out", async () => {
    const a = await person("Njeri");
    const p = await plan(a, { start: at("20:00", "2027-02-06") });
    const { n, c, push } = notifier(at("23:30"));
    await queue({ userId: a.id, type: "plan_locked", payload: { planId: p.id } }, at("23:30"));
    await n.drain(100, { userId: a.id });
    expect((await rows(a.id))[0]).toMatchObject({ state: "queued", deliverAfter: at("09:00", "2027-02-06") });
    c.set(at("08:59", "2027-02-06"));
    await n.drain(100, { userId: a.id });
    expect(push.sent).toHaveLength(0);
    c.set(at("09:00", "2027-02-06"));
    await n.drain(100, { userId: a.id });
    expect((await rows(a.id))[0]).toMatchObject({ state: "sent" });
    expect(push.sent).toHaveLength(1);
  });
  it("tonight's Plan at 23:30: straight out", async () => {
    const a = await person("Kevin");
    const p = await plan(a, { start: at("21:00"), status: "booked" });
    const { n } = notifier(at("23:30"));
    await queue({ userId: a.id, type: "home_safe", payload: { planId: p.id } }, at("23:30"));
    await n.drain(100, { userId: a.id });
    expect((await rows(a.id))[0]).toMatchObject({ state: "sent", class: "tonight" });
  });
});

describe("limits, counted from what was really sent", () => {
  it("an alert is held after a plan push today, and goes the next day", async () => {
    const a = await person("Nyokabi");
    await pastSend(a.id, "plan_invite", "plan", at("10:00"));
    const { n, c } = notifier(at("11:00"));
    const placeId = (await plan(a)).placeId;
    await queue({ userId: a.id, type: "opening_soon", payload: { placeId }, dedupeKey: "x1" }, at("11:00"));
    await n.drain(100, { userId: a.id });
    expect((await rows(a.id)).at(-1)).toMatchObject({ suppressionReason: "limit", channel: "in_app" });
    c.set(at("11:00", "2027-02-06"));
    await queue({ userId: a.id, type: "opening_soon", payload: { placeId }, dedupeKey: "x2" }, at("11:00", "2027-02-06"));
    await n.drain(100, { userId: a.id });
    expect((await rows(a.id)).at(-1)).toMatchObject({ state: "sent", class: "alert" });
  });
  it("yesterday's push does not count today (the city's day, not 24 hours)", async () => {
    const a = await person("Juma");
    await pastSend(a.id, "plan_invite", "plan", at("23:50", "2027-02-04"));
    const { n } = notifier(at("09:30"));
    const placeId = (await plan(a)).placeId;
    await queue({ userId: a.id, type: "opening_soon", payload: { placeId } }, at("09:30"));
    await n.drain(100, { userId: a.id });
    expect((await rows(a.id)).at(-1)).toMatchObject({ state: "sent" });
  });
  it("5 in the last 7 days holds alerts", async () => {
    const a = await person("Baraka");
    for (let d = 1; d <= 5; d++) await pastSend(a.id, "plan_nudge", "plan", new Date(at("12:00").getTime() - d * 86_400_000));
    const { n } = notifier(at("12:00"));
    const placeId = (await plan(a)).placeId;
    await queue({ userId: a.id, type: "opening_soon", payload: { placeId } }, at("12:00"));
    await n.drain(100, { userId: a.id });
    expect((await rows(a.id)).at(-1)).toMatchObject({ suppressionReason: "limit" });
  });
  it("the 3-a-day cap holds a 4th nudge, and It's on for a later day, but not It's on for today", async () => {
    const a = await person("Zawadi");
    const later = await plan(a, { status: "voting", start: at("20:00", "2027-02-07") });
    for (const h of ["09:00", "10:00", "11:00"]) await pastSend(a.id, "plan_invite", "plan", at(h));
    const { n } = notifier(at("12:00"));
    await queue({ userId: a.id, type: "plan_nudge", payload: { planId: later.id, missing: ["vote"] } }, at("12:00"));
    await n.drain(100, { userId: a.id });
    expect((await rows(a.id)).find((r) => r.type === "plan_nudge")).toMatchObject({ suppressionReason: "limit" });
    await owner()`update public.plans set status = 'locked' where id = ${later.id}`;
    await queue({ userId: a.id, type: "plan_locked", payload: { planId: later.id } }, at("12:00"));
    await n.drain(100, { userId: a.id });
    expect((await rows(a.id)).find((r) => r.type === "plan_locked")).toMatchObject({ suppressionReason: "limit", channel: "in_app" });
    const today = await plan(a, { status: "locked", start: at("20:00") });
    await queue({ userId: a.id, type: "plan_locked", payload: { planId: today.id } }, at("12:00"));
    await n.drain(100, { userId: a.id });
    expect((await rows(a.id)).filter((r) => r.type === "plan_locked" && r.state === "sent")).toHaveLength(1);
  });
  it("alerts wait for a consent wording that covers them", async () => {
    const a = await person("Juma", { notificationsWording: "C-NOT-1" });
    const placeId = (await plan(a)).placeId;
    const { n } = notifier(at("12:00"));
    await queue({ userId: a.id, type: "opening_soon", payload: { placeId } }, at("12:00"));
    await n.drain(100, { userId: a.id });
    expect((await rows(a.id))[0]).toMatchObject({ suppressionReason: "no_consent" });
  });
  it("a worker whose clock is a little behind still counts the other worker's send", async () => {
    const a = await person("Halima");
    const placeA = (await plan(a)).placeId;
    const placeB = (await plan(a)).placeId;
    const ahead = notifier(new Date(at("12:00").getTime() + 50));
    const behind = notifier(at("12:00"));
    const id1 = await queue({ userId: a.id, type: "opening_soon", payload: { placeId: placeA }, dedupeKey: "skew-a" }, at("12:00"));
    const id2 = await queue({ userId: a.id, type: "opening_soon", payload: { placeId: placeB }, dedupeKey: "skew-b" }, at("12:00"));
    expect((await ahead.n.deliver(id1!)).result).toBe("sent");
    expect((await behind.n.deliver(id2!)).result).toBe("suppressed");
  });
  it("two workers at once cannot both use the last alert slot", async () => {
    const a = await person("Halima");
    const placeA = (await plan(a)).placeId;
    const placeB = (await plan(a)).placeId;
    const one = notifier(at("12:00"));
    const two = notifier(at("12:00"));
    const id1 = await queue({ userId: a.id, type: "opening_soon", payload: { placeId: placeA }, dedupeKey: "a" }, at("12:00"));
    const id2 = await queue({ userId: a.id, type: "opening_soon", payload: { placeId: placeB }, dedupeKey: "b" }, at("12:00"));
    const out = await Promise.all([one.n.deliver(id1!), two.n.deliver(id2!)]);
    expect(out.map((o) => o.result).sort()).toEqual(["sent", "suppressed"]);
    expect(one.push.sent.length + two.push.sent.length).toBe(1);
  });
  it("the same dedupe key is queued once", async () => {
    const a = await person("Imani");
    const id1 = await queue({ userId: a.id, type: "review_nudge", payload: {}, dedupeKey: "review_nudge:p1" }, at("10:00"));
    const id2 = await queue({ userId: a.id, type: "review_nudge", payload: {}, dedupeKey: "review_nudge:p1" }, at("10:05"));
    expect(id1).toBeTruthy();
    expect(id2).toBeNull();
  });
  it("queueing refuses unknown types, sign-in codes and big payloads", async () => {
    const a = await person("Lucas");
    await expect(queue({ userId: a.id, type: "sign_in_code", payload: {} }, at("10:00"))).rejects.toThrow(/apps\/api/);
    await expect(queue({ userId: a.id, type: "spam", payload: {} }, at("10:00"))).rejects.toThrow(/unknown/);
    await expect(queue({ userId: a.id, type: "plan_invite", payload: { blob: "x".repeat(3000) } }, at("10:00"))).rejects.toThrow(/too large/);
  });
});

describe("locks: queueing never waits on another transaction, a dry run never holds a live send", () => {
  it("two open transactions can both queue notifications", async () => {
    const a = await person("Amani");
    const b = await person("Kevin");
    const sql = owner();
    await sql`delete from public.jobs where kind = 'notify.drain'`;
    let release!: () => void;
    const hold = new Promise<void>((r) => (release = r));
    const first = sql.begin(async (tx) => {
      await tx`insert into public.notifications (user_id, type) values (${a.id}, 'plan_invite')`;
      await hold;
    });
    await new Promise((r) => setTimeout(r, 200));
    const started = Date.now();
    await sql.begin(async (tx) => {
      await tx`set local lock_timeout = '2s'`;
      await tx`insert into public.notifications (user_id, type) values (${b.id}, 'plan_invite')`;
    });
    expect(Date.now() - started).toBeLessThan(1500);
    release();
    await first;
  });
  it("a live send for the same person goes through while a dry run is open, and the dry run leaves the real row alone", async () => {
    const { dryRunWeek } = await import("../../src/dry-run");
    const a = await person("Otieno");
    const p = await plan(a, { start: at("20:00", "2027-02-06") });
    const id = await queue({ userId: a.id, type: "plan_locked", payload: { planId: p.id } }, at("14:00"));
    const dry = dryRunWeek(service(), a.id, { from: at("00:00", "2027-02-05"), days: 3, config: DEFAULT_CONFIG });
    await new Promise((r) => setTimeout(r, 300));
    const { n } = notifier(at("14:00"));
    const started = Date.now();
    const out = await n.deliver(id!);
    expect(out.result).toBe("sent");
    expect(Date.now() - started).toBeLessThan(2000);
    const report = await dry;
    expect(report.items.some((i) => i.type === "plan_locked")).toBe(false);
  });
});

describe("channels: devices, WhatsApp fallback, retries, receipts", () => {
  it("a send that kept dying is given up after the last try", async () => {
    const a = await person("Mwangi");
    const p = await plan(a, { start: at("20:00", "2027-02-06") });
    const id = await queue({ userId: a.id, type: "plan_locked", payload: { planId: p.id } }, at("14:00"));
    await owner()`update public.notifications set state = 'sending', claimed_at = ${at("14:00")}, channel = 'push', attempts = 4 where id = ${id}`;
    const { n } = notifier(at("14:10"));
    expect((await n.deliver(id!)).result).toBe("failed");
  });
  it("a channel that throws is retried, not left in flight", async () => {
    const a = await person("Esther", { devices: 0, whatsapp: true, whatsappContact: true });
    const p = await plan(a, { start: at("20:00"), status: "booked" });
    const throwing = { send: async () => { throw new Error("gateway down"); } };
    const n = new Notifier({ db: service(), push: new MockPush(), whatsapp: throwing, clock: () => at("17:00"), config: DEFAULT_CONFIG });
    await queue({ userId: a.id, type: "plan_reminder", payload: { planId: p.id, when: "soon" } }, at("17:00"));
    await n.drain(100, { userId: a.id });
    expect((await rows(a.id))[0]).toMatchObject({ state: "queued", lastError: "gateway down", attempts: 1 });
  });
  it("a device the push service no longer knows is removed; the other phone gets it", async () => {
    const a = await person("Mwangi", { devices: 2 });
    const push = new MockPush();
    push.failTokens.set(a.devices[0]!.token, "DeviceNotRegistered");
    const p = await plan(a, { start: at("20:00", "2027-02-06") });
    const { n } = notifier(at("14:00"), { push });
    await queue({ userId: a.id, type: "plan_locked", payload: { planId: p.id } }, at("14:00"));
    await n.drain(100, { userId: a.id });
    expect((await rows(a.id))[0]).toMatchObject({ state: "sent" });
    const left = await owner()`select id from public.devices where user_id = ${a.id}`;
    expect(left.map((d) => d.id)).toEqual([a.devices[1]!.id]);
  });
  it("a web device and an unreadable token are skipped or kept, never deleted", async () => {
    const a = await person("Lucas");
    await owner()`insert into public.devices (user_id, push_token, platform) values (${a.id}, 'web-push-subscription-endpoint-x', 'web')`;
    await owner()`update public.devices set push_token = 'not-an-expo-token-1' where id = ${a.devices[0]!.id}`;
    const p = await plan(a, { start: at("20:00", "2027-02-06") });
    const { n, push } = notifier(at("14:00"));
    await queue({ userId: a.id, type: "plan_locked", payload: { planId: p.id } }, at("14:00"));
    await n.drain(100, { userId: a.id });
    expect(push.sent.map((m) => m.to)).toEqual(["not-an-expo-token-1"]); // the web one is not sent to Expo
    expect(await owner()`select 1 from public.devices where user_id = ${a.id}`).toHaveLength(2);
  });
  it("on the day, if no phone takes the push, WhatsApp carries it", async () => {
    const a = await person("Otieno", { whatsapp: true, whatsappContact: true });
    const push = new MockPush();
    push.failTokens.set(a.devices[0]!.token, "DeviceNotRegistered");
    const p = await plan(a, { start: at("20:00"), status: "booked" });
    const { n, whatsapp } = notifier(at("17:00"), { push });
    await queue({ userId: a.id, type: "plan_reminder", payload: { planId: p.id, when: "soon" } }, at("17:00"));
    await n.drain(100, { userId: a.id });
    const [row] = await rows(a.id);
    expect(row).toMatchObject({ state: "sent", channel: "whatsapp", costMinor: 52 });
    expect(whatsapp!.sent[0]).toMatchObject({ userId: a.id, type: "plan_reminder", planId: p.id, idempotencyKey: `notify:${row!.id}` });
  });
  it("a web guest with no app gets nudges on WhatsApp with the consent", async () => {
    const amani = await person("Amani");
    const dennis = await person("Dennis", { kind: "guest", devices: 0, whatsapp: true, whatsappContact: true });
    const p = await plan(amani, { status: "voting", start: at("20:00", "2027-02-08"), members: [{ person: dennis }] });
    const { n } = notifier(at("12:00"));
    await queue({ userId: dennis.id, type: "plan_nudge", payload: { planId: p.id, missing: ["vote"] } }, at("12:00"));
    await n.drain(100, { userId: dennis.id });
    expect((await rows(dennis.id))[0]).toMatchObject({ state: "sent", channel: "whatsapp" });
  });
  it("an outage is retried with backoff, then marked failed", async () => {
    const a = await person("Esther");
    const push = new MockPush();
    push.outage = 10;
    const p = await plan(a, { start: at("20:00", "2027-02-06") });
    const { n, c } = notifier(at("14:00"), { push });
    await queue({ userId: a.id, type: "plan_locked", payload: { planId: p.id } }, at("14:00"));
    const seen: string[] = [];
    for (let i = 0; i < 6; i++) {
      const r = await n.drain(100, { userId: a.id });
      seen.push(...r.outcomes.map((o) => o.result));
      c.add(40);
    }
    expect(seen).toEqual(["retry", "retry", "retry", "failed"]);
    expect((await rows(a.id))[0]).toMatchObject({ state: "failed", attempts: 4 });
  });
  it("a send whose worker died is taken back after 5 minutes", async () => {
    const a = await person("Sanjay");
    const p = await plan(a, { start: at("20:00", "2027-02-06") });
    const id = await queue({ userId: a.id, type: "plan_locked", payload: { planId: p.id } }, at("14:00"));
    await owner()`update public.notifications set state = 'sending', claimed_at = ${at("14:00")}, channel = 'push' where id = ${id}`;
    const early = notifier(at("14:03"));
    expect((await early.n.drain(100, { userId: a.id })).processed).toBe(0);
    const late = notifier(at("14:06"));
    await late.n.drain(100, { userId: a.id });
    expect((await rows(a.id))[0]).toMatchObject({ state: "sent" });
  });
  it("receipts: ok marks delivered; DeviceNotRegistered removes the device", async () => {
    const a = await person("Grace");
    const b = await person("Tumaini");
    const push = new MockPush();
    const pa = await plan(a, { start: at("20:00", "2027-02-06") });
    const pb = await plan(b, { start: at("20:00", "2027-02-06") });
    const { n, c } = notifier(at("14:00"), { push });
    await queue({ userId: a.id, type: "plan_locked", payload: { planId: pa.id } }, at("14:00"));
    await queue({ userId: b.id, type: "plan_locked", payload: { planId: pb.id } }, at("14:00"));
    await n.drain();
    const ticketB = (await rows(b.id))[0]!.deliveries[0]!.ticket_id!;
    push.receiptAnswers.set(ticketB, { status: "error", error: "DeviceNotRegistered", message: "gone" });
    c.add(10);
    await n.receipts(); // too early: receipts are asked for 15 minutes after the send
    expect((await rows(a.id))[0]).toMatchObject({ state: "sent" });
    c.add(10);
    const r = await n.receipts();
    expect(r.devicesRemoved).toBeGreaterThanOrEqual(1);
    expect((await rows(a.id))[0]).toMatchObject({ state: "delivered" });
    expect((await rows(b.id))[0]).toMatchObject({ state: "failed" });
    expect(await owner()`select 1 from public.devices where user_id = ${b.id}`).toHaveLength(0);
  });
});
