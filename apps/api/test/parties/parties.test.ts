/**
 * B31 parties: host a party, the link preview, RSVP without the app (web guests), approval, the
 * hidden address and venue, 18+ confirmation, plus-ones, questions, capacity, deadlines, host
 * messages, changes, calling it off, reports and reminders.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { caller, expectApiError, seedPlaces, signIn, testEnv, type TestEnv } from "../helpers";

let env: TestEnv;
beforeAll(async () => {
  env = await testEnv({ parties: true });
});
afterAll(async () => env.close());

const ADDRESS = "House 14, Test Lane (made up)";

/** A party `days` from now, 19:30 to 01:30 Nairobi time. */
function when(days = 3) {
  const d = new Date(Date.now() + days * 86_400_000).toISOString().slice(0, 10);
  const start = `${d}T16:30:00.000Z`;
  const end = new Date(Date.parse(start) + 6 * 3600_000).toISOString();
  return { planDate: d, window: { start, end } };
}

async function host(over: Record<string, unknown> = {}, days = 3) {
  const h = await signIn(env);
  const view = await h.client.call("createParty", {
    body: { title: "Test birthday", type: "birthday", ...when(days), address: ADDRESS, questions: ["Any food allergies?"], plusOnesAllowed: 1, ...over },
  });
  return { h, view, planId: view.party.planId, code: view.host!.linkCode };
}

async function notes(userId: string, type: string): Promise<number> {
  const [r] = await env.admin.sql<{ n: number }[]>`select count(*)::int as n from public.notifications where user_id = ${userId} and type = ${type}`;
  return r!.n;
}

describe("creating a party", () => {
  it("checks the date, time and deadline, and is for app members only", async () => {
    const h = await signIn(env);
    const w = when();
    const base = { title: "Test party", type: "house_party" as const, ...w };
    await expectApiError(h.client.call("createParty", { body: { ...base, planDate: "2020-01-01", window: { start: "2020-01-01T16:00:00Z", end: "2020-01-01T18:00:00Z" } } }), 400);
    await expectApiError(h.client.call("createParty", { body: { ...base, window: { start: w.window.start, end: new Date(Date.parse(w.window.start) + 25 * 3600_000).toISOString() } } }), 400);
    const nextDay = new Date(Date.parse(w.planDate) + 86_400_000).toISOString().slice(0, 10);
    await expectApiError(h.client.call("createParty", { body: { ...base, planDate: nextDay } }), 400);
    await expectApiError(h.client.call("createParty", { body: { ...base, rsvpDeadline: w.window.end } }), 400);
    await expectApiError(h.client.call("createParty", { body: { ...base, questions: ["Diet?", "diet?"] } }), 400);
    await expectApiError(h.client.call("createParty", { body: { ...base, placeId: "00000000-0000-4000-8000-000000000000" } }), 400);
    const g = await signIn(env, { guest: "Halima" });
    await expectApiError(g.client.call("createParty", { body: base }), 403, "guest_not_allowed");

    const v = await h.client.call("createParty", { body: { ...base, address: ADDRESS, cover: "disco", maxGuests: 30 } });
    expect(v.role).toBe("host");
    expect(v.address).toBe(ADDRESS);
    expect(v.party).toMatchObject({ title: "Test party", type: "house_party", status: "open", joinable: true, rsvpOpen: true, goingCount: 0, cover: "disco" });
    expect(v.host).toMatchObject({ linkOn: true, maxGuests: 30, counts: { going: 0, maybe: 0, cant: 0, waiting: 0, plusOnes: 0 } });
    // The address is sealed: no plain copy anywhere in the row.
    const [row] = await env.admin.sql<{ enc: Buffer; visibility: string; kind: string }[]>`
      select d.private_address_enc as enc, d.visibility, p.kind from public.party_details d join public.plans p on p.id = d.plan_id
       where d.plan_id = ${v.party.planId}`;
    expect(row!.kind).toBe("party");
    expect(row!.visibility).toBe("private");
    expect(row!.enc.toString("utf8")).not.toContain("Test Lane");
    // The host is the only Plan member; reminders are queued for the day before and 3 hours before.
    const members = await env.admin.sql`select role from public.plan_members where plan_id = ${v.party.planId}`;
    expect(members).toEqual([{ role: "organiser" }]);
    const jobs = await env.admin.sql<{ which: string }[]>`select payload ->> 'which' as which from public.jobs
      where kind = 'party.reminder' and payload ->> 'planId' = ${v.party.planId} order by run_at`;
    expect(jobs.map((j) => j.which)).toEqual(["day_before", "three_hours"]);
    expect((await h.client.call("listMyParties")).parties.find((p) => p.planId === v.party.planId)).toMatchObject({ role: "host", status: "open" });
  });
});

describe("the link and RSVP", () => {
  it("the preview never shows the address, the venue or guests", async () => {
    const [placeId] = await seedPlaces(env, 1);
    const { planId, code } = await host({ placeId, showGuestList: true });
    const anon = caller(env);
    const p = await anon.client.call("partyPreview", { params: { linkCode: code } });
    expect(p).toMatchObject({ planId, title: "Test birthday", questions: ["Any food allergies?"], plusOnesAllowed: 1, joinable: true });
    const raw = await (await anon.raw("GET", `/parties/link/${code}`)).text();
    expect(raw).not.toContain("Test Lane");
    expect(raw).not.toContain(placeId!);
    expect(raw).not.toContain("Test Place");
    await expectApiError(anon.client.call("partyPreview", { params: { linkCode: "Nope123456" } }), 404);
    // A Plan's link is not a party link, and the Plan routes don't open a party.
    const g = await signIn(env, { guest: "Amina" });
    await expectApiError(g.client.call("planPreview", { params: { linkCode: code } }), 404);
    await expectApiError(g.client.call("joinPlan", { body: { linkCode: code } }), 404);
    await expectApiError(g.client.call("getPlan", { params: { planId } }), 404);
  });

  it("a web guest answers without the app; the address shows once going (no approval)", async () => {
    const [placeId] = await seedPlaces(env, 1);
    const { h, planId, code } = await host({ placeId });
    const g = await signIn(env, { guest: "Wanjiru" });
    // Before answering: only with the link.
    await expectApiError(g.client.call("getMyParty", { params: { planId } }), 404);
    const before = await g.client.call("getMyParty", { params: { planId }, query: { linkCode: code } });
    expect(before).toMatchObject({ role: "guest", rsvp: null, address: null, venue: null, host: null });
    // The first answer needs the link code.
    await expectApiError(g.client.call("rsvpParty", { params: { planId }, body: { answer: "going" } }), 404);
    await expectApiError(g.client.call("rsvpParty", { params: { planId }, body: { linkCode: code, answer: "going", plusOnes: 2 } }), 400);
    await expectApiError(g.client.call("rsvpParty", { params: { planId }, body: { linkCode: code, answer: "going", answers: { "Shoe size?": "42" } } }), 400);
    const v = await g.client.call("rsvpParty", { params: { planId }, body: { linkCode: code, answer: "going", plusOnes: 1, answers: { "Any food allergies?": "Peanuts" } } });
    expect(v.rsvp).toMatchObject({ answer: "going", accepted: true, declined: false, plusOnes: 1, answers: { "Any food allergies?": "Peanuts" } });
    expect(v.address).toBe(ADDRESS);
    expect(v.venue?.placeId).toBe(placeId);
    expect(v.party.goingCount).toBe(2);
    expect(v.whoIsGoing).toBeNull();
    expect(await notes(h.userId, "party_rsvp")).toBe(1);
    // Can't go: the address and the venue are hidden again; plus-ones drop to zero.
    const cant = await g.client.call("rsvpParty", { params: { planId }, body: { answer: "cant", plusOnes: 1 } });
    expect(cant).toMatchObject({ address: null, venue: null, rsvp: { answer: "cant", plusOnes: 0 } });
    // Maybe counts as coming: the address is back.
    expect((await g.client.call("rsvpParty", { params: { planId }, body: { answer: "maybe" } })).address).toBe(ADDRESS);
    // The host can't answer their own party.
    await expectApiError(h.client.call("rsvpParty", { params: { planId }, body: { linkCode: code, answer: "going" } }), 409);
    expect((await g.client.call("listMyParties")).parties.find((p) => p.planId === planId)).toMatchObject({ role: "guest", answer: "maybe" });
  });

  it("approval needed: the address waits for the host; decline is final", async () => {
    const { h, planId, code } = await host({ approvalNeeded: true });
    const a = await signIn(env, { guest: "Otieno" });
    const b = await signIn(env, { guest: "Grace" });
    const va = await a.client.call("rsvpParty", { params: { planId }, body: { linkCode: code, answer: "going" } });
    expect(va).toMatchObject({ rsvp: { accepted: false }, address: null });
    expect(await notes(h.userId, "party_join_request")).toBe(1);
    await b.client.call("rsvpParty", { params: { planId }, body: { linkCode: code, answer: "maybe" } });
    // Messages and the guest list are not for waiting guests or other guests.
    await expectApiError(a.client.call("listPartyMessages", { params: { planId } }), 404);
    await expectApiError(a.client.call("listPartyGuests", { params: { planId } }), 404);
    await expectApiError(a.client.call("decidePartyGuest", { params: { planId, userId: b.userId }, body: { accept: true } }), 404);

    const list = await h.client.call("listPartyGuests", { params: { planId } });
    expect(list.counts).toMatchObject({ going: 0, maybe: 0, waiting: 2 });
    expect(list.guests.map((g) => g.firstName).sort()).toEqual(["Grace", "Otieno"]);
    expect(list.guests.every((g) => g.kind === "guest")).toBe(true);

    const accepted = await h.client.call("decidePartyGuest", { params: { planId, userId: a.userId }, body: { accept: true } });
    expect(accepted).toMatchObject({ accepted: true, declined: false, answer: "going" });
    expect(await notes(a.userId, "party_accepted")).toBe(1);
    expect((await a.client.call("getMyParty", { params: { planId } })).address).toBe(ADDRESS);
    // Accepted stays accepted when the answer changes.
    expect((await a.client.call("rsvpParty", { params: { planId }, body: { answer: "cant" } })).rsvp).toMatchObject({ accepted: true });

    const declined = await h.client.call("decidePartyGuest", { params: { planId, userId: b.userId }, body: { accept: false } });
    expect(declined).toMatchObject({ accepted: false, declined: true });
    expect(await notes(b.userId, "party_declined")).toBe(1);
    const vb = await b.client.call("getMyParty", { params: { planId } });
    expect(vb).toMatchObject({ address: null, rsvp: { declined: true } });
    await expectApiError(b.client.call("rsvpParty", { params: { planId }, body: { answer: "going" } }), 403);
    expect((await b.client.call("listMyParties")).parties.some((p) => p.planId === planId)).toBe(false);
    await expectApiError(h.client.call("decidePartyGuest", { params: { planId, userId: h.userId }, body: { accept: true } }), 404);
  });

  it("an 18+ party asks nobody their age; someone who said they are under 18 can only say they can't go", async () => {
    const { planId, code } = await host({ adultsOnly: true });
    const g = await signIn(env, { guest: "Juma" });
    const p = await caller(env).client.call("partyPreview", { params: { linkCode: code } });
    expect(p.adultsOnly).toBe(true);
    expect((await g.client.call("rsvpParty", { params: { planId }, body: { linkCode: code, answer: "going" } })).rsvp?.answer).toBe("going");
    const young = await signIn(env, { guest: "Tumaini" });
    await young.client.call("updateMe", { body: { saidUnder18: true } });
    // An older page's tick does not get past what they said themselves.
    const e = await expectApiError(young.client.call("rsvpParty", { params: { planId }, body: { linkCode: code, answer: "going", confirmed18Plus: true } }), 403);
    expect(e.message).toBe("This party is 18+, and you told us you're under 18.");
    expect((await young.client.call("rsvpParty", { params: { planId }, body: { linkCode: code, answer: "cant" } })).rsvp?.answer).toBe("cant");
    await expectApiError(young.client.call("rsvpParty", { params: { planId }, body: { answer: "maybe" } }), 403);
  });

  it("a full party takes no more going guests; a deadline or the start closes answers", async () => {
    const { h, planId, code } = await host({ maxGuests: 3, plusOnesAllowed: 1 });
    const a = await signIn(env, { guest: "Akinyi" });
    const b = await signIn(env, { guest: "Baraka" });
    await a.client.call("rsvpParty", { params: { planId }, body: { linkCode: code, answer: "going", plusOnes: 1 } });
    await expectApiError(b.client.call("rsvpParty", { params: { planId }, body: { linkCode: code, answer: "going", plusOnes: 1 } }), 409, "plan_full");
    await b.client.call("rsvpParty", { params: { planId }, body: { linkCode: code, answer: "going" } });
    const p = await caller(env).client.call("partyPreview", { params: { linkCode: code } });
    expect(p).toMatchObject({ goingCount: 3, joinable: false, rsvpOpen: true });
    // Raising the limit opens it again.
    expect((await h.client.call("updateParty", { params: { planId }, body: { maxGuests: 10 } })).party.joinable).toBe(true);

    await env.admin.sql`update public.party_details set rsvp_deadline = now() - interval '1 minute' where plan_id = ${planId}`;
    await expectApiError(a.client.call("rsvpParty", { params: { planId }, body: { answer: "cant" } }), 409, "plan_closed");
    expect((await a.client.call("getMyParty", { params: { planId } })).party).toMatchObject({ rsvpOpen: false, joinable: false });
    await env.admin.sql`update public.party_details set rsvp_deadline = null where plan_id = ${planId}`;
    await env.admin.sql`update public.plans set proposed_window = tstzrange(now() - interval '1 hour', now() + interval '3 hours', '[)') where id = ${planId}`;
    await expectApiError(a.client.call("rsvpParty", { params: { planId }, body: { answer: "cant" } }), 409, "plan_closed");
    // While it is on, accepted guests still see the address.
    expect((await a.client.call("getMyParty", { params: { planId } })).address).toBe(ADDRESS);
  });

  it("with places left but too few, the guest hears how many; full only at none left", async () => {
    const { planId, code } = await host({ maxGuests: 4, plusOnesAllowed: 2 });
    const [a, b, c] = [await signIn(env, { guest: "Akinyi" }), await signIn(env, { guest: "Baraka" }), await signIn(env, { guest: "Chebet" })];
    const going = (who: typeof a, plusOnes: number) => who.client.call("rsvpParty", { params: { planId }, body: { linkCode: code, answer: "going", plusOnes } });
    const refused = async (who: typeof a, plusOnes: number) => (await expectApiError(going(who, plusOnes), 409, "plan_full")).message;
    await going(a, 1);
    expect(await refused(b, 2)).toBe("Only 2 places are left.");
    // Nothing of a refused answer is kept.
    await expectApiError(b.client.call("getMyParty", { params: { planId } }), 404);
    await going(b, 0);
    expect(await refused(c, 1)).toBe("Only 1 place is left.");
    await going(c, 0);
    const d = await signIn(env, { guest: "Dalmas" });
    expect(await refused(d, 0)).toBe("This party is full.");
    expect(await refused(d, 2)).toBe("This party is full.");
  });

  it("a second answer keeps the places the guest has, and counts only the ones it adds", async () => {
    for (const approvalNeeded of [false, true]) {
      const { h, planId, code } = await host({ maxGuests: 5, plusOnesAllowed: 2, approvalNeeded });
      const [a, b] = [await signIn(env, { guest: "Akinyi" }), await signIn(env, { guest: "Baraka" })];
      const say = (who: typeof a, answer: "going" | "maybe", plusOnes: number) =>
        who.client.call("rsvpParty", { params: { planId }, body: { linkCode: code, answer, plusOnes } });
      const letIn = (who: typeof a) => approvalNeeded ? h.client.call("decidePartyGuest", { params: { planId, userId: who.userId }, body: { accept: true } }) : null;
      await say(a, "going", 0);
      await letIn(a);
      await say(b, "going", 2);
      await letIn(b);
      // A has 1, B has 3: one more is free.
      expect((await expectApiError(say(a, "going", 2), 409, "plan_full")).message).toBe("Only 1 more place is left.");
      expect((await a.client.call("getMyParty", { params: { planId } })).rsvp).toMatchObject({ answer: "going", plusOnes: 0, accepted: true });
      expect((await say(a, "going", 1)).party.goingCount).toBe(5);
      expect((await expectApiError(say(a, "going", 2), 409, "plan_full")).message).toBe("This party is full.");
      // The host sets the limit below who is coming: the same or fewer is still taken.
      await h.client.call("updateParty", { params: { planId }, body: { maxGuests: 3 } });
      expect((await say(b, "going", 2)).rsvp).toMatchObject({ plusOnes: 2 });
      expect((await say(a, "going", 0)).rsvp).toMatchObject({ plusOnes: 0 });
      expect((await expectApiError(say(a, "going", 1), 409, "plan_full")).message).toBe("This party is full.");
      // A Maybe holds no place.
      await h.client.call("updateParty", { params: { planId }, body: { maxGuests: 5 } });
      await say(a, "maybe", 0);
      expect((await expectApiError(say(a, "going", 2), 409, "plan_full")).message).toBe("Only 2 places are left.");
    }
  });

  it("two answers at the same moment for the last places: one gets them, the other hears what is left", async () => {
    for (let round = 0; round < 3; round++) {
      const { planId, code } = await host({ maxGuests: 3, plusOnesAllowed: 1 });
      const two = [await signIn(env, { guest: "Akinyi" }), await signIn(env, { guest: "Baraka" })];
      const done = await Promise.allSettled(two.map((g) =>
        g.client.call("rsvpParty", { params: { planId }, body: { linkCode: code, answer: "going", plusOnes: 1 } })));
      expect(done.filter((r) => r.status === "fulfilled")).toHaveLength(1);
      expect(done.find((r) => r.status === "rejected")).toMatchObject({ reason: { status: 409, code: "plan_full", message: "Only 1 place is left." } });
      expect((await caller(env).client.call("partyPreview", { params: { linkCode: code } })).goingCount).toBe(2);
    }
  });

  it("a host who lets in a guest with too many for the room hears how many places are left", async () => {
    const { h, planId, code } = await host({ maxGuests: 3, plusOnesAllowed: 2, approvalNeeded: true });
    const [a, b] = [await signIn(env, { guest: "Akinyi" }), await signIn(env, { guest: "Baraka" })];
    for (const [who, plusOnes] of [[a, 1], [b, 2]] as const) await who.client.call("rsvpParty", { params: { planId }, body: { linkCode: code, answer: "going", plusOnes } });
    const letIn = (who: typeof a) => h.client.call("decidePartyGuest", { params: { planId, userId: who.userId }, body: { accept: true } });
    await letIn(a);
    expect((await expectApiError(letIn(b), 409, "plan_full")).message).toBe("Only 1 place is left, and they need 3.");
    await h.client.call("updateParty", { params: { planId }, body: { maxGuests: 2 } });
    expect((await expectApiError(letIn(b), 409, "plan_full")).message).toBe("The party is full.");
  });

  it("link off: new guests get nothing, guests who answered keep their place; blocked people see an expired link", async () => {
    const { h, planId, code } = await host();
    const a = await signIn(env, { guest: "Chebet" });
    await a.client.call("rsvpParty", { params: { planId }, body: { linkCode: code, answer: "going" } });
    await h.client.call("updateParty", { params: { planId }, body: { linkOn: false } });
    await expectApiError(caller(env).client.call("partyPreview", { params: { linkCode: code } }), 404);
    const b = await signIn(env, { guest: "Dennis" });
    await expectApiError(b.client.call("getMyParty", { params: { planId }, query: { linkCode: code } }), 404);
    await expectApiError(b.client.call("rsvpParty", { params: { planId }, body: { linkCode: code, answer: "going" } }), 404);
    expect((await a.client.call("rsvpParty", { params: { planId }, body: { answer: "maybe" } })).rsvp?.answer).toBe("maybe");
    await h.client.call("updateParty", { params: { planId }, body: { linkOn: true } });

    const m = await signIn(env);
    await env.admin.sql`insert into public.blocks (blocker_id, blocked_id) values (${h.userId}, ${m.userId})`;
    await expectApiError(m.client.call("partyPreview", { params: { linkCode: code } }), 404);
    await expectApiError(m.client.call("rsvpParty", { params: { planId }, body: { linkCode: code, answer: "going" } }), 404);
  });

  it("the guest list for guests: only first names of who is going, only when the host allows", async () => {
    const { h, planId, code } = await host();
    const a = await signIn(env, { guest: "Faith" });
    const b = await signIn(env, { guest: "Imani" });
    const c = await signIn(env, { guest: "Kamau" });
    await a.client.call("rsvpParty", { params: { planId }, body: { linkCode: code, answer: "going" } });
    await b.client.call("rsvpParty", { params: { planId }, body: { linkCode: code, answer: "maybe" } });
    await c.client.call("rsvpParty", { params: { planId }, body: { linkCode: code, answer: "cant" } });
    expect((await a.client.call("getMyParty", { params: { planId } })).whoIsGoing).toBeNull();
    await h.client.call("updateParty", { params: { planId }, body: { showGuestList: true } });
    expect((await a.client.call("getMyParty", { params: { planId } })).whoIsGoing).toEqual(["Faith"]);
    // A guest who can't go sees neither the address nor the list.
    expect(await c.client.call("getMyParty", { params: { planId } })).toMatchObject({ whoIsGoing: null, address: null });
    const raw = await (await b.raw("GET", `/parties/${planId}`)).text();
    expect(raw).not.toContain("Kamau");
  });
});

describe("the host", () => {
  it("messages reach accepted guests who are coming; only the host posts", async () => {
    const { h, planId, code } = await host({ approvalNeeded: true });
    const a = await signIn(env, { guest: "Lulu" });
    const b = await signIn(env, { guest: "Moraa" });
    await a.client.call("rsvpParty", { params: { planId }, body: { linkCode: code, answer: "going" } });
    await b.client.call("rsvpParty", { params: { planId }, body: { linkCode: code, answer: "going" } });
    await h.client.call("decidePartyGuest", { params: { planId, userId: a.userId }, body: { accept: true } });
    await expectApiError(a.client.call("postPartyMessage", { params: { planId }, body: { body: "Hi" } }), 404);
    const m = await h.client.call("postPartyMessage", { params: { planId }, body: { body: "Bring a jacket, it's on the roof." } });
    expect(m.body).toBe("Bring a jacket, it's on the roof.");
    expect(await notes(a.userId, "party_message")).toBe(1);
    expect(await notes(b.userId, "party_message")).toBe(0);
    expect((await a.client.call("listPartyMessages", { params: { planId } })).messages.map((x) => x.id)).toEqual([m.id]);
    expect((await h.client.call("listPartyMessages", { params: { planId } })).messages).toHaveLength(1);
    await expectApiError(b.client.call("listPartyMessages", { params: { planId } }), 404);
    // Host messages are not Plan chat.
    const [k] = await env.admin.sql<{ kind: string }[]>`select kind from public.plan_messages where id = ${m.id}`;
    expect(k!.kind).toBe("party_update");
  });

  it("a new time or place tells guests who are coming and moves the reminders; only the host changes it", async () => {
    const { h, planId, code } = await host();
    const a = await signIn(env, { guest: "Neema" });
    await a.client.call("rsvpParty", { params: { planId }, body: { linkCode: code, answer: "going" } });
    await expectApiError(a.client.call("updateParty", { params: { planId }, body: { title: "Mine" } }), 404);
    const later = when(4);
    await expectApiError(h.client.call("updateParty", { params: { planId }, body: { window: later.window } }), 400);
    const v = await h.client.call("updateParty", { params: { planId }, body: { ...later, address: "Flat 2, Other Road (made up)", title: "Moved birthday" } });
    expect(v.party).toMatchObject({ title: "Moved birthday", planDate: later.planDate, window: later.window });
    expect(v.address).toBe("Flat 2, Other Road (made up)");
    expect(await notes(a.userId, "party_updated")).toBe(1);
    expect((await a.client.call("getMyParty", { params: { planId } })).address).toBe("Flat 2, Other Road (made up)");

    // Reminders: the old ones do nothing; the new ones reach the host and the guest.
    await env.admin.sql`update public.jobs set run_at = now() - interval '1 second', priority = 0
                         where kind = 'party.reminder' and payload ->> 'planId' = ${planId} and state = 'queued'`;
    const tick = await env.worker.tick(200);
    expect(tick.jobs.filter((j) => j.kind === "party.reminder").every((j) => j.outcome === "done")).toBe(true);
    expect(await notes(a.userId, "party_reminder")).toBe(2);
    expect(await notes(h.userId, "party_reminder")).toBe(2);
    // Removing the address works too.
    expect((await h.client.call("updateParty", { params: { planId }, body: { address: null } })).address).toBeNull();
  });

  it("calling it off tells everyone coming, hides the address from guests and closes the link", async () => {
    const { h, planId, code } = await host({ approvalNeeded: true });
    const a = await signIn(env, { guest: "Pendo" });
    const w = await signIn(env, { guest: "Rehema" });
    await a.client.call("rsvpParty", { params: { planId }, body: { linkCode: code, answer: "going" } });
    await w.client.call("rsvpParty", { params: { planId }, body: { linkCode: code, answer: "maybe" } });
    await h.client.call("decidePartyGuest", { params: { planId, userId: a.userId }, body: { accept: true } });
    await expectApiError(a.client.call("cancelParty", { params: { planId } }), 404);
    const v = await h.client.call("cancelParty", { params: { planId } });
    expect(v.party.status).toBe("cancelled");
    expect(v.address).toBe(ADDRESS);
    expect(await notes(a.userId, "party_cancelled")).toBe(1);
    expect(await notes(w.userId, "party_cancelled")).toBe(1);
    expect(await a.client.call("getMyParty", { params: { planId } })).toMatchObject({ address: null, venue: null, party: { status: "cancelled" } });
    await expectApiError(caller(env).client.call("partyPreview", { params: { linkCode: code } }), 404);
    await expectApiError(a.client.call("rsvpParty", { params: { planId }, body: { answer: "maybe" } }), 409, "plan_closed");
    await expectApiError(h.client.call("updateParty", { params: { planId }, body: { title: "Back on" } }), 409, "plan_closed");
    await expectApiError(h.client.call("postPartyMessage", { params: { planId }, body: { body: "Hi" } }), 409, "plan_closed");
    expect((await h.client.call("cancelParty", { params: { planId } })).party.status).toBe("cancelled");
    // Reminders do nothing for a party that was called off.
    await env.admin.sql`update public.jobs set run_at = now() - interval '1 second', priority = 0
                         where kind = 'party.reminder' and payload ->> 'planId' = ${planId} and state = 'queued'`;
    await env.worker.tick(200);
    expect(await notes(a.userId, "party_reminder")).toBe(0);
  });
});

describe("reports", () => {
  it("anyone with the link can report a party once; the report goes to moderation", async () => {
    const { planId, code } = await host();
    const r = await signIn(env, { guest: "Sanaa" });
    await expectApiError(r.client.call("reportParty", { params: { planId }, body: { reason: "spam" } }), 404);
    const one = await r.client.call("reportParty", { params: { planId }, body: { reason: "safety", details: "Looks like a scam.", linkCode: code } });
    const two = await r.client.call("reportParty", { params: { planId }, body: { reason: "spam", linkCode: code } });
    expect(two.reportId).toBe(one.reportId);
    const [row] = await env.admin.sql<{ targetTable: string; targetId: string; reason: string; status: string }[]>`
      select target_table, target_id, reason, status from public.reports where id = ${one.reportId}`;
    expect(row).toEqual({ targetTable: "party_details", targetId: planId, reason: "safety: Looks like a scam.", status: "open" });
  });

  it("saves the category and due times, so a safety worry is not last in the staff list", async () => {
    const { planId, code } = await host();
    const want = { safety: ["safety", 24, null], harassment: ["harm", 24, 1], spam: ["spam", 48, null], other: ["other", 48, null] } as const;
    for (const [reason, [category, due, first]] of Object.entries(want)) {
      const r = await signIn(env, { guest: "Sanaa" });
      const { reportId } = await r.client.call("reportParty", { params: { planId }, body: { reason: reason as keyof typeof want, linkCode: code } });
      const [row] = await env.admin.sql`
        select category, source, round(extract(epoch from due_by - created_at) / 3600)::int as due,
               round(extract(epoch from first_look_by - created_at) / 3600)::int as first from public.reports where id = ${reportId}`;
      expect(row).toEqual({ category, source: "user", due, first });
    }
  });

  it("moves an open report up when the same person adds a safety worry, and keeps every word", async () => {
    const { planId, code } = await host();
    const r = await signIn(env, { guest: "Sanaa" });
    const send = (reason: "spam" | "safety" | "harassment", details?: string) =>
      r.client.call("reportParty", { params: { planId }, body: { reason, linkCode: code, ...(details ? { details } : {}) } });
    const one = await send("spam", "Sells tickets");
    expect((await send("safety", "Drinks are being spiked")).reportId).toBe(one.reportId);
    await send("harassment", "The host threatens people");
    await send("harassment", "The host threatens people");
    const rows = await env.admin.sql<{ reason: string; note: string; category: string; due: number }[]>`
      select reason, note, category, round(extract(epoch from due_by - created_at) / 3600)::int as due from public.reports where target_id = ${planId}`;
    expect(rows).toEqual([{ reason: "safety: Drinks are being spiked", note: "Also: spam: Sells tickets\nAlso: harassment: The host threatens people", category: "safety", due: 24 }]);
  });

  it("files one report when several arrive at once, and a new one after a decision", async () => {
    const { planId, code } = await host();
    const r = await signIn(env, { guest: "Sanaa" });
    const send = () => r.client.call("reportParty", { params: { planId }, body: { reason: "safety", linkCode: code } });
    const ids = new Set((await Promise.all([send(), send(), send()])).map((x) => x.reportId));
    expect(ids.size).toBe(1);
    await env.admin.sql`update public.reports set status = 'dismissed' where target_id = ${planId}`;
    expect(ids.has((await send()).reportId)).toBe(false);
  });
});

describe("pxrep: a report that grows", () => {
  const sender = async () => {
    const { planId, code } = await host();
    const r = await signIn(env, { guest: "Sanaa" });
    const send = (reason: "spam" | "safety" | "harassment", details?: string) =>
      r.client.call("reportParty", { params: { planId }, body: { reason, linkCode: code, ...(details ? { details } : {}) } });
    const rows = () => env.admin.sql<{ reason: string; note: string | null; category: string; status: string; due: number; first: number | null }[]>`
      select reason, note, category, status, round(extract(epoch from due_by - now()) / 3600)::int as due,
             round(extract(epoch from first_look_by - now()) / 3600)::int as first
        from public.reports where target_id = ${planId} order by created_at`;
    return { planId, send, rows };
  };

  it("gives harassment added to a safety report its first look within the hour", async () => {
    const { send, rows } = await sender();
    await send("safety", "Drinks are being spiked");
    expect((await rows())[0]!.first).toBeNull();
    await send("harassment", "The host threatens people");
    expect(await rows()).toMatchObject([{ category: "safety", first: 1 }]);
  });

  it("keeps a reason without words although an earlier message mentions it", async () => {
    const a = await sender();
    await a.send("harassment", "He ignores safety");
    await a.send("safety");
    await a.send("safety");
    expect(await a.rows()).toMatchObject([{ reason: "harassment: He ignores safety", note: "Also: safety", category: "harm" }]);

    const b = await sender();
    await b.send("safety", "harassment by the door staff");
    await b.send("harassment");
    await b.send("harassment");
    expect(await b.rows()).toMatchObject([{ reason: "safety: harassment by the door staff", note: "Also: harassment", first: 1 }]);

    // The same report sent again adds nothing.
    await b.send("safety", "harassment by the door staff");
    expect((await b.rows())[0]!.note).toBe("Also: harassment");
  });

  it("takes harassment on a full safety report, with its first look within the hour", async () => {
    const { send, rows } = await sender();
    for (let i = 1; i <= 8; i++) await send("safety", `${i}`.repeat(500));
    await expectApiError(send("safety", "9".repeat(500)), 409);
    await send("harassment", "h".repeat(500));
    const [row] = await rows();
    expect(row).toMatchObject({ category: "safety", first: 1 });
    expect(row!.note).toContain(`Also: harassment: ${"h".repeat(500)}`);
  });

  it("never makes a report due later when it moves up, and keeps long words whole", async () => {
    const { planId, send, rows } = await sender();
    await send("spam", "x".repeat(500));
    await env.admin.sql`update public.reports set due_by = now() + interval '8 hours' where target_id = ${planId}`;
    await send("harassment", "y".repeat(500));
    await send("safety", "z".repeat(500));
    const [row] = await rows();
    expect(row).toMatchObject({ category: "harm", due: 8, first: 1, reason: `harassment: ${"y".repeat(500)}` });
    for (const c of ["x", "z"]) expect(row!.note).toContain(c.repeat(500));
  });

  it("files a new report when the old one is decided while the safety worry is being saved", async () => {
    const { planId, send, rows } = await sender();
    await send("spam");
    let sent!: ReturnType<typeof send>;
    await env.admin.sql.begin(async (tx) => {
      await tx`update public.reports set status = 'dismissed' where target_id = ${planId}`;
      sent = send("safety", "Drinks are being spiked");
      // Decided for good only once the worry is waiting for the row this decision holds.
      for (let i = 0; ; i++) {
        const [w] = await env.admin.sql<{ n: number }[]>`
          select count(*)::int as n from pg_locks where not granted and pid in (select pid from pg_stat_activity where datname = current_database())`;
        if (w!.n > 0) break;
        if (i > 200) throw new Error("the report never waited for the decision");
        await new Promise((done) => setTimeout(done, 20));
      }
    });
    await sent;
    expect((await rows()).map((x) => [x.reason, x.status])).toEqual([["spam", "dismissed"], ["safety: Drinks are being spiked", "open"]]);
  });
});

describe("review round 1", () => {
  it("a guest the host blocks after they answered loses the address, the venue, the messages and the reminders", async () => {
    const [placeId] = await seedPlaces(env, 1);
    const { h, planId, code } = await host({ placeId });
    const g = await signIn(env);
    await g.client.call("rsvpParty", { params: { planId }, body: { linkCode: code, answer: "going" } });
    expect((await g.client.call("getMyParty", { params: { planId } })).address).toBe(ADDRESS);
    await env.admin.sql`insert into public.blocks (blocker_id, blocked_id) values (${h.userId}, ${g.userId})`;
    await expectApiError(g.client.call("getMyParty", { params: { planId } }), 404);
    await expectApiError(g.client.call("rsvpParty", { params: { planId }, body: { answer: "maybe" } }), 404);
    await expectApiError(g.client.call("listPartyMessages", { params: { planId } }), 404);
    const [a] = await env.admin.sql<{ a: string | null }[]>`select private.party_address_for(${planId}::uuid, ${g.userId}::uuid) as a`;
    expect(a!.a).toBeNull();
    await h.client.call("postPartyMessage", { params: { planId }, body: { body: "New gate code." } });
    await h.client.call("updateParty", { params: { planId }, body: { address: "Somewhere else (made up)" } });
    expect(await notes(g.userId, "party_message")).toBe(0);
    expect(await notes(g.userId, "party_updated")).toBe(0);
  });

  it("strangers cannot use up the host's daily message limit", async () => {
    const { h, planId } = await host();
    const s = await signIn(env);
    for (let i = 0; i < 12; i++) await expectApiError(s.client.call("postPartyMessage", { params: { planId }, body: { body: "spam" } }), 404);
    expect((await h.client.call("postPartyMessage", { params: { planId }, body: { body: "Still on!" } })).body).toBe("Still on!");
  });

  it("after the RSVP deadline the host can still move the time and save the full form", async () => {
    const { h, planId, view } = await host();
    await env.admin.sql`update public.party_details set rsvp_deadline = now() - interval '1 hour' where plan_id = ${planId}`;
    const same = { planDate: view.party.planDate, window: view.party.window };
    const [d] = await env.admin.sql<{ dl: Date }[]>`select rsvp_deadline as dl from public.party_details where plan_id = ${planId}`;
    const dl = d!.dl;
    // The whole form, old deadline included.
    expect((await h.client.call("updateParty", { params: { planId }, body: { ...same, rsvpDeadline: dl.toISOString(), title: "Test birthday!", showGuestList: true } })).party.title).toBe("Test birthday!");
    const later = { start: new Date(Date.parse(view.party.window.start) + 3600_000).toISOString(), end: new Date(Date.parse(view.party.window.end) + 3600_000).toISOString() };
    expect((await h.client.call("updateParty", { params: { planId }, body: { planDate: view.party.planDate, window: later } })).party.window).toEqual(later);
    // A deadline left after the new start is refused.
    await env.admin.sql`update public.party_details set rsvp_deadline = ${later.start}::timestamptz - interval '10 minutes' where plan_id = ${planId}`;
    const earlier = { start: new Date(Date.parse(later.start) - 2 * 3600_000).toISOString(), end: later.end };
    await expectApiError(h.client.call("updateParty", { params: { planId }, body: { planDate: view.party.planDate, window: earlier } }), 400);
  });

  it("switching approval off lets waiting guests in, oldest first, inside the guest limit", async () => {
    const { h, planId, code } = await host({ approvalNeeded: true, maxGuests: 2, plusOnesAllowed: 1 });
    const a = await signIn(env, { guest: "Ann" });
    const b = await signIn(env, { guest: "Ben" });
    const c = await signIn(env, { guest: "Cate" });
    await a.client.call("rsvpParty", { params: { planId }, body: { linkCode: code, answer: "going", plusOnes: 1 } });
    await b.client.call("rsvpParty", { params: { planId }, body: { linkCode: code, answer: "going" } });
    await c.client.call("rsvpParty", { params: { planId }, body: { linkCode: code, answer: "maybe" } });
    await h.client.call("updateParty", { params: { planId }, body: { approvalNeeded: false } });
    const list = await h.client.call("listPartyGuests", { params: { planId } });
    const by = Object.fromEntries(list.guests.map((g) => [g.firstName, g.accepted]));
    expect(by).toEqual({ Ann: true, Ben: false, Cate: true });
    expect(await notes(a.userId, "party_accepted")).toBe(1);
    expect(await notes(b.userId, "party_accepted")).toBe(0);
    expect((await a.client.call("getMyParty", { params: { planId } })).address).toBe(ADDRESS);
  });

  it("fewer plus-ones allowed trims answers; an unchanged address tells nobody; a new time tells waiting guests too", async () => {
    const { h, planId, code } = await host({ approvalNeeded: true, plusOnesAllowed: 2 });
    const a = await signIn(env, { guest: "Dora" });
    const w = await signIn(env, { guest: "Eli" });
    await a.client.call("rsvpParty", { params: { planId }, body: { linkCode: code, answer: "going", plusOnes: 2 } });
    await w.client.call("rsvpParty", { params: { planId }, body: { linkCode: code, answer: "going" } });
    await h.client.call("decidePartyGuest", { params: { planId, userId: a.userId }, body: { accept: true } });
    await h.client.call("updateParty", { params: { planId }, body: { plusOnesAllowed: 1, address: ADDRESS } });
    expect((await a.client.call("getMyParty", { params: { planId } })).rsvp?.plusOnes).toBe(1);
    // Told once: about the trimmed plus-one, not about the unchanged address.
    expect(await notes(a.userId, "party_updated")).toBe(1);
    const later = when(5);
    await h.client.call("updateParty", { params: { planId }, body: later });
    expect(await notes(a.userId, "party_updated")).toBe(2);
    expect(await notes(w.userId, "party_updated")).toBe(1);
  });

  it("after a call-off, accepted guests can still read the host's messages", async () => {
    const { h, planId, code } = await host();
    const a = await signIn(env, { guest: "Fred" });
    await a.client.call("rsvpParty", { params: { planId }, body: { linkCode: code, answer: "going" } });
    await h.client.call("postPartyMessage", { params: { planId }, body: { body: "Sorry, the venue flooded." } });
    await h.client.call("cancelParty", { params: { planId } });
    expect((await a.client.call("listPartyMessages", { params: { planId } })).messages[0]?.body).toBe("Sorry, the venue flooded.");
    expect((await a.client.call("getMyParty", { params: { planId } })).address).toBeNull();
  });

  it("a host who deletes their account calls the party off; guests are told and lose the address", async () => {
    const { h, planId, code } = await host();
    const a = await signIn(env, { guest: "Gift" });
    await a.client.call("rsvpParty", { params: { planId }, body: { linkCode: code, answer: "going" } });
    await env.admin.sql`select private.delete_account(${h.userId}::uuid, true)`;
    const v = await a.client.call("getMyParty", { params: { planId } });
    expect(v).toMatchObject({ address: null, party: { status: "cancelled" } });
    expect(await notes(a.userId, "party_cancelled")).toBe(1);
  });
});

describe("review round 2", () => {
  it("a blocked guest frees their seat and leaves who's going", async () => {
    const { h, planId, code } = await host({ maxGuests: 3, plusOnesAllowed: 2, showGuestList: true });
    const b = await signIn(env, { guest: "Hawa" });
    const o = await signIn(env, { guest: "Ivy" });
    await b.client.call("rsvpParty", { params: { planId }, body: { linkCode: code, answer: "going", plusOnes: 2 } });
    await o.client.call("rsvpParty", { params: { planId }, body: { linkCode: code, answer: "maybe" } });
    expect((await o.client.call("getMyParty", { params: { planId } })).whoIsGoing).toEqual(["Hawa"]);
    await env.admin.sql`insert into public.blocks (blocker_id, blocked_id) values (${h.userId}, ${b.userId})`;
    const v = await o.client.call("getMyParty", { params: { planId } });
    expect(v.whoIsGoing).toEqual([]);
    expect(v.party).toMatchObject({ goingCount: 0, joinable: true });
    expect((await o.client.call("rsvpParty", { params: { planId }, body: { answer: "going", plusOnes: 2 } })).party.goingCount).toBe(3);
    expect((await b.client.call("listMyParties")).parties.some((p) => p.planId === planId)).toBe(false);
  });

  it("guests whose plus-ones are trimmed are told", async () => {
    const { h, planId, code } = await host({ plusOnesAllowed: 2 });
    const a = await signIn(env, { guest: "Jabali" });
    const z = await signIn(env, { guest: "Kioko" });
    await a.client.call("rsvpParty", { params: { planId }, body: { linkCode: code, answer: "going", plusOnes: 2 } });
    await z.client.call("rsvpParty", { params: { planId }, body: { linkCode: code, answer: "going" } });
    await h.client.call("updateParty", { params: { planId }, body: { plusOnesAllowed: 1 } });
    const [n] = await env.admin.sql<{ payload: { what: string[] } }[]>`select payload from public.notifications where user_id = ${a.userId} and type = 'party_updated'`;
    expect(n!.payload.what).toEqual(["plus_ones"]);
    expect(await notes(z.userId, "party_updated")).toBe(0);
  });

  it("a host who deletes their account after the party leaves it as it was", async () => {
    const { h, planId, code } = await host();
    const a = await signIn(env, { guest: "Lilian" });
    await a.client.call("rsvpParty", { params: { planId }, body: { linkCode: code, answer: "going" } });
    await env.admin.sql`update public.plans set proposed_window = tstzrange(now() - interval '2 days', now() - interval '1 day 20 hours', '[)'),
                         plan_date = current_date - 2 where id = ${planId}`;
    await env.admin.sql`select private.delete_account(${h.userId}::uuid, true)`;
    const [p] = await env.admin.sql<{ status: string }[]>`select status from public.plans where id = ${planId}`;
    expect(p!.status).toBe("gathering");
    expect(await notes(a.userId, "party_cancelled")).toBe(0);
  });
});
