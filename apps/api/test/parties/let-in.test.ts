/**
 * pxparty1: a host lets a guest in or says no, guests are told, and the address of a private home goes to
 * nobody else. The host's list and decisions (two phones, a guest who changed the answer or left), every
 * notice as it is really worded, calling a party off, and every route that could carry the address.
 */
import { routes, type RouteDef } from "@tonightly/contracts";
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { notifyJobHandlers } from "../../src/modules/system/notify";
import { MockPush } from "../../src/modules/whatsapp/notify-lib";
import { caller, expectApiError, seedPlaces, signIn, testEnv, type TestEnv } from "../helpers";

let env: TestEnv;
beforeAll(async () => {
  env = await testEnv({ parties: true });
});
afterAll(async () => env.close());

const STREET = "Hibiscus Court";
const ADDRESS = `House 14, ${STREET}, gate code 4411 (made up)`;
const QUESTION = "Any food allergies?";
type Who = Awaited<ReturnType<typeof signIn>>;

function when(days = 3) {
  const d = new Date(Date.now() + days * 86_400_000).toISOString().slice(0, 10);
  const start = `${d}T16:30:00.000Z`;
  return { planDate: d, window: { start, end: new Date(Date.parse(start) + 6 * 3600_000).toISOString() } };
}
async function party(over: Record<string, unknown> = {}) {
  const h = await signIn(env);
  const v = await h.client.call("createParty", {
    body: { title: "Test birthday", type: "birthday", ...when(), address: ADDRESS, questions: [QUESTION], plusOnesAllowed: 2, approvalNeeded: true, ...over } as never,
  });
  return { h, planId: v.party.planId, code: v.host!.linkCode };
}
async function guest(p: { planId: string; code: string }, name: string, answer: "going" | "maybe" | "cant" = "going", said = "Peanuts", plusOnes = 0) {
  const g = await signIn(env, { guest: name });
  await g.client.call("rsvpParty", { params: { planId: p.planId }, body: { linkCode: p.code, answer, plusOnes, answers: { [QUESTION]: said } } });
  return g;
}
const list = (h: Who, planId: string) => h.client.call("listPartyGuests", { params: { planId } });
const decide = (h: Who, planId: string, userId: string, accept: boolean, was?: "waiting" | "let_in" | "refused") =>
  h.client.call("decidePartyGuest", { params: { planId, userId }, body: { accept, ...(was ? { was } : {}) } });
const address = async (g: Who, planId: string) => (await g.client.call("getMyParty", { params: { planId } })).address;
const block = (a: Who, b: Who) => env.admin.sql`insert into public.blocks (blocker_id, blocked_id) values (${a.userId}, ${b.userId})`;
const notes = async (userId: string) => (await env.admin.sql<{ type: string }[]>`select type from public.notifications where user_id = ${userId} order by created_at, id`).map((r) => r.type);
async function coHost(planId: string) {
  const co = await signIn(env);
  await env.admin.sql`insert into public.plan_members (plan_id, user_id, role, state) values (${planId}, ${co.userId}, 'cohost', 'in')`;
  return co;
}

describe("the host's guest list", () => {
  it("has each guest's name, answer, plus-ones and answers, first answered first, for the hosts alone", async () => {
    const p = await party();
    const a = await guest(p, "Otieno", "going", "Peanuts", 2);
    const b = await guest(p, "Grace", "maybe", "None");
    const l = await list(p.h, p.planId);
    expect(l.guests.map((g) => [g.firstName, g.answer, g.plusOnes, g.answers[QUESTION], g.accepted, g.declined])).toEqual([
      ["Otieno", "going", 2, "Peanuts", false, false], ["Grace", "maybe", 0, "None", false, false]]);
    expect(l.counts.waiting).toBe(2);
    await decide(p.h, p.planId, a.userId, true);
    // Let in, waiting, or a stranger with the link: none of them reads it, or decides.
    for (const who of [a, b, await signIn(env)]) {
      await expectApiError(list(who, p.planId), 404);
      await expectApiError(decide(who, p.planId, b.userId, true), 404);
    }
  });

  it("leaves out somebody across a block and somebody who deleted their account, and their numbers", async () => {
    const p = await party({ approvalNeeded: false });
    const co = await coHost(p.planId);
    const [blocked, blocks, gone, coBlocked, stays] = [await guest(p, "Blessing"), await guest(p, "Cherono"), await guest(p, "Daudi"), await guest(p, "Ekiru"), await guest(p, "Fatuma")];
    await block(p.h, blocked);
    await block(blocks, p.h);
    await block(co, coBlocked);
    await env.admin.sql`update public.users set deleted_at = now() where id = ${gone.userId}`;
    for (const [who, names] of [[p.h, ["Ekiru", "Fatuma"]], [co, ["Fatuma"]]] as const) {
      const l = await list(who, p.planId);
      expect(l.guests.map((g) => g.firstName)).toEqual(names);
      expect(l.counts.going).toBe(names.length);
      expect((await who.client.call("getMyParty", { params: { planId: p.planId } })).host!.counts).toEqual(l.counts);
    }
    // Nor does deciding on one of them say their name back.
    for (const g of [blocked, blocks, gone]) {
      const r = await p.h.raw("POST", `/parties/${p.planId}/guests/${g.userId}/decision`, { accept: false });
      expect([r.status, await r.text()]).toEqual([404, expect.not.stringMatching(/Blessing|Cherono|Daudi|Peanuts/)]);
    }
    await expectApiError(decide(co, p.planId, coBlocked.userId, true), 404);
    expect((await decide(co, p.planId, stays.userId, true)).firstName).toBe("Fatuma");
  });
});

describe("letting a guest in, or not", () => {
  it("two phones: the second tap does not turn round an answer it never saw, and the same answer twice tells once", async () => {
    const p = await party();
    const co = await coHost(p.planId);
    const g = await guest(p, "Otieno");
    await decide(p.h, p.planId, g.userId, true, "waiting");
    const e = await expectApiError(decide(co, p.planId, g.userId, false, "waiting"), 409, "conflict");
    expect(e.message).toBe("They were already let in from another phone.");
    expect(await address(g, p.planId)).toBe(ADDRESS);
    expect(await decide(co, p.planId, g.userId, true, "waiting")).toMatchObject({ accepted: true });
    expect((await notes(g.userId)).filter((t) => t === "party_accepted")).toHaveLength(1);
    // Seen as it stands, it can be turned round, both ways; the address goes and comes with it.
    expect(await decide(co, p.planId, g.userId, false, "let_in")).toMatchObject({ accepted: false, declined: true });
    expect(await address(g, p.planId)).toBeNull();
    const f = await expectApiError(decide(p.h, p.planId, g.userId, true, "waiting"), 409, "conflict");
    expect(f.message).toBe("Not this time was already chosen on another phone.");
    expect(await decide(p.h, p.planId, g.userId, true, "refused")).toMatchObject({ accepted: true, declined: false });
    expect(await address(g, p.planId)).toBe(ADDRESS);
    expect(await notes(g.userId)).toEqual(["party_accepted", "party_declined", "party_accepted"]);
  });

  it("two taps at the same moment: one answer stands", async () => {
    const p = await party();
    const co = await coHost(p.planId);
    const g = await guest(p, "Otieno");
    const r = await Promise.allSettled([decide(p.h, p.planId, g.userId, true, "waiting"), decide(co, p.planId, g.userId, false, "waiting")]);
    expect(r.map((x) => x.status).sort()).toEqual(["fulfilled", "rejected"]);
    expect(await notes(g.userId)).toHaveLength(1);
  });

  it("a guest who changed the answer: the row says so, and somebody who can't come is not let in or told no", async () => {
    const p = await party();
    const more = await guest(p, "Otieno");
    await more.client.call("rsvpParty", { params: { planId: p.planId }, body: { answer: "maybe", plusOnes: 2, answers: {} } });
    expect(await decide(p.h, p.planId, more.userId, true, "waiting")).toMatchObject({ accepted: true, answer: "maybe", plusOnes: 2 });
    const cant = await guest(p, "Grace");
    await cant.client.call("rsvpParty", { params: { planId: p.planId }, body: { answer: "cant", plusOnes: 0, answers: {} } });
    const e = await expectApiError(decide(p.h, p.planId, cant.userId, true, "waiting"), 409, "conflict");
    expect(e.message).toBe("They can't come any more, so there is nobody to let in.");
    expect((await decide(p.h, p.planId, cant.userId, false, "waiting")).declined).toBe(true);
    expect(await notes(cant.userId)).toEqual([]);
  });

  it("a guest who left is not found, and nobody is let in once the party is over", async () => {
    const p = await party();
    const left = await guest(p, "Daudi");
    const late = await guest(p, "Grace");
    await env.admin.sql`delete from public.users where id = ${left.userId}`;
    const e = await expectApiError(decide(p.h, p.planId, left.userId, true, "waiting"), 404);
    expect(e.message).toBe("That person isn't on the guest list any more.");
    await env.admin.sql`update public.plans set proposed_window = tstzrange(now() - interval '5 hours', now() - interval '1 hour', '[)') where id = ${p.planId}`;
    await expectApiError(decide(p.h, p.planId, late.userId, true, "waiting"), 409, "plan_closed");
    expect(await address(late, p.planId)).toBeNull();
    expect(await notes(late.userId)).toEqual([]);
  });
});

/** Delivers what is waiting for these people, with a phone each, and returns every notice as it was worded. */
async function delivered(people: Who[]) {
  const ids = people.map((p) => p.userId);
  for (const id of ids) {
    await env.admin.sql`insert into public.devices (user_id, push_token, platform) values (${id}, ${`ExponentPushToken[${randomUUID()}]`}, 'android')`;
    await env.admin.sql`insert into public.consents (user_id, type, granted, wording_version, surface) values (${id}, 'notifications', true, 'C-NOT-2', 'test')`;
  }
  // Other test files leave theirs in the shared database: put off, so these are reached.
  await env.admin.sql`update public.notifications set deliver_after = now() + interval '1 day' where state = 'queued' and user_id <> all(${ids}::uuid[])`;
  const push = new MockPush();
  await notifyJobHandlers(env.deps, push)["notify.drain"]!(env.deps, { payload: {} } as never);
  const rows = await env.admin.sql<{ userId: string; type: string; state: string; lastError: string | null; content: { title: string; body: string; url: string } | null }[]>`
    select user_id, type, state, last_error, content from public.notifications where user_id = any(${ids}::uuid[]) order by created_at, id`;
  return { rows, pushed: JSON.stringify(push.sent) };
}

describe("everyone who should hear is told", () => {
  it("each notice the server makes is known and worded, and none carries the address, the code, the message or an answer", async () => {
    const p = await party();
    const a = await guest(p, "Otieno");
    const b = await guest(p, "Grace");
    await decide(p.h, p.planId, a.userId, true);
    await decide(p.h, p.planId, b.userId, false);
    await a.client.call("rsvpParty", { params: { planId: p.planId }, body: { answer: "maybe", plusOnes: 1, answers: { [QUESTION]: "Shellfish" } } });
    await p.h.client.call("updateParty", { params: { planId: p.planId }, body: { ...when(4), address: `Flat 2, ${STREET}, gate code 9090 (made up)` } });
    await p.h.client.call("postPartyMessage", { params: { planId: p.planId }, body: { body: "The gate code is 9090, ring twice." } });
    const { rows, pushed } = await delivered([p.h, a, b]);
    expect([...new Set(rows.map((r) => r.type))].sort()).toEqual(["party_accepted", "party_declined", "party_join_request", "party_message", "party_rsvp", "party_updated"]);
    // None failed as an unknown type; what no longer holds (somebody already decided on) is dropped, the rest is kept or sent.
    for (const r of rows) expect(r.lastError ?? "", r.type).not.toMatch(/unknown/);
    const kept = rows.filter((r) => r.content);
    for (const t of ["party_accepted", "party_declined", "party_rsvp", "party_updated", "party_message"]) expect(kept.map((r) => r.type), t).toContain(t);
    for (const r of kept) expect(r.content!.url).toBe(`tonightly://party/${p.planId}`);
    for (const s of [STREET, "4411", "9090", "ring twice", "Peanuts", "Shellfish", "maybe"]) expect(JSON.stringify(rows) + pushed, s).not.toContain(s);
  });

  it("called off: a guest let in, one who waits and one who said maybe are told; the rest, and anybody across a block, are not", async () => {
    const p = await party();
    const [inn, waits, maybe, no, cant, blocked] = [await guest(p, "Otieno"), await guest(p, "Grace"), await guest(p, "Halima", "maybe"), await guest(p, "Imani"), await guest(p, "Juma", "cant"), await guest(p, "Kendi")];
    await decide(p.h, p.planId, inn.userId, true);
    await decide(p.h, p.planId, no.userId, false);
    await block(p.h, blocked);
    expect(await address(inn, p.planId)).toBe(ADDRESS);
    await p.h.client.call("cancelParty", { params: { planId: p.planId } });
    // The next look at the page has no address, for the guest who had it too.
    expect(await inn.client.call("getMyParty", { params: { planId: p.planId } })).toMatchObject({ address: null, venue: null, whoIsGoing: null, party: { status: "cancelled" } });
    const { rows } = await delivered([inn, waits, maybe, no, cant, blocked]);
    const told = rows.filter((r) => r.type === "party_cancelled" && r.content).map((r) => r.userId);
    expect(told.sort()).toEqual([inn, waits, maybe].map((g) => g.userId).sort());
    expect(rows.filter((r) => r.type === "party_accepted" && r.content)).toEqual([]);
    expect(JSON.stringify(rows)).not.toContain(STREET);
    await expectApiError(decide(p.h, p.planId, waits.userId, true), 409, "plan_closed");
  });

  it("one way to call it off: the plan's own routes refuse, and change nothing", async () => {
    const p = await party();
    const g = await guest(p, "Otieno");
    const before = await env.admin.sql`select status, state_version, organiser_id from public.plans where id = ${p.planId}`;
    const e = await expectApiError(p.h.client.call("cancelPlan", { params: { planId: p.planId } }), 409, "conflict");
    expect(e.message).toContain("Call it off on the party's own page");
    await expectApiError(p.h.client.call("removeMember", { params: { planId: p.planId, userId: p.h.userId } }), 409, "conflict");
    expect(await env.admin.sql`select status, state_version, organiser_id from public.plans where id = ${p.planId}`).toEqual(before);
    expect(await notes(g.userId)).toEqual([]);
    await p.h.client.call("cancelParty", { params: { planId: p.planId } });
    expect(await notes(g.userId)).toEqual(["party_cancelled"]);
    // No undo is promised for a party.
    const back = await expectApiError(p.h.client.call("restorePlan", { params: { planId: p.planId } }), 409, "conflict");
    expect(back.message).toBe("A party that was called off stays off. Start a new one.");
    // The words do not say that the guests are told: that depends on the guest.
    expect(e.message).toBe("This is a party. Call it off on the party's own page. It says who gets a notice.");
    // An ordinary plan can still be left by its organiser.
    const { plan } = await p.h.client.call("createPlan", { body: { occasion: "dinner", planDate: when().planDate, proposedWindow: when().window } });
    expect((await p.h.raw("DELETE", `/plans/${plan.id}/members/${p.h.userId}`)).status).toBeLessThan(300);
  });
});

describe("a decision turned round before the notice went out", () => {
  const waiting = async (userId: string) => (await env.admin.sql<{ type: string }[]>`
    select type from public.notifications where user_id = ${userId} and state = 'queued' order by created_at, id`).map((r) => r.type);

  it("in, no, in: one You're in waits, not two; another party's and another guest's stay", async () => {
    const p = await party();
    const other = await party();
    const g = await guest(p, "Otieno");
    const h = await guest(p, "Grace");
    await g.client.call("rsvpParty", { params: { planId: other.planId }, body: { linkCode: other.code, answer: "going", plusOnes: 0, answers: {} } });
    await decide(other.h, other.planId, g.userId, true);
    await decide(p.h, p.planId, h.userId, true);
    await decide(p.h, p.planId, g.userId, true);
    await decide(p.h, p.planId, g.userId, false);
    expect(await waiting(g.userId)).toEqual(["party_accepted", "party_declined"]);
    await decide(p.h, p.planId, g.userId, true);
    expect(await waiting(g.userId)).toEqual(["party_accepted", "party_accepted"]);
    expect(await waiting(h.userId)).toEqual(["party_accepted"]);
    const { rows } = await delivered([g]);
    expect(rows.filter((r) => r.content).map((r) => r.type)).toEqual(["party_accepted", "party_accepted"]);
  });

  it("what was sent already stays as it was", async () => {
    const p = await party();
    const g = await guest(p, "Otieno");
    await decide(p.h, p.planId, g.userId, true);
    await env.admin.sql`update public.notifications set state = 'sent', channel = 'push', sent_at = now(), content = '{"title":"t","body":"b","url":"u"}' where user_id = ${g.userId}`;
    await decide(p.h, p.planId, g.userId, false);
    expect(await env.admin.sql`select type, state from public.notifications where user_id = ${g.userId} order by created_at, id`)
      .toEqual([{ type: "party_accepted", state: "sent" }, { type: "party_declined", state: "queued" }]);
  });
});

describe("let in, then told no, and called off before that no went out", () => {
  /** A guest who was let in and knows it, and has just been told no. That no still waits. */
  async function takenOff(p: Awaited<ReturnType<typeof party>>, name: string) {
    const g = await guest(p, name);
    await decide(p.h, p.planId, g.userId, true);
    await env.admin.sql`update public.notifications set state = 'sent', channel = 'push', sent_at = now(), content = '{"title":"t","body":"b","url":"u"}' where user_id = ${g.userId}`;
    await decide(p.h, p.planId, g.userId, false);
    return g;
  }
  const theNo = (g: Who, state: string, channel: string | null = null) => env.admin.sql`
    update public.notifications set state = ${state}, channel = ${channel}, suppression_reason = ${state === "suppressed" ? (channel ? "type_off" : "stale") : null},
           content = '{"title":"t","body":"b","url":"u"}' where user_id = ${g.userId} and type = 'party_declined'`;
  const calledOff = async (g: Who) => (await notes(g.userId)).filter((t) => t === "party_cancelled").length;
  const off = (p: Awaited<ReturnType<typeof party>>) => p.h.client.call("cancelParty", { params: { planId: p.planId } });

  it("gets the call-off and its line in Activity, once, and never the late no", async () => {
    const p = await party();
    const g = await takenOff(p, "Otieno");
    await off(p);
    await off(p);
    const { rows, pushed } = await delivered([g]);
    expect(rows.filter((r) => r.content).map((r) => [r.type, r.content!.title])).toEqual([["party_accepted", "t"], ["party_cancelled", "Party called off"]]);
    expect(JSON.stringify(rows) + pushed).not.toContain(STREET);
    expect(await address(g, p.planId)).toBeNull();
    // Delivered by day or held for the morning: this makes it the first, so Activity is the same at any hour.
    await env.admin.sql`update public.notifications set state = 'sent', channel = 'push' where user_id = ${g.userId} and type = 'party_cancelled' and state = 'queued'`;
    expect((await g.client.call("listActivity", { query: {} })).items.map((i) => i.type)).toEqual(["party_cancelled", "party_accepted"]);
  });

  it("with all notices off: the call-off is a line in Activity", async () => {
    const p = await party();
    const g = await takenOff(p, "Otieno");
    await env.admin.sql`insert into public.notification_prefs (user_id, type, push, whatsapp) values (${g.userId}, 'all', false, false)`;
    await off(p);
    const { pushed } = await delivered([g]);
    expect((await g.client.call("listActivity", { query: {} })).items.map((i) => i.type)).toEqual(["party_cancelled", "party_accepted"]);
    expect(pushed).not.toContain("called off");
  });

  it("only while the no has not reached them: on its way, or dropped because its moment passed, counts as not", async () => {
    const p = await party();
    const other = await party();
    const [onItsWay, dropped, sent, failed, line, twice, elsewhere] = [
      await takenOff(p, "Otieno"), await takenOff(p, "Grace"), await takenOff(p, "Halima"), await takenOff(p, "Imani"), await takenOff(p, "Juma"), await takenOff(p, "Kendi"), await takenOff(p, "Lulu")];
    await theNo(onItsWay, "sending", "push");
    await theNo(dropped, "suppressed");
    await theNo(sent, "sent", "push");
    await theNo(failed, "failed", "push");
    await theNo(line, "suppressed", "in_app");
    // Let in again and told no again: the older no was sent, the newest waits.
    await theNo(twice, "sent", "push");
    await decide(p.h, p.planId, twice.userId, true);
    await decide(p.h, p.planId, twice.userId, false);
    // The no of this party was sent; one of another party waits, and says nothing about this one.
    await theNo(elsewhere, "sent", "push");
    await elsewhere.client.call("rsvpParty", { params: { planId: other.planId }, body: { linkCode: other.code, answer: "going", plusOnes: 0, answers: {} } });
    await decide(other.h, other.planId, elsewhere.userId, true);
    await decide(other.h, other.planId, elsewhere.userId, false);
    await off(p);
    const got = [];
    for (const g of [onItsWay, dropped, twice, sent, failed, line, elsewhere]) got.push(await calledOff(g));
    expect(got).toEqual([1, 1, 1, 0, 0, 0, 0]);
  });

  it("not somebody who was never let in, who can't come, or is across a block", async () => {
    const p = await party();
    const never = await guest(p, "Otieno");
    await decide(p.h, p.planId, never.userId, false);
    const [cant, blocked, blocks] = [await takenOff(p, "Grace"), await takenOff(p, "Halima"), await takenOff(p, "Imani")];
    await env.admin.sql`update public.party_rsvps set answer = 'cant' where plan_id = ${p.planId} and user_id = ${cant.userId}`;
    // The row itself, so this is the call-off's own rule and not the block route's.
    await block(p.h, blocked);
    await block(blocks, p.h);
    await off(p);
    const got = [];
    for (const g of [never, cant, blocked, blocks]) got.push(await calledOff(g));
    expect(got).toEqual([0, 0, 0, 0]);
  });
});

describe("a guest who turned notices off", () => {
  const activity = async (g: Who) => (await g.client.call("listActivity", { query: {} })).items.map((i) => i.type).filter((t) => t.startsWith("party_"));
  const off = (g: Who) => env.admin.sql`insert into public.notification_prefs (user_id, type, push, whatsapp) values (${g.userId}, 'all', false, false)`;

  it("still finds the call-off, and a no after they were let in, in Activity; a no before that is not there", async () => {
    const p = await party();
    const [stays, out, never] = [await guest(p, "Otieno"), await guest(p, "Grace"), await guest(p, "Halima")];
    for (const g of [stays, out, never]) await off(g);
    await decide(p.h, p.planId, stays.userId, true);
    await decide(p.h, p.planId, out.userId, true);
    await decide(p.h, p.planId, out.userId, false);
    await decide(p.h, p.planId, never.userId, false);
    await delivered([out, never]);
    expect([await activity(out), await activity(never)]).toEqual([["party_declined"], []]);
    await p.h.client.call("cancelParty", { params: { planId: p.planId } });
    const { pushed } = await delivered([stays]);
    expect(await activity(stays)).toEqual(["party_cancelled"]);
    expect(pushed).not.toContain("called off");
  });

  it("let in after all: the old Not this time goes from Activity", async () => {
    const p = await party();
    const g = await guest(p, "Otieno");
    await off(g);
    await decide(p.h, p.planId, g.userId, true);
    await decide(p.h, p.planId, g.userId, false);
    await delivered([g]);
    expect(await activity(g)).toEqual(["party_declined"]);
    await decide(p.h, p.planId, g.userId, true);
    expect(await activity(g)).toEqual([]);
  });
});

describe("a host who leaves the party as a plan", () => {
  it("is refused; anybody else reads what they read for a plan that does not exist", async () => {
    const p = await party();
    const letIn = await guest(p, "Otieno");
    await decide(p.h, p.planId, letIn.userId, true);
    const gone = randomUUID();
    for (const who of [letIn, await signIn(env), caller(env)]) {
      const c = who as { raw: Who["raw"] };
      const [real, none] = [await c.raw("DELETE", `/plans/${p.planId}/members/${p.h.userId}`), await c.raw("DELETE", `/plans/${gone}/members/${p.h.userId}`)];
      const said = async (r: Response) => [r.status, ((await r.json()) as { error: { code: string; message: string } }).error].map((x) => (typeof x === "object" ? [x.code, x.message] : x));
      expect(await said(real)).toEqual(await said(none));
    }
    // A sign-in that is not valid, too.
    const bad = { authorization: "Bearer not-a-token" };
    const status = async (id: string) => (await env.app.request(`/plans/${id}/members/${p.h.userId}`, { method: "DELETE", headers: bad })).status;
    expect(await status(p.planId)).toBe(await status(gone));
    await expectApiError(p.h.client.call("removeMember", { params: { planId: p.planId, userId: p.h.userId } }), 409, "conflict");
    expect(await env.admin.sql`select status from public.plans where id = ${p.planId}`).toEqual([{ status: "gathering" }]);
  });
});

describe("the address of a private home", () => {
  it("reaches nobody who was not let in, by any route that reads a plan, a party or the person's own things", async () => {
    const [placeId] = await seedPlaces(env, 1);
    const p = await party({ placeId, showGuestList: true });
    const letIn = await guest(p, "Otieno", "going", "Sesame");
    const people: Record<string, Who> = {
      waiting: await guest(p, "Grace"), refused: await guest(p, "Imani"), cant: await guest(p, "Juma"), blocked: await guest(p, "Kendi"),
      removed: await guest(p, "Lulu"), stranger: await signIn(env),
    };
    for (const g of [letIn, people.cant!, people.blocked!, people.removed!]) await decide(p.h, p.planId, g.userId, true);
    await people.cant!.client.call("rsvpParty", { params: { planId: p.planId }, body: { answer: "cant", plusOnes: 0, answers: {} } });
    await decide(p.h, p.planId, people.refused!.userId, false);
    await decide(p.h, p.planId, people.removed!.userId, false);
    await block(p.h, people.blocked!);
    await p.h.client.call("postPartyMessage", { params: { planId: p.planId }, body: { body: `It's at ${STREET}` } });
    await delivered(Object.values(people));

    // Every GET in the contract that names this party, plus the lists that could mention it.
    const all = Object.entries(routes as unknown as Record<string, RouteDef>).filter(([, d]) => d.method === "GET");
    const paths = all.filter(([, d]) => d.path.includes(":planId") || d.path.includes(":linkCode")).map(([, d]) =>
      d.path.replace(":planId", p.planId).replace(":linkCode", p.code).replace(":userId", letIn.userId).replace(/:[A-Za-z]+/g, randomUUID()));
    expect(paths).toEqual(expect.arrayContaining([`/parties/${p.planId}`, `/parties/link/${p.code}`, `/parties/${p.planId}/messages`, `/parties/${p.planId}/guests`, `/plans/${p.planId}`]));
    paths.push("/parties", "/plans", `/parties/${p.planId}?linkCode=${p.code}`, all.find(([n]) => n === "listActivity")![1].path);
    const callers: [string, ReturnType<typeof caller>][] = [...Object.entries(people), ["signed out", caller(env)]];
    for (const [who, c] of callers) for (const path of paths) {
      const r = await c.raw("GET", path);
      expect(r.status, `${who} ${path}`).toBeLessThan(500);
      const text = await r.text();
      for (const s of [STREET, "4411", placeId!, "Sesame", letIn.userId]) expect(text.includes(s), `${who} ${path} has ${s}`).toBe(false);
      expect(r.headers.get("cache-control"), `${who} ${path}`).toBe("no-store");
    }
    // The guest let in has it, on a page nothing may keep a copy of, and still no other guest's answers.
    const mine = await letIn.raw("GET", `/parties/${p.planId}`);
    expect(mine.headers.get("cache-control")).toBe("no-store");
    const text = await mine.text();
    expect(text).toContain(STREET);
    expect(text).not.toContain("Peanuts");
    // Writing does not get it either.
    for (const [who, c] of Object.entries(people)) {
      const r = await c.raw("PUT", `/parties/${p.planId}/rsvp`, { linkCode: p.code, answer: "cant" });
      expect((await r.text()).includes(STREET), who).toBe(false);
    }
  });
});
