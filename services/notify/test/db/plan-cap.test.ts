import { afterAll, describe, expect, it } from "vitest";
import { MockPush, MockWhatsApp } from "../../src/channels/mock";
import { DEFAULT_CONFIG } from "../../src/config";
import { Notifier, queueNotification, type SendInput } from "../../src/service";
import { zoned } from "../../src/time";
import { clock, closeAll, owner, person, plan, rows, service } from "./world";

// The per-plan cap's count, read from the real notifications table (plan/12 1.7).
// "Today" is Friday 5 Feb 2027; the plan is on the 10th. Earlier rows are spread over the days before
// (see `earlier`), so the 3-a-day plan limit never decides these cases: the cap does, and each test
// asserts the reason text, not only `limit`.
const TZ = "Africa/Nairobi";
const at = (hhmm: string, date = "2027-02-05") => zoned(date, hhmm, TZ);
const DAYS = ["2027-01-30", "2027-01-31", "2027-02-01", "2027-02-02", "2027-02-03", "2027-02-04"];

const FRIEND_HELD = (n: number) => `already ${n} messages about this plan`;
const ORGANISER_HELD = (n: number) => `already ${n} messages about this plan for the organiser`;

afterAll(closeAll);

function notifier(start: Date) {
  const c = clock(start);
  const n = new Notifier({ db: service(), push: new MockPush(), whatsapp: new MockWhatsApp(), clock: c.now, config: DEFAULT_CONFIG });
  return { n, c };
}
const queue = (input: SendInput, now: Date) => service().service(null, (tx) => queueNotification(tx, input, now));

let spreadFrom = 0;
/**
 * A capped message this person already had for `planId`, in the given state. By default it is put on
 * its own earlier day (one a day, round the list of DAYS), so no day holds three of them. Pass `today`
 * to put it at 10:00 today, which is what the daily-limit case needs.
 */
async function earlier(
  userId: string,
  planId: string,
  type: string,
  state: string,
  o: { channel?: string | null; today?: boolean; reason?: string } = {},
): Promise<void> {
  const channel = o.channel === undefined ? "push" : o.channel;
  const when = o.today ? at("10:00") : at("10:00", DAYS[spreadFrom++ % DAYS.length]!);
  const sentAt = state === "sent" || state === "delivered" ? when : null;
  const reason = state === "suppressed" ? (o.reason ?? "limit") : null;
  await owner()`insert into public.notifications (user_id, type, payload, state, channel, class, suppression_reason, sent_at, created_at, updated_at)
                values (${userId}, ${type}, ${owner().json({ planId })}, ${state}, ${channel}, 'plan', ${reason}, ${sentAt}, ${when}, ${when})`;
}

async function friendAndPlan() {
  spreadFrom = 0;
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
  it("a friend who had It's on and a reminder is held on the next reminder, with the cap's reason", async () => {
    const { otieno, p } = await friendAndPlan();
    await earlier(otieno.id, p.id, "plan_locked", "sent");
    await earlier(otieno.id, p.id, "plan_reminder", "delivered");
    expect(await decided(otieno.id, p.id, "plan_reminder")).toMatchObject({ state: "suppressed", suppressionReason: "limit", lastError: FRIEND_HELD(2) });
  });

  it("a place change is the third message; after it the next one is held, with the cap's reason", async () => {
    const { otieno, p } = await friendAndPlan();
    await earlier(otieno.id, p.id, "plan_locked", "sent");
    await earlier(otieno.id, p.id, "plan_reminder", "sent");
    expect(await decided(otieno.id, p.id, "plan_place_changed")).toMatchObject({ state: "sent", channel: "push" });
    expect(await decided(otieno.id, p.id, "plan_reminder")).toMatchObject({ state: "suppressed", suppressionReason: "limit", lastError: FRIEND_HELD(3) });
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
    await earlier(otieno.id, p.id, "plan_reminder", "failed", { channel: null });
    await earlier(otieno.id, p.id, "plan_reminder", "suppressed", { channel: "in_app", reason: "no_channel" });
    await earlier(otieno.id, p.id, "plan_reminder", "suppressed", { reason: "limit" });
    // Only the sent "It's on" counts: one of two, so the reminder goes out ...
    expect(await decided(otieno.id, p.id, "plan_reminder")).toMatchObject({ state: "sent", channel: "push" });
    // ... and now two count, so another one is held by the cap.
    expect(await decided(otieno.id, p.id, "plan_reminder")).toMatchObject({ state: "suppressed", lastError: FRIEND_HELD(2) });
  });

  it("the organiser's fifth capped message goes out; the sixth is held, with the cap's reason", async () => {
    const { amani, p } = await friendAndPlan();
    for (const t of ["plan_lock_prompt", "plan_lock_prompt", "plan_place_changed", "plan_rsvp_prompt"]) await earlier(amani.id, p.id, t, "sent");
    // Four so far, spread over earlier days: the fifth is let through.
    expect(await decided(amani.id, p.id, "plan_place_changed")).toMatchObject({ state: "sent", channel: "push" });
    // Five now (one of them today): the sixth is held by the cap, not by the daily limit.
    expect(await decided(amani.id, p.id, "plan_rsvp_prompt")).toMatchObject({ state: "suppressed", suppressionReason: "limit", lastError: ORGANISER_HELD(5) });
  });

  it("five earlier capped messages already hold the organiser's next one", async () => {
    const { amani, p } = await friendAndPlan();
    for (const t of ["plan_lock_prompt", "plan_lock_prompt", "plan_place_changed", "plan_rsvp_prompt", "plan_first_reply"]) {
      await earlier(amani.id, p.id, t, "sent");
    }
    expect(await decided(amani.id, p.id, "plan_place_changed")).toMatchObject({ state: "suppressed", suppressionReason: "limit", lastError: ORGANISER_HELD(5) });
  });

  it("the first friend's reply counts for the organiser: with four earlier it is the fifth, and the next is held", async () => {
    const { amani, p } = await friendAndPlan();
    for (const t of ["plan_lock_prompt", "plan_place_changed", "plan_rsvp_prompt", "plan_reminder"]) await earlier(amani.id, p.id, t, "sent");
    expect(await decided(amani.id, p.id, "plan_first_reply")).toMatchObject({ state: "sent", channel: "push" });
    expect(await decided(amani.id, p.id, "plan_place_changed")).toMatchObject({ state: "suppressed", suppressionReason: "limit", lastError: ORGANISER_HELD(5) });
  });

  it("without the first reply the same organiser still has a slot (so the reply is what filled it)", async () => {
    const { amani, p } = await friendAndPlan();
    for (const t of ["plan_lock_prompt", "plan_place_changed", "plan_rsvp_prompt", "plan_reminder"]) await earlier(amani.id, p.id, t, "sent");
    expect(await decided(amani.id, p.id, "plan_place_changed")).toMatchObject({ state: "sent", channel: "push" });
  });

  it("a lost table is never held by the cap or by the daily limit", async () => {
    const { amani, otieno, p } = await friendAndPlan();
    // Three capped messages sent today to each: the 3-a-day plan limit would hold anything else.
    for (const who of [amani, otieno]) {
      for (const t of ["plan_locked", "plan_reminder", "plan_place_changed"]) await earlier(who.id, p.id, t, "sent", { today: true });
    }
    expect(await decided(amani.id, p.id, "plan_table_lost")).toMatchObject({ state: "sent", channel: "push" });
    expect(await decided(otieno.id, p.id, "plan_table_lost")).toMatchObject({ state: "sent", channel: "push" });
    // The daily limit still holds a message that is not one of the four.
    expect(await decided(otieno.id, p.id, "plan_place_changed")).toMatchObject({ state: "suppressed", suppressionReason: "limit", lastError: "already 4 plan messages today" });
  });

  it("an in-app type (the walk-in offer) is kept in Activity, never sent, and takes no organiser slot", async () => {
    const { amani, p } = await friendAndPlan();
    for (const t of ["plan_lock_prompt", "plan_lock_prompt", "plan_place_changed", "plan_rsvp_prompt"]) await earlier(amani.id, p.id, t, "sent");
    expect(await decided(amani.id, p.id, "plan_walkin_offer")).toMatchObject({ state: "suppressed", channel: "in_app", suppressionReason: "no_channel" });
    // Four capped messages and one in-app row: the fifth capped message still goes out.
    expect(await decided(amani.id, p.id, "plan_place_changed")).toMatchObject({ state: "sent", channel: "push" });
  });
});
