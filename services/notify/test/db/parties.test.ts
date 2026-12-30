import { afterAll, describe, expect, it } from "vitest";
import { listActivity } from "../../src/api";
import { MockPush, MockWhatsApp } from "../../src/channels/mock";
import { DEFAULT_CONFIG } from "../../src/config";
import { Notifier } from "../../src/service";
import { zoned } from "../../src/time";
import { closeAll, owner, person, plan, rows, service, type Person } from "./world";

// Party notices on the real tables: a guest is a row in party_rsvps, never a plan member.
const at = (hhmm: string, date = "2027-02-05") => zoned(date, hhmm, "Africa/Nairobi");
let n = 0;
/** Each a second after the one before, so the last row is the last one queued. */
const queue = (p: Person, type: string, payload: Record<string, unknown>) =>
  owner()`insert into public.notifications (user_id, type, payload, created_at) values (${p.id}, ${type}, ${owner().json(payload as never)}, ${new Date(at("13:30").getTime() + ++n * 1000)})`;
const party = (host: Person, status = "gathering") => plan(host, { kind: "party", start: at("20:00", "2027-02-06"), status });
const answer = (planId: string, p: Person, a: "going" | "maybe" | "cant", s: "waiting" | "let_in" | "refused") =>
  owner()`insert into public.party_rsvps (plan_id, user_id, answer, accepted, declined, answers)
          values (${planId}, ${p.id}, ${a}, ${s === "let_in"}, ${s === "refused"}, ${owner().json({ "Any allergies?": "Peanuts" })})
          on conflict (plan_id, user_id) do update set answer = excluded.answer, accepted = excluded.accepted, declined = excluded.declined`;
async function drained(p: Person) {
  const push = new MockPush();
  await new Notifier({ db: service(), push, whatsapp: new MockWhatsApp(), clock: () => at("14:00"), config: DEFAULT_CONFIG }).drain(100, { userId: p.id });
  return { sent: push.sent, row: (await rows(p.id)).at(-1)! };
}

afterAll(closeAll);

describe("party notices reach the people they are for", () => {
  it.each([
    ["party_accepted", "going", "let_in"], ["party_accepted", "maybe", "let_in"], ["party_declined", "going", "refused"],
    ["party_updated", "maybe", "waiting"], ["party_message", "maybe", "let_in"],
  ] as const)("%s to a guest who said %s and is %s", async (type, a, s) => {
    const host = await person("Zawadi");
    const guest = await person("Otieno");
    const p = await party(host);
    await answer(p.id, guest, a, s);
    await queue(guest, type, { planId: p.id });
    const { sent, row } = await drained(guest);
    expect(row).toMatchObject({ state: "sent", channel: "push", content: { url: `tonightly://party/${p.id}` } });
    expect(sent).toHaveLength(1);
    expect(JSON.stringify(sent)).not.toContain("Peanuts");
  });

  it("called off: a guest let in, one who waits and one who said maybe hear it; one refused or who can't come does not", async () => {
    const host = await person("Zawadi");
    const p = await party(host, "cancelled");
    for (const [a, s, heard] of [["going", "let_in", 1], ["going", "waiting", 1], ["maybe", "waiting", 1], ["going", "refused", 0], ["cant", "let_in", 0]] as const) {
      const guest = await person("Otieno");
      await answer(p.id, guest, a, s);
      await queue(guest, "party_cancelled", { planId: p.id });
      expect((await drained(guest)).sent.length, `${a} ${s}`).toBe(heard);
    }
  });

  it("the host hears that somebody wants to come, unless they have been decided on, took it back or left meanwhile", async () => {
    const host = await person("Zawadi");
    const guest = await person("Otieno");
    const p = await party(host);
    const ask = async (type = "party_join_request") => {
      await queue(host, type, { planId: p.id, userId: guest.id });
      return (await drained(host)).row;
    };
    await answer(p.id, guest, "going", "waiting");
    expect(await ask()).toMatchObject({ state: "sent", content: { body: "Otieno wants to come to Zawadi turns 21. Let them in?" } });
    await answer(p.id, guest, "going", "let_in");
    expect(await ask()).toMatchObject({ state: "suppressed", suppressionReason: "stale" });
    expect(await ask("party_rsvp")).toMatchObject({ state: "sent" });
    await answer(p.id, guest, "cant", "waiting");
    expect(await ask()).toMatchObject({ state: "suppressed", suppressionReason: "stale" });
    await owner()`delete from public.party_rsvps where plan_id = ${p.id}`;
    expect(await ask("party_rsvp")).toMatchObject({ state: "suppressed", suppressionReason: "stale" });
  });

  it("let in, then refused before it went out: the older news is not sent", async () => {
    const guest = await person("Otieno");
    const p = await party(await person("Zawadi"));
    await answer(p.id, guest, "going", "refused");
    await queue(guest, "party_accepted", { planId: p.id });
    expect((await drained(guest)).sent).toEqual([]);
  });

  it.each(["host", "guest"])("a block the %s made: nothing about the party is sent either way, and what was sent leaves Activity", async (by) => {
    const host = await person("Zawadi");
    const guest = await person("Otieno");
    const p = await party(host);
    await answer(p.id, guest, "going", "let_in");
    await queue(guest, "party_accepted", { planId: p.id });
    await queue(host, "party_rsvp", { planId: p.id, userId: guest.id });
    await drained(guest);
    await drained(host);
    const seen = async (x: Person) => (await listActivity(service(), x.id, { limit: 30, now: at("15:00") })).items.length;
    expect([await seen(guest), await seen(host)]).toEqual([1, 1]);
    const [a, b] = by === "host" ? [host, guest] : [guest, host];
    await owner()`insert into public.blocks (blocker_id, blocked_id) values (${a.id}, ${b.id})`;
    expect([await seen(guest), await seen(host)]).toEqual([0, 0]);
    // The rows are still there here (the block route takes the answer away too), so this is the notice's own rule.
    await queue(guest, "party_message", { planId: p.id });
    await queue(host, "party_join_request", { planId: p.id, userId: guest.id });
    expect((await drained(guest)).sent).toEqual([]);
    expect((await drained(host)).sent).toEqual([]);
  });
});
