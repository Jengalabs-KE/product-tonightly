/**
 * ps34 (plan/19 3b.3, P3b 3b.3): made-up groups of 1, 3 and 12 people (guests included where the
 * size allows) go from "start a plan" to "It's on" with a confirmed demo booking, by Simply decide and
 * by the full vote, with no dead ends. Needs the database (run with TEST_DB_NAME set).
 *
 * Every name and place here is made up. The booking is the organiser's own call ("They said yes"):
 * no message or call goes anywhere.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { caller, expectApiError, type TestEnv } from "../helpers";
import { BAOBAB, JACARANDA, KITO, person, places, scenarioEnv, tableDay, type Who } from "../scenarios/driver";

let env: TestEnv;
beforeAll(async () => {
  env = await scenarioEnv();
});
afterAll(async () => env.close());

type Guest = { token: string; client: ReturnType<typeof caller>["client"] };

interface Group {
  org: Who;
  members: Who[];
  guests: Guest[];
  named: number;
  planId: string;
  linkCode: string;
  places: string[];
  pitch(placeId: string): string;
}

const FIRST = ["Asha", "Bwire", "Chao", "Dede", "Eko", "Fumo", "Gita", "Hapo", "Imani", "Jabu", "Kesi"];

/** A made-up group: the organiser, members, light guests (by the link) and named guests (by the organiser). */
async function group(size: number, mix: { lightGuests: number; namedGuests: number }, mode: "simple" | "open"): Promise<Group> {
  const ids = await places(env, [KITO, BAOBAB, JACARANDA]);
  const org = await person(env, "Wanjiru");
  const day = tableDay();
  const { plan } = await org.client.call("createPlan", {
    body: { occasion: "dinner", ...day, preset: "simple", ...(mode === "open" ? { mode } : {}), options: ids },
  });
  const memberCount = size - 1 - mix.lightGuests - mix.namedGuests;
  const members: Who[] = [];
  for (let i = 0; i < memberCount; i++) {
    const m = await person(env, FIRST[i]!);
    await m.client.call("joinPlan", { body: { linkCode: plan.linkCode! } });
    members.push(m);
  }
  const guests: Guest[] = [];
  for (let i = 0; i < mix.lightGuests; i++) {
    const j = await caller(env).client.call("joinGuestPlan", { params: { linkCode: plan.linkCode! }, body: { firstName: `Guest${i + 1}` } });
    guests.push({ token: j.token, client: caller(env, { headers: { "x-guest-token": j.token } }).client });
  }
  for (let i = 0; i < mix.namedGuests; i++) {
    await org.client.call("addNamedGuest", { params: { planId: plan.id }, body: { firstName: `Plusone${i + 1}` } });
  }
  const { pitches } = await org.client.call("listPitches", { params: { planId: plan.id } });
  const pitch = (placeId: string) => pitches.find((p) => p.placeId === placeId)!.id;
  return { org, members, guests, named: mix.namedGuests, planId: plan.id, linkCode: plan.linkCode!, places: ids, pitch };
}

async function view(who: Who, planId: string) {
  return (await who.client.call("getPlan", { params: { planId } })).plan;
}

async function status(planId: string): Promise<string> {
  const [p] = await env.admin.sql<{ status: string }[]>`select status from public.plans where id = ${planId}`;
  return p!.status;
}

async function raw<T>(who: Who, method: string, path: string, want: number, body?: unknown): Promise<T> {
  const res = await who.raw(method, path, body);
  const text = await res.text();
  if (res.status !== want) throw new Error(`${method} ${path}: expected ${want}, got ${res.status} ${text}`);
  return JSON.parse(text) as T;
}

/** The organiser books the decided place by their own call and says "They said yes": "Confirmed by you". */
async function bookAndConfirm(g: Group, partySize: number): Promise<void> {
  const [p] = await env.admin.sql<{ placeId: string; at: Date }[]>`
    select x.place_id, lower(coalesce(p.agreed_window, p.proposed_window)) as at
      from public.plans p join public.pitches x on x.id = p.decided_pitch_id where p.id = ${g.planId}`;
  const made = await raw<{ booking: { id: string; state: string } }>(g.org, "POST", `/plans/${g.planId}/bookings/self`, 201,
    { route: "call", placeId: p!.placeId, slot: p!.at.toISOString(), partySize });
  expect(made.booking.state).toBe("handed_off");
  // A member cannot answer for the venue: only the organiser books (R5).
  if (g.members[0]) await raw(g.members[0], "POST", `/plans/${g.planId}/bookings/${made.booking.id}/answer`, 403, { answer: "yes" });
  const yes = await raw<{ booking: { state: string; label: string } }>(g.org, "POST", `/plans/${g.planId}/bookings/${made.booking.id}/answer`, 200, { answer: "yes" });
  expect(yes.booking).toMatchObject({ state: "confirmed", label: "Confirmed by you" });
  expect(await status(g.planId)).toBe("booked");
}

/** Everyone who can vote picks (Simple mode) or votes on every place (open vote). */
async function everyoneAnswers(g: Group, mode: "simple" | "open", favourite: (i: number) => string): Promise<void> {
  const voters = [g.org, ...g.members];
  for (const [i, who] of voters.entries()) {
    if (mode === "simple") await who.client.call("castVote", { params: { planId: g.planId, pitchId: g.pitch(favourite(i)) }, body: { value: "in" } });
    else
      for (const placeId of g.places)
        await who.client.call("castVote", { params: { planId: g.planId, pitchId: g.pitch(placeId) }, body: { value: placeId === favourite(i) ? "in" : "maybe" } });
  }
  for (const [i, guest] of g.guests.entries()) {
    const n = voters.length + i;
    if (mode === "simple") await guest.client.call("voteGuestPlan", { params: { linkCode: g.linkCode }, body: { pitchId: g.pitch(favourite(n)), value: "in" } });
    else
      for (const placeId of g.places)
        await guest.client.call("voteGuestPlan", { params: { linkCode: g.linkCode }, body: { pitchId: g.pitch(placeId), value: placeId === favourite(n) ? "in" : "maybe" } });
  }
}

const SIZES = [
  { size: 1, lightGuests: 0, namedGuests: 0 },
  { size: 3, lightGuests: 1, namedGuests: 0 },
  { size: 12, lightGuests: 3, namedGuests: 2 },
];

describe("ps34: groups of 1, 3 and 12 reach \"It's on\" with a confirmed booking", () => {
  for (const s of SIZES) {
    it(`Simply decide, a group of ${s.size}${s.lightGuests + s.namedGuests ? " with guests" : ""}: picks, a reject brings the second best, the organiser confirms and books`, async () => {
      const g = await group(s.size, s, "simple");
      const [A, B] = g.places as [string, string, string];
      // Before everyone answered there is a leader but no result.
      if (s.size > 1) {
        await g.org.client.call("castVote", { params: { planId: g.planId, pitchId: g.pitch(A) }, body: { value: "in" } });
        const early = (await view(g.org, g.planId)).loop!.result!;
        expect(early).toMatchObject({ ready: false, because: "waiting", winner: null, next: { kind: "wait_for_votes" } });
      }
      await everyoneAnswers(g, "simple", () => A);
      let r = (await view(g.org, g.planId)).loop!.result!;
      expect(r).toMatchObject({ ready: true, because: "all_voted", winner: { pitchId: g.pitch(A), name: "Kito Grill" }, next: { kind: "organiser_confirm", who: "organiser" } });
      expect(r.reason).toMatch(/^Kito Grill won\./);
      expect(r.runnerUp).not.toBeNull();

      if (g.members[0]) {
        // "Not this one" on the leader: the second best comes up, with its reason and a runner-up.
        const asker = g.members[0];
        await asker.client.call("rejectOption", { params: { planId: g.planId, pitchId: g.pitch(A) } });
        await asker.client.call("castVote", { params: { planId: g.planId, pitchId: g.pitch(B) }, body: { value: "in" } });
        r = (await view(g.org, g.planId)).loop!.result!;
        expect(r.ready).toBe(true);
        expect(r.winner!.pitchId).toBe(g.pitch(B));
        expect(r.reason).toMatch(/^Kito Grill was turned down, so Baobab Terrace, the next best, comes up\./);
        expect(r.turnedDown).toEqual([g.pitch(A)]);
        // Only the organiser confirms (R5).
        await expectApiError(asker.client.call("lockPlan", { params: { planId: g.planId } }), 403, "forbidden");
      }
      const winner = s.size > 1 ? B : A;
      const { result } = await g.org.client.call("lockPlan", { params: { planId: g.planId } });
      expect(result.winningPitchId).toBe(g.pitch(winner));
      expect(await status(g.planId)).toBe("locked");
      const after = (await view(g.org, g.planId)).loop!.result!;
      expect(after).toMatchObject({ phase: "decided", next: { kind: "book", pitchId: g.pitch(winner) } });
      await bookAndConfirm(g, s.size);
    });

    it(`The full vote, a group of ${s.size}${s.lightGuests + s.namedGuests ? " with guests" : ""}: join and pitch until the organiser's time, then the vote decides when all have voted`, async () => {
      const g = await group(s.size, s, "open");
      const [A, , C] = g.places as [string, string, string];
      const until = new Date(Date.now() + 30 * 60_000).toISOString();
      await g.org.client.call("updatePlan", { params: { planId: g.planId }, body: { pitchUntil: until } });
      const pitching = (await view(g.org, g.planId)).loop!;
      expect(pitching.pitchUntil).toBe(until);
      expect(pitching.result).toMatchObject({ ready: false, because: "join_pitch", phase: "join_pitch", next: { kind: "wait_for_pitches", until } });
      // Nobody votes while join and pitch runs: a member, a guest, or the organiser.
      await expectApiError(g.org.client.call("castVote", { params: { planId: g.planId, pitchId: g.pitch(A) }, body: { value: "in" } }), 409, "conflict");
      if (g.guests[0])
        await expectApiError(g.guests[0].client.call("voteGuestPlan", { params: { linkCode: g.linkCode }, body: { pitchId: g.pitch(A), value: "in" } }), 409, "conflict");
      // The organiser's time comes.
      await env.admin.sql`update public.plans set settings = settings || jsonb_build_object('pitch_until', to_json(now() - interval '1 second') #>> '{}')
                           where id = ${g.planId}`;
      await everyoneAnswers(g, "open", (i) => (i % 3 === 2 ? C : A));
      const r = (await view(g.org, g.planId)).loop!.result!;
      expect(r).toMatchObject({ ready: true, because: "all_voted", phase: "vote", winner: { pitchId: g.pitch(A) }, next: { kind: "organiser_confirm" } });
      expect(r.reason).toMatch(/^Kito Grill won\./);
      expect(r.runnerUp).not.toBeNull();
      if (g.members[0]) await expectApiError(g.members[0].client.call("lockPlan", { params: { planId: g.planId } }), 403, "forbidden");
      const { result } = await g.org.client.call("lockPlan", { params: { planId: g.planId } });
      expect(result.winningPitchId).toBe(g.pitch(A));
      await bookAndConfirm(g, s.size);
    });
  }
});

describe("ps34: join and pitch closes at the organiser's time", () => {
  it("a friend's suggestion is refused after it; the time must be before the cutoff; Simple mode has none", async () => {
    const g = await group(3, { lightGuests: 0, namedGuests: 0 }, "open");
    await expectApiError(g.org.client.call("updatePlan", { params: { planId: g.planId }, body: { pitchUntil: new Date(Date.now() - 60_000).toISOString() } }), 400, "bad_request");
    const [p] = await env.admin.sql<{ deadline: Date }[]>`select deadline from public.plans where id = ${g.planId}`;
    await expectApiError(g.org.client.call("updatePlan", { params: { planId: g.planId }, body: { pitchUntil: new Date(p!.deadline.getTime() + 60_000).toISOString() } }), 400, "bad_request");
    await g.org.client.call("updatePlan", { params: { planId: g.planId }, body: { pitchUntil: new Date(Date.now() + 20 * 60_000).toISOString() } });
    // Members still add a place while it runs.
    const extra = await places(env, [{ name: "Mvule Garden" }, { name: "Neema Deck" }]);
    await g.members[0]!.client.call("createPitch", { params: { planId: g.planId }, body: { placeId: extra[0]! } });
    await env.admin.sql`update public.plans set settings = settings || jsonb_build_object('pitch_until', to_json(now() - interval '1 second') #>> '{}')
                         where id = ${g.planId}`;
    await expectApiError(g.members[1]!.client.call("createPitch", { params: { planId: g.planId }, body: { placeId: extra[1]! } }), 409, "plan_closed");
    const simple = await group(3, { lightGuests: 0, namedGuests: 0 }, "simple");
    await expectApiError(simple.org.client.call("updatePlan", { params: { planId: simple.planId }, body: { pitchUntil: new Date(Date.now() + 20 * 60_000).toISOString() } }), 409, "conflict");
  });
});

describe("ps34: Simply decide with nothing left is not a dead end", () => {
  it("every option turned down: no winner, the organiser is offered new options, opening the vote or just picking", async () => {
    const g = await group(3, { lightGuests: 0, namedGuests: 0 }, "simple");
    for (const placeId of g.places) await g.members[0]!.client.call("rejectOption", { params: { planId: g.planId, pitchId: g.pitch(placeId) } });
    // Saying it again tells the organiser nothing new.
    await g.members[0]!.client.call("rejectOption", { params: { planId: g.planId, pitchId: g.pitch(g.places[0]!) } });
    const [told] = await env.admin.sql<{ n: number }[]>`
      select count(*)::int as n from public.notifications where type = 'plan_option_turned_down' and payload ->> 'planId' = ${g.planId}`;
    expect(told!.n).toBe(g.places.length);
    await env.admin.sql`update public.plans set deadline = now() - interval '1 minute', settings = settings || '{"custom_deadline": true}'::jsonb where id = ${g.planId}`;
    const r = (await view(g.org, g.planId)).loop!.result!;
    expect(r.winner).toBeNull();
    expect(r.next).toMatchObject({ kind: "offer_new_options", who: "organiser", also: ["open_vote", "just_pick"] });
    expect(r.turnedDown.sort()).toEqual(g.places.map((p) => g.pitch(p)).sort());
    await expectApiError(g.org.client.call("lockPlan", { params: { planId: g.planId } }), 409, "conflict");
    // "Just pick" still works.
    await g.org.client.call("updatePlan", { params: { planId: g.planId }, body: { lock: { pitchId: g.pitch(g.places[1]!), how: "pick" } } });
    expect(await status(g.planId)).toBe("locked");
  });

  it("\"Not this one\" is for people in a Simple-mode plan only", async () => {
    const g = await group(3, { lightGuests: 0, namedGuests: 0 }, "open");
    await expectApiError(g.members[0]!.client.call("rejectOption", { params: { planId: g.planId, pitchId: g.pitch(g.places[0]!) } }), 409, "conflict");
    const stranger = await person(env, "Outsider");
    await expectApiError(stranger.client.call("rejectOption", { params: { planId: g.planId, pitchId: g.pitch(g.places[0]!) } }), 404);
  });
});
