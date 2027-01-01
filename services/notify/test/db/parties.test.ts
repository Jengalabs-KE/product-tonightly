import { afterAll, describe, expect, it } from "vitest";
import { listActivity } from "../../src/api";
import { MockPush, MockWhatsApp } from "../../src/channels/mock";
import { DEFAULT_CONFIG } from "../../src/config";
import { Notifier } from "../../src/service";
import { zoned } from "../../src/time";
import { closeAll, owner, pastSend, person, plan, rows, service, type Person, type PersonOptions } from "./world";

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

// pxparty1-fix1: what each kind of guest gets, for a call-off and for a no after they were let in. The host's words
// on the phone rest on this table (.handover/pxparty1-fix1.md).
type Kind = { o?: PersonOptions; off?: string; busy?: boolean; block?: boolean };
const KINDS: [string, Kind, { sent: number; line: number }][] = [
  ["the app and notices on", {}, { sent: 1, line: 1 }],
  ["this notice off", { off: "own" }, { sent: 0, line: 1 }],
  ["all notices off", { off: "all" }, { sent: 0, line: 1 }],
  ["an account, no app", { o: { devices: 0 } }, { sent: 0, line: 1 }],
  ["an app, never a yes to notices", { o: { notifications: null } }, { sent: 0, line: 1 }],
  ["three plan notices that day already", { busy: true }, { sent: 0, line: 1 }],
  ["answered on the web", { o: { kind: "guest", devices: 0, notifications: null } }, { sent: 0, line: 1 }],
  ["across a block with the host", { block: true }, { sent: 0, line: 0 }],
];
// pxparty1-fix2: the third is a call-off for a guest who was let in, then told no, and never got that no.
const NEWS = [["party_cancelled", "cancelled", "let_in", {}], ["party_declined", "gathering", "refused", { wasLetIn: true }], ["party_cancelled", "cancelled", "refused", { noNotSent: true }]] as const;
const turnOff = (p: Person, type: string) => owner()`insert into public.notification_prefs (user_id, type, push, whatsapp) values (${p.id}, ${type}, false, false)`;
const linesOf = async (p: Person, now = at("15:00")) => (await listActivity(service(), p.id, { limit: 30, now })).items.map((i) => i.type).filter((t) => t.startsWith("party_"));

describe.each(NEWS)("%s, party %s, guest %s, for each kind of guest", (type, status, standing, extra) => {
  it.each(KINDS)("%s", async (_name, k, want) => {
    const host = await person("Zawadi");
    const guest = await person("Otieno", k.o);
    const p = await party(host, status);
    await answer(p.id, guest, "going", standing);
    if (k.off) await turnOff(guest, k.off === "own" ? type : "all");
    if (k.busy) for (const t of ["09:30", "10:30", "11:30"]) await pastSend(guest.id, "plan_locked", "plan", at(t));
    if (k.block) await owner()`insert into public.blocks (blocker_id, blocked_id) values (${guest.id}, ${host.id})`;
    await queue(guest, type, { planId: p.id, ...extra });
    expect((await drained(guest)).sent).toHaveLength(want.sent);
    expect(await linesOf(guest)).toEqual(want.line ? [type] : []);
  });

  it("quiet hours: nothing at night, the notice in the morning", async () => {
    const guest = await person("Otieno");
    const p = await party(await person("Zawadi"), status);
    await answer(p.id, guest, "going", standing);
    await owner()`insert into public.notifications (user_id, type, payload, created_at) values (${guest.id}, ${type}, ${owner().json({ planId: p.id, ...extra })}, ${at("23:30")})`;
    const push = new MockPush();
    const run = (now: Date) => new Notifier({ db: service(), push, whatsapp: new MockWhatsApp(), clock: () => now, config: DEFAULT_CONFIG }).drain(100, { userId: guest.id });
    await run(at("23:31"));
    expect([push.sent.length, await linesOf(guest, at("23:32"))]).toEqual([0, []]);
    await run(at("09:05", "2027-02-06"));
    expect([push.sent.length, await linesOf(guest, at("09:06", "2027-02-06"))]).toEqual([1, [type]]);
  });
});

it("a no that waits for the morning is dropped when the party is called off, and the call-off goes in its place", async () => {
  const guest = await person("Otieno");
  const p = await party(await person("Zawadi"));
  await answer(p.id, guest, "going", "refused");
  const add = (type: string, payload: Record<string, unknown>, when: Date) =>
    owner()`insert into public.notifications (user_id, type, payload, created_at) values (${guest.id}, ${type}, ${owner().json({ planId: p.id, ...payload } as never)}, ${when})`;
  const push = new MockPush();
  const run = (now: Date) => new Notifier({ db: service(), push, whatsapp: new MockWhatsApp(), clock: () => now, config: DEFAULT_CONFIG }).drain(100, { userId: guest.id });
  await add("party_declined", { wasLetIn: true }, at("23:30"));
  await run(at("23:31"));
  await owner()`update public.plans set status = 'cancelled' where id = ${p.id}`;
  await add("party_cancelled", { noNotSent: true }, at("23:40"));
  await run(at("23:41"));
  expect(push.sent).toEqual([]);
  await run(at("09:05", "2027-02-06"));
  expect(push.sent.map((m) => (m as unknown as { title: string }).title)).toEqual(["Party called off"]);
  expect(await linesOf(guest, at("09:06", "2027-02-06"))).toEqual(["party_cancelled"]);
});

describe("a line that stays though the notice is off", () => {
  it("is not kept for a no to somebody who was never let in, or for any other party notice", async () => {
    const host = await person("Zawadi");
    for (const [type, standing] of [["party_declined", "refused"], ["party_accepted", "let_in"], ["party_updated", "let_in"], ["party_message", "let_in"]] as const) {
      const guest = await person("Otieno");
      const p = await party(host);
      await answer(p.id, guest, "going", standing);
      await turnOff(guest, type);
      await queue(guest, type, { planId: p.id });
      await drained(guest);
      expect(await linesOf(guest), type).toEqual([]);
    }
  });

  it.each(["host", "guest"])("goes when the %s blocks the other later", async (by) => {
    const host = await person("Zawadi");
    const guest = await person("Otieno");
    const p = await party(host, "cancelled");
    await answer(p.id, guest, "going", "let_in");
    await turnOff(guest, "all");
    await queue(guest, "party_cancelled", { planId: p.id });
    await drained(guest);
    expect(await linesOf(guest)).toEqual(["party_cancelled"]);
    const [a, b] = by === "host" ? [host, guest] : [guest, host];
    await owner()`insert into public.blocks (blocker_id, blocked_id) values (${a.id}, ${b.id})`;
    expect(await linesOf(guest)).toEqual([]);
  });
});
