import { afterAll, describe, expect, it } from "vitest";
import { MockPush, MockWhatsApp } from "../../src/channels/mock";
import { DEFAULT_CONFIG } from "../../src/config";
import { Notifier, queueNotification, type SendInput } from "../../src/service";
import { zoned } from "../../src/time";
import { clock, closeAll, owner, person, plan, rows, service } from "./world";

// The per-plan cap's count, read from the real notifications table (plan/12 1.7).
const TZ = "Africa/Nairobi";
const at = (hhmm: string, date = "2027-02-05") => zoned(date, hhmm, TZ);

afterAll(closeAll);

function notifier(start: Date) {
  const c = clock(start);
  const n = new Notifier({ db: service(), push: new MockPush(), whatsapp: new MockWhatsApp(), clock: c.now, config: DEFAULT_CONFIG });
  return { n, c };
}
const queue = (input: SendInput, now: Date) => service().service(null, (tx) => queueNotification(tx, input, now));

/** A capped message this person already had for `planId`, in the given state. */
async function earlier(userId: string, planId: string, type: string, state: string, channel: string | null = "push"): Promise<void> {
  const when = at("10:00");
  await owner()`insert into public.notifications (user_id, type, payload, state, channel, class, sent_at, created_at, updated_at)
                values (${userId}, ${type}, ${owner().json({ planId })}, ${state}, ${channel}, 'plan', ${state === "sent" ? when : null}, ${when}, ${when})`;
}

async function friendAndPlan() {
  const amani = await person("Amani");
  const otieno = await person("Otieno");
  const p = await plan(amani, { start: at("20:00", "2027-02-10"), members: [{ person: otieno }], placeName: "Saffron Yard" });
  return { amani, otieno, p };
}

const decided = async (userId: string, planId: string, type: string) => {
  const { n } = notifier(at("14:00"));
  const known = new Set((await rows(userId)).map((r) => r.id));
  await queue({ userId, type, payload: { planId, when: "day_before" } }, at("13:59"));
  await n.drain(100, { userId });
  return (await rows(userId)).find((r) => !known.has(r.id))!;
};

describe("the per-plan cap, counted from the notifications table", () => {
  it("a friend who had It's on and a reminder is held on the next reminder, as limit", async () => {
    const { otieno, p } = await friendAndPlan();
    await earlier(otieno.id, p.id, "plan_locked", "sent");
    await earlier(otieno.id, p.id, "plan_reminder", "delivered");
    expect(await decided(otieno.id, p.id, "plan_reminder")).toMatchObject({ state: "suppressed", suppressionReason: "limit" });
  });

  it("a place change is the third message; after it the next one is held", async () => {
    const { otieno, p } = await friendAndPlan();
    await earlier(otieno.id, p.id, "plan_locked", "sent");
    await earlier(otieno.id, p.id, "plan_reminder", "sent");
    expect(await decided(otieno.id, p.id, "plan_place_changed")).toMatchObject({ state: "sent", channel: "push" });
    expect(await decided(otieno.id, p.id, "plan_reminder")).toMatchObject({ state: "suppressed", suppressionReason: "limit" });
  });

  it("another plan's messages and another person's do not count", async () => {
    const { amani, otieno, p } = await friendAndPlan();
    const other = await plan(amani, { start: at("20:00", "2027-02-11"), members: [{ person: otieno }] });
    await earlier(otieno.id, other.id, "plan_locked", "sent");
    await earlier(otieno.id, other.id, "plan_reminder", "sent");
    await earlier(amani.id, p.id, "plan_locked", "sent");
    await earlier(amani.id, p.id, "plan_reminder", "sent");
    expect(await decided(otieno.id, p.id, "plan_reminder")).toMatchObject({ state: "sent" });
  });

  it("failed and suppressed rows do not use up the cap", async () => {
    const { otieno, p } = await friendAndPlan();
    await earlier(otieno.id, p.id, "plan_locked", "sent");
    await earlier(otieno.id, p.id, "plan_reminder", "failed", null);
    await earlier(otieno.id, p.id, "plan_reminder", "suppressed", "in_app");
    expect(await decided(otieno.id, p.id, "plan_reminder")).toMatchObject({ state: "sent" });
  });

  it("the organiser is held on the sixth capped message before the table time", async () => {
    const { amani, p } = await friendAndPlan();
    for (const t of ["plan_lock_prompt", "plan_lock_prompt", "plan_place_changed", "plan_rsvp_prompt", "plan_first_reply"]) {
      await earlier(amani.id, p.id, t, "sent");
    }
    expect(await decided(amani.id, p.id, "plan_place_changed")).toMatchObject({ state: "suppressed", suppressionReason: "limit" });
  });

  it("a lost table is never held by the cap", async () => {
    const { amani, otieno, p } = await friendAndPlan();
    for (const who of [amani, otieno]) {
      for (const t of ["plan_locked", "plan_reminder", "plan_place_changed"]) await earlier(who.id, p.id, t, "sent");
    }
    expect(await decided(amani.id, p.id, "plan_table_lost")).toMatchObject({ state: "sent" });
    expect(await decided(otieno.id, p.id, "plan_table_lost")).toMatchObject({ state: "sent" });
  });

  it("an in-app type (the walk-in offer) is kept in Activity, never sent, and takes no organiser slot", async () => {
    const { amani, p } = await friendAndPlan();
    for (const t of ["plan_lock_prompt", "plan_lock_prompt", "plan_place_changed", "plan_rsvp_prompt"]) await earlier(amani.id, p.id, t, "sent");
    expect(await decided(amani.id, p.id, "plan_walkin_offer")).toMatchObject({ state: "suppressed", channel: "in_app", suppressionReason: "no_channel" });
    // Four capped messages and one in-app row: the fifth capped message still goes out.
    expect(await decided(amani.id, p.id, "plan_place_changed")).toMatchObject({ state: "sent", channel: "push" });
  });

  it("the first friend's reply counts for the organiser", async () => {
    const { amani, p } = await friendAndPlan();
    for (const t of ["plan_lock_prompt", "plan_place_changed", "plan_rsvp_prompt", "plan_reminder"]) await earlier(amani.id, p.id, t, "sent");
    expect(await decided(amani.id, p.id, "plan_first_reply")).toMatchObject({ state: "sent" });
    expect(await decided(amani.id, p.id, "plan_first_reply")).toMatchObject({ state: "suppressed", suppressionReason: "limit" });
  });
});
