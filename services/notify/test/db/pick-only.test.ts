import { randomUUID } from "node:crypto";
import { afterAll, describe, expect, it } from "vitest";
import { MockPush, MockWhatsApp } from "../../src/channels/mock";
import { DEFAULT_CONFIG } from "../../src/config";
import { Notifier, queueNotification } from "../../src/service";
import { zoned } from "../../src/time";
import { clock, closeAll, owner, person, place, plan, rows, service } from "./world";

// The words follow what the plan lets this person do, read from the real plan row. Made-up people.
const at = (hhmm: string, date = "2027-02-05") => zoned(date, hhmm, "Africa/Nairobi");

afterAll(closeAll);

/** A plan with two places; `loop` is the group loop, where mode decides who may add places. */
async function letIn(o: { loop: boolean; mode: "simple" | "open"; suggestAnother?: boolean; shape?: string; organiser?: boolean }) {
  const amani = await person("Amani");
  const otieno = await person("Otieno");
  const p = await plan(amani, { start: at("20:00", "2027-02-10"), members: [{ person: otieno }], placeName: "Saffron Yard" });
  await owner()`insert into public.pitches (id, plan_id, place_id, pitched_by) values (${randomUUID()}, ${p.id}, ${await place("Hornbill Taproom")}, ${amani.id})`;
  const settings = { ...(o.loop ? { loop: "v2" } : {}), ...(o.suggestAnother ? { suggest_another: true } : {}) };
  await owner()`update public.plans set mode = ${o.mode}, shape = ${o.shape ?? "pick_place"}, settings = ${owner().json(settings)} where id = ${p.id}`;
  const who = o.organiser ? amani : otieno;
  const c = clock(at("14:00"));
  const n = new Notifier({ db: service(), push: new MockPush(), whatsapp: new MockWhatsApp(), clock: c.now, config: DEFAULT_CONFIG });
  await service().service(null, (tx) => queueNotification(tx, { userId: who.id, type: "plan_join_approved", payload: { planId: p.id } }, at("13:59")));
  await n.drain(100, { userId: who.id });
  const [row] = await rows(who.id);
  const [saved] = await owner()<{ body: string }[]>`select content ->> 'body' as body from public.notifications where id = ${row!.id}`;
  return saved!.body;
}

const PITCH = "You're in the dinner plan. Pitch a spot or vote.";
const PICK = "You're in the dinner plan. Pick the place that works for you.";

describe("what a friend is told to do", () => {
  it("Simply decide: pick", async () => {
    expect(await letIn({ loop: true, mode: "simple" })).toBe(PICK);
  });
  it("the full vote, a plan that takes one suggestion, and the older flow: pitch", async () => {
    expect(await letIn({ loop: true, mode: "open" })).toBe(PITCH);
    expect(await letIn({ loop: true, mode: "simple", suggestAnother: true })).toBe(PITCH);
    expect(await letIn({ loop: false, mode: "simple" })).toBe(PITCH);
  });
  it("the organiser can always add", async () => {
    expect(await letIn({ loop: true, mode: "simple", organiser: true })).toBe(PITCH);
  });
});
