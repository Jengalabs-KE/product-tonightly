import { randomUUID } from "node:crypto";
import { afterAll, describe, expect, it } from "vitest";
import { getSettings, listActivity, markOpened, SettingError, updateSetting } from "../../src/api";
import { MockPush } from "../../src/channels/mock";
import { DEFAULT_CONFIG } from "../../src/config";
import { dryRunWeek, formatReport } from "../../src/dry-run";
import { createNotifyJobs } from "../../src/jobs";
import type { IdeasSource } from "../../src/producers";
import { Notifier, queueNotification } from "../../src/service";
import { zoned } from "../../src/time";
import { closeAll, crew, owner, person, place, plan, rows, service } from "./world";

const TZ = "Africa/Nairobi";
const at = (hhmm: string, date: string) => zoned(date, hhmm, TZ);
const cfg = DEFAULT_CONFIG;
const ideas: IdeasSource = { async forUser() { return [{ kind: "place", id: randomUUID(), title: "Hornbill Taproom" }]; } };

afterAll(closeAll);

describe("dry run: what a person would get this week", () => {
  it("plays the week through the real producers and policy, then leaves the database as it was", async () => {
    const amani = await person("Amani");
    const otieno = await person("Otieno");
    await crew("Friday crew", [amani, otieno], at("10:00", "2027-01-28"));
    // Saturday dinner at 8pm, booked; a saved place opens on Wednesday.
    await plan(amani, { start: at("20:00", "2027-02-06"), status: "booked", members: [{ person: otieno }], placeName: "Saffron Yard" });
    const venue = await place("Mercato Verde", { opensOn: "2027-02-03", status: "opening_soon" });
    await owner()`insert into public.saves (user_id, place_id) values (${otieno.id}, ${venue})`;

    const before = await owner()`select (select count(*) from public.notifications)::int as n, (select count(*) from public.jobs)::int as j`;
    const report = await dryRunWeek(service(), otieno.id, { from: at("00:00", "2027-02-01"), config: cfg, ideas });
    const after = await owner()`select (select count(*) from public.notifications)::int as n, (select count(*) from public.jobs)::int as j`;
    expect(after).toEqual(before);
    expect(await rows(otieno.id)).toEqual([]);

    const sent = report.items.filter((i) => i.result === "sent").map((i) => `${i.at.slice(0, 16)} ${i.type} ${i.title}`);
    expect(sent).toEqual([
      `${at("11:00", "2027-02-02").toISOString().slice(0, 16)} opening_soon Opens tomorrow`,
      `${at("18:00", "2027-02-05").toISOString().slice(0, 16)} plan_reminder Tomorrow`,
      `${at("10:00", "2027-02-07").toISOString().slice(0, 16)} review_nudge How was it?`,
    ]);
    // Thursday ideas are skipped: Otieno already has a Saturday plan.
    expect(report.items.some((i) => i.type === "thursday_plan")).toBe(false);
    expect(report.totals).toMatchObject({ sent: 3, byChannel: { push: 3 } });
    const text = formatReport(report);
    expect(text).toContain("Friday 5 Feb");
    expect(text).toContain("18:00  push     plan_reminder: Tomorrow | Saffron Yard, tomorrow at 8pm. Still coming? Yes, no or running late.");
  });

  it("a plan made the same day: the friend gets leave-now only, no 2-hours-before reminder", async () => {
    const amani = await person("Amani");
    const otieno = await person("Otieno");
    await plan(amani, { start: at("20:00", "2027-02-08"), status: "booked", members: [{ person: otieno }], placeName: "Saffron Yard" });
    const report = await dryRunWeek(service(), otieno.id, { from: at("12:00", "2027-02-08"), days: 1, config: cfg, ideas });
    const reminders = report.items.filter((i) => i.type === "plan_reminder").map((i) => `${i.at.slice(0, 16)} ${i.result} ${i.title}`);
    expect(reminders).toEqual([`${at("19:15", "2027-02-08").toISOString().slice(0, 16)} sent Nearly time`]);
  });

  it("shows what is held back, and why", async () => {
    const wanjiru = await person("Wanjiru");
    const kevin = await person("Kevin");
    await crew("Friday crew", [wanjiru, kevin], at("10:00", "2027-01-28"));
    // Three plan messages already today, Thursday: the Thursday idea is held by the daily limit.
    for (const h of ["09:30", "10:30", "11:30"]) {
      await owner()`insert into public.notifications (user_id, type, state, channel, class, sent_at, created_at, updated_at)
                    values (${wanjiru.id}, 'plan_invite', 'sent', 'push', 'plan', ${at(h, "2027-02-04")}, ${at(h, "2027-02-04")}, ${at(h, "2027-02-04")})`;
    }
    const report = await dryRunWeek(service(), wanjiru.id, { from: at("00:00", "2027-02-04"), days: 1, config: cfg, ideas });
    expect(report.items).toEqual([expect.objectContaining({ type: "thursday_plan", result: "suppressed", reason: "limit: already 3 today", title: "This weekend?" })]);
    expect(formatReport(report)).toContain("suppressed thursday_plan (limit: already 3 today)");
  });
});

describe("the API's notification functions", () => {
  it("settings: defaults on; switch a type off; quiet hours on all; refusals", async () => {
    const a = await person("Achieng");
    const s0 = await getSettings(service(), a.id);
    expect(s0.all).toEqual({ push: true, whatsapp: true, quietHours: null });
    expect(s0.types.find((t) => t.type === "thursday_plan")).toMatchObject({ push: true, label: "Thursday weekend ideas" });
    expect(s0.types.some((t) => t.type === "booking_confirmed")).toBe(false);

    await updateSetting(service(), a.id, "thursday_plan", { push: false });
    await updateSetting(service(), a.id, "all", { quietHours: { from: 22 * 60, to: 7 * 60 } });
    const s1 = await getSettings(service(), a.id);
    expect(s1.types.find((t) => t.type === "thursday_plan")!.push).toBe(false);
    expect(s1.all.quietHours).toEqual({ from: 1320, to: 420 });
    const [stored] = await owner()`select quiet_hours::text as q from public.notification_prefs where user_id = ${a.id} and type = 'all'`;
    expect(stored!.q).toBe("[1320,1860)");
    // Turning push back on keeps the other values.
    await updateSetting(service(), a.id, "thursday_plan", { push: true });
    expect((await getSettings(service(), a.id)).all.quietHours).toEqual({ from: 1320, to: 420 });

    await expect(updateSetting(service(), a.id, "booking_confirmed", { push: false })).rejects.toBeInstanceOf(SettingError);
    await expect(updateSetting(service(), a.id, "nonsense", { push: false })).rejects.toBeInstanceOf(SettingError);
    await expect(updateSetting(service(), a.id, "plan_invite", { quietHours: { from: 0, to: 60 } })).rejects.toBeInstanceOf(SettingError);
    await expect(updateSetting(service(), a.id, "all", { quietHours: { from: 60, to: 60 } })).rejects.toBeInstanceOf(SettingError);
  });

  it("switching a type off switches WhatsApp off with it", async () => {
    const a = await person("Wanjiru");
    await updateSetting(service(), a.id, "plan_nudge", { push: false });
    const [r] = await owner()`select push, whatsapp from public.notification_prefs where user_id = ${a.id} and type = 'plan_nudge'`;
    expect(r).toEqual({ push: false, whatsapp: false });
    await updateSetting(service(), a.id, "all", { push: false });
    expect((await getSettings(service(), a.id)).all).toMatchObject({ push: false, whatsapp: false });
    await updateSetting(service(), a.id, "plan_nudge", { push: false, whatsapp: true });
    expect((await getSettings(service(), a.id)).types.find((t) => t.type === "plan_nudge")).toMatchObject({ push: false, whatsapp: true });
    // Push back on leaves a separate "WhatsApp off" alone.
    await updateSetting(service(), a.id, "plan_invite", { push: false });
    await updateSetting(service(), a.id, "plan_invite", { push: true });
    expect((await getSettings(service(), a.id)).types.find((t) => t.type === "plan_invite")).toMatchObject({ push: true, whatsapp: false });
  });

  it("Activity leaves out what has expired: an old alert, a passed reminder; an invite and the review ask stay", async () => {
    const a = await person("Priya");
    const now = zoned("2027-02-05", "11:00", TZ);
    const ago = (h: number) => new Date(now.getTime() - h * 3_600_000);
    const add = (type: string, title: string, made: Date, expiresAt?: Date) =>
      owner()`insert into public.notifications (user_id, type, state, channel, class, sent_at, created_at, content, payload)
              values (${a.id}, ${type}, 'sent', 'push', 'alert', ${made}, ${made}, ${owner().json({ title, body: "b", url: "tonightly://tonight" })},
                      ${owner().json(expiresAt ? { expiresAt: expiresAt.toISOString() } : {})})`;
    await add("freed_up", "table, 7 hours old", ago(7));
    await add("freed_up", "table, 1 hour old", ago(1));
    await add("opening_soon", "opened yesterday", ago(20), ago(2));
    await add("plan_reminder", "tonight, passed", ago(30), ago(24));
    await add("plan_invite", "an old invite", ago(100));
    // Its expiry (9pm the day it is sent) only stops delivery: the ask is still true afterwards.
    await add("review_nudge", "How was it?", ago(25), ago(14));
    const titles = (await listActivity(service(), a.id, { now })).items.map((i) => i.title);
    expect(titles).toEqual(["table, 1 hour old", "How was it?", "an old invite"]);
  });

  it("Activity pages by time and ID, so rows made in the same instant are never skipped", async () => {
    const a = await person("Priya");
    const t = zoned("2027-02-05", "11:00", TZ);
    for (let i = 0; i < 5; i++) {
      await owner()`insert into public.notifications (user_id, type, state, channel, class, sent_at, created_at, updated_at, content)
                    values (${a.id}, 'opening_soon', 'sent', 'push', 'alert', ${t}, ${t}, ${t}, ${owner().json({ title: `T${i}`, body: "b", url: "tonightly://explore" })})`;
    }
    const seen: string[] = [];
    let before: string | undefined;
    for (let i = 0; i < 5; i++) {
      const page = await listActivity(service(), a.id, { before, limit: 2, now: t });
      seen.push(...page.items.map((x) => x.id));
      if (!page.nextBefore) break;
      before = page.nextBefore;
    }
    expect(new Set(seen).size).toBe(5);
    // Rows apps/api writes get now() in microseconds, the same for a whole statement.
    const b = await person("Kamau");
    await owner()`insert into public.notifications (user_id, type, state, channel, class, sent_at, content)
                  select ${b.id}, 'plan_invite', 'sent', 'push', 'plan', now(), ${owner().json({ title: "Hi", body: "b", url: "tonightly://tonight" })}
                    from generate_series(1, 5)`;
    const seenB: string[] = [];
    let cur: string | undefined;
    for (let i = 0; i < 5; i++) {
      const page = await listActivity(service(), b.id, { before: cur, limit: 2 });
      seenB.push(...page.items.map((x) => x.id));
      if (!page.nextBefore) break;
      cur = page.nextBefore;
    }
    expect(new Set(seenB).size).toBe(5);
    await expect(listActivity(service(), a.id, { before: "nonsense" })).rejects.toBeInstanceOf(SettingError);
  });

  it("mute a Crew for Thursday ideas, only one you are in", async () => {
    const a = await person("Farah");
    const b = await person("Priya");
    const mine = await crew("Parklands table", [a, b]);
    const other = await crew("Board dinner", [b, await person("Kamau")]);
    await updateSetting(service(), a.id, "thursday_plan", { muteCrew: { crewId: mine, muted: true } });
    expect((await getSettings(service(), a.id)).mutedCrews).toEqual([mine]);
    await updateSetting(service(), a.id, "thursday_plan", { muteCrew: { crewId: mine, muted: true } });
    expect((await getSettings(service(), a.id)).mutedCrews).toEqual([mine]);
    await expect(updateSetting(service(), a.id, "thursday_plan", { muteCrew: { crewId: other, muted: true } })).rejects.toThrow(/not in that crew/);
    await updateSetting(service(), a.id, "thursday_plan", { muteCrew: { crewId: mine, muted: false } });
    expect((await getSettings(service(), a.id)).mutedCrews).toEqual([]);
  });

  it("Activity lists what reached the person and what was held from the lock screen, not what they switched off", async () => {
    const a = await person("Halima", { notifications: null });
    const b = await person("Sanjay");
    const p = await plan(a, { start: zoned("2027-02-06", "20:00", TZ), status: "locked" });
    const now = zoned("2027-02-05", "14:00", TZ);
    const n = new Notifier({ db: service(), push: new MockPush(), clock: () => now, config: cfg });
    await service().service(null, (tx) => queueNotification(tx, { userId: a.id, type: "plan_locked", payload: { planId: p.id } }, now));
    await owner()`insert into public.notification_prefs (user_id, type, push, whatsapp) values (${a.id}, 'plan_reminder', false, false)`;
    await service().service(null, (tx) => queueNotification(tx, { userId: a.id, type: "plan_reminder", payload: { planId: p.id, when: "day_before" } }, now));
    await n.drain(100, { userId: a.id });
    const act = await listActivity(service(), a.id);
    expect(act.items.map((i) => [i.type, i.title, i.opened])).toEqual([["plan_locked", "It's on", false]]);

    const id = act.items[0]!.id;
    expect(await markOpened(service(), b.id, id)).toBe(false); // someone else's
    expect(await markOpened(service(), a.id, id)).toBe(true);
    expect((await listActivity(service(), a.id)).items[0]!.opened).toBe(true);
    const [r] = await owner()`select state, opened_at from public.notifications where id = ${id}`;
    expect(r).toMatchObject({ state: "suppressed" }); // held back stays held back, with the time it was opened
    expect(r!.openedAt).toBeInstanceOf(Date);
  });

  it("a push that reached the phone becomes opened", async () => {
    const a = await person("Esther");
    const p = await plan(a, { start: zoned("2027-02-06", "20:00", TZ), status: "locked" });
    const now = zoned("2027-02-05", "14:00", TZ);
    const n = new Notifier({ db: service(), push: new MockPush(), clock: () => now, config: cfg });
    const out = await n.send({ userId: a.id, type: "plan_locked", payload: { planId: p.id } });
    expect(out.result).toBe("sent");
    expect(await markOpened(service(), a.id, out.id!)).toBe(true);
    expect((await rows(a.id))[0]).toMatchObject({ state: "opened" });
  });
});

describe("worker jobs", () => {
  it("every job kind runs and reports", async () => {
    const now = zoned("2027-02-04", "16:00", TZ);
    const n = new Notifier({ db: service(), push: new MockPush(), clock: () => now, config: cfg });
    const jobs = createNotifyJobs({ db: service(), notifier: n, clock: () => now, ideas });
    expect(Object.keys(jobs).sort()).toEqual(["notify.alerts", "notify.drain", "notify.receipts", "notify.reminders", "notify.review_nudges", "notify.thursday_ideas"]);
    for (const [kind, fn] of Object.entries(jobs)) {
      const r = await fn(null);
      expect(typeof r, kind).toBe("object");
    }
    const drained = await jobs["notify.drain"]!(null);
    expect(drained).toHaveProperty("processed");
  });
});
