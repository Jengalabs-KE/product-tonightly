/**
 * pf35e2: the words about a plan match what that plan lets the reader do. On a Simply decide plan
 * friends pick one of the organiser's places: they add none and cast no vote.
 * Needs the database. Every name and place here is made up.
 */
import { afterAll, describe, expect, it } from "vitest";
import { MockPush, MockWhatsApp } from "../../src/channels/mock";
import { DEFAULT_CONFIG } from "../../src/config";
import { Notifier } from "../../src/service";
import { zoned } from "../../src/time";
import { clock, closeAll, owner, person, plan, rows, service } from "./world";

const at = (hhmm: string, date = "2027-02-05") => zoned(date, hhmm, "Africa/Nairobi");

afterAll(closeAll);

interface Shape {
  mode?: "simple" | "open";
  shape?: string;
  settings?: Record<string, unknown>;
  coOrganiser?: boolean;
  noPlaces?: boolean;
}

/** The words one friend is sent for one message about a plan of this shape, still open. */
async function words(type: string, o: Shape, payload: Record<string, unknown> = {}): Promise<string> {
  const amani = await person("Amani");
  const otieno = await person("Otieno");
  const p = await plan(amani, { start: at("20:00", "2027-02-06"), members: [{ person: otieno }], status: "voting", deadline: o.shape === "rsvp" ? undefined : at("18:00") });
  await owner()`update public.plans set mode = ${o.mode ?? "simple"}, shape = ${o.shape ?? "pick_place"},
                  settings = ${owner().json((o.settings ?? { loop: "v2" }) as never)}, co_organiser_id = ${o.coOrganiser ? otieno.id : null}
                where id = ${p.id}`;
  if (o.noPlaces) await owner()`update public.pitches set status = 'withdrawn' where plan_id = ${p.id}`;
  const c = clock(at("14:00"));
  const n = new Notifier({ db: service(), push: new MockPush(), whatsapp: new MockWhatsApp(), clock: c.now, config: DEFAULT_CONFIG });
  await owner()`insert into public.notifications (user_id, type, payload, created_at)
                values (${otieno.id}, ${type}, ${owner().json({ planId: p.id, ...payload } as never)}, ${at("13:59")})`;
  await n.drain(100, { userId: otieno.id });
  const [row] = await rows(otieno.id);
  return row!.content!.body;
}

describe("let in after asking to join", () => {
  it("Simply decide: pick, with no pitch and no vote", async () => {
    expect(await words("plan_join_approved", {})).toBe("You're in the dinner plan. Pick the place that works for you.");
  });
  it("Simply decide with no place yet: nothing to pick", async () => {
    expect(await words("plan_join_approved", { noPlaces: true })).toBe("You're in the dinner plan. See the plan.");
  });
  it("Simply decide with 'suggest another': pitch or pick", async () => {
    expect(await words("plan_join_approved", { settings: { loop: "v2", suggest_another: true } })).toBe("You're in the dinner plan. Pitch a spot or pick one.");
  });
  it("one-place and 'I decide' plans: see the plan", async () => {
    const line = "You're in the dinner plan. See the plan.";
    expect(await words("plan_join_approved", { shape: "rsvp", mode: "open" })).toBe(line);
    expect(await words("plan_join_approved", { settings: { loop: "v2", i_decide: {} } })).toBe(line);
  });
  it("a full vote and an older-flow plan read as before", async () => {
    const line = "You're in the dinner plan. Pitch a spot or vote.";
    expect(await words("plan_join_approved", { mode: "open" })).toBe(line);
    // An older-flow plan reads `simple` (the column's default) but friends pitch and vote there.
    expect(await words("plan_join_approved", { settings: {} })).toBe(line);
  });
});

describe("opened again", () => {
  it("Simply decide: pick, with no pitch and no vote", async () => {
    expect(await words("plan_reopened", {})).toBe("Amani opened the plan again. Pick the place that works for you before 6pm.");
  });
  it("a full vote reads as before", async () => {
    expect(await words("plan_reopened", { mode: "open" })).toBe("Amani opened the plan again. Pitch and vote before 6pm.");
  });
});

describe("a queued reminder while the plan has no place", () => {
  const missing = { missing: ["pitch"] };
  it("Simply decide: a friend is not asked to pitch", async () => {
    expect(await words("plan_nudge", {}, missing)).toBe("No places for dinner yet. The organiser adds them.");
  });
  it("the co-organiser, who may add one, still is", async () => {
    expect(await words("plan_nudge", { coOrganiser: true }, missing)).toBe("Pitch a place for dinner. Polls close at 6pm.");
  });
});
