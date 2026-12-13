/**
 * A pitch whose place or event has been hidden or taken down since it was added: a member's vote on
 * it is refused, and it cannot become a Plan's place, whoever or whatever locks the Plan. A Plan
 * already decided keeps what it decided on. What a member is told they may still pitch follows what
 * the add call does. Things to do are in guest-gone-pitches.test.ts and the
 * thing-to-do tests. Needs the test database. Every name and place here is made up.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { expectApiError, passDeadline, seedEvent, seedPlaces, signIn, testEnv, tomorrowEvening, type TestEnv } from "../helpers";
// After the helpers, which load the app first: the other order trips an import cycle.
import { DbHuddleClient } from "../../src/modules/whatsapp/adapters";

let env: TestEnv;
beforeAll(async () => {
  env = await testEnv();
});
afterAll(async () => env.close());

type Target = { placeId: string } | { eventId: string };
const idOf = (t: Target) => ("placeId" in t ? t.placeId : t.eventId);

const kinds = {
  place: async (): Promise<Target> => ({ placeId: (await seedPlaces(env, 1))[0]! }),
  event: async (): Promise<Target> => {
    const eventId = await seedEvent(env, (await seedPlaces(env, 1))[0]!);
    // seedEvent runs from "now", so whether it falls in the Plan's window depends on the time of day the
    // tests run. Put it inside tomorrow evening's window, as the Plans here use.
    const { proposedWindow: w } = tomorrowEvening();
    const day = w.start.slice(0, 10);
    await env.admin.sql`update public.events set starts_at = ${`${day}T17:00:00Z`}, ends_at = ${`${day}T18:30:00Z`} where id = ${eventId}`;
    return { eventId };
  },
};

async function hide(t: Target): Promise<void> {
  if ("placeId" in t) await env.admin.sql`update public.places set listing_status = 'hidden' where id = ${t.placeId}`;
  else await env.admin.sql`update public.events set listing_status = 'hidden' where id = ${t.eventId}`;
}

type Flow = "simple" | "open" | "older";
type Member = Awaited<ReturnType<typeof signIn>>;

/** A Plan with an organiser and `friends` members, and one pitch per target. */
async function planWith(flow: Flow, targets: Target[], friends = 2) {
  const org = await signIn(env);
  const at = tomorrowEvening();
  const { plan } = await org.client.call("createPlan", {
    body: flow === "older"
      ? { occasion: "dinner", ...at }
      : {
          occasion: "dinner", preset: "simple", mode: flow,
          request: { planDate: at.planDate, window: at.proposedWindow, headCount: 4, cards: targets },
        },
  });
  if (flow === "older") for (const t of targets) await org.client.call("createPitch", { params: { planId: plan.id }, body: t });
  const others: Member[] = [];
  for (let i = 0; i < friends; i++) {
    const m = await signIn(env);
    await m.client.call("joinPlan", { body: { linkCode: plan.linkCode! } });
    others.push(m);
  }
  const { pitches } = await org.client.call("listPitches", { params: { planId: plan.id } });
  const pitch = (t: Target) => pitches.find((p) => p.placeId === idOf(t) || p.eventId === idOf(t))!.id;
  const say = (who: Member, t: Target, value: "in" | "pass" = "in", via?: "list" | "swipe") =>
    who.client.call("castVote", { params: { planId: plan.id, pitchId: pitch(t) }, body: { value, ...(via ? { via } : {}) } });
  return { flow, org, others, planId: plan.id, pitch, say };
}

const planRow = async (planId: string) => {
  const [p] = await env.admin.sql<{ status: string; decidedPitchId: string | null }[]>`
    select status, decided_pitch_id from public.plans where id = ${planId}`;
  return p!;
};

/** Three friends, with `a` ahead of `b`. */
async function split(p: Awaited<ReturnType<typeof planWith>>, a: Target, b: Target): Promise<void> {
  for (const [i, m] of p.others.entries()) {
    // Simple mode takes one pick each and no "pass".
    if (p.flow === "simple") {
      await p.say(m, i < 2 ? a : b);
      continue;
    }
    // Everyone answers on both, so the older flow has enough votes.
    await p.say(m, a);
    await p.say(m, b, i === 1 ? "pass" : "in");
  }
}

/** Passes the deadline, then the organiser's half hour, running the worker after each. */
async function runTimers(planId: string): Promise<void> {
  // The newer flow works its cutoff out from the Plan unless the organiser set one.
  await env.admin.sql`update public.plans set settings = settings || '{"custom_deadline": true}' where id = ${planId}`;
  await passDeadline(env, planId);
  await env.worker.tick();
  await env.admin.sql`update public.plans set deadline = now() - interval '31 minutes' where id = ${planId}`;
  await env.admin.sql`update public.job_timers set due_at = now() - interval '1 minute'
                       where target_id = ${planId} and fired_at is null and kind in ('plan_deadline', 'plan_lock_confirm')`;
  await env.worker.tick();
}

describe("a member's vote on a taken-down place or event", () => {
  for (const flow of ["simple", "open", "older"] as const) {
    for (const [kind, seed] of Object.entries(kinds)) {
      it(`${flow}, ${kind}: refused from the list and the swipe card; the other pitch still takes it`, async () => {
        const [gone, kept] = [await seed(), await kinds.place()];
        const p = await planWith(flow, [gone, kept]);
        await hide(gone);
        for (const via of ["list", "swipe"] as const) await expectApiError(p.say(p.others[0]!, gone, "in", via), 404, "not_found");
        const [v] = await env.admin.sql<{ n: number }[]>`select count(*)::int as n from public.votes where pitch_id = ${p.pitch(gone)}`;
        expect(v!.n).toBe(0);
        await p.say(p.others[0]!, kept);
      });
    }
  }
});

describe("a taken-down place or event cannot win", () => {
  for (const flow of ["simple", "open", "older"] as const) {
    for (const [kind, seed] of Object.entries(kinds)) {
      it(`${flow}, ${kind}, the organiser locks: the leader that is gone gives way`, async () => {
        const [gone, kept] = [await seed(), await kinds.place()];
        const p = await planWith(flow, [gone, kept], 3);
        await split(p, gone, kept);
        await hide(gone);
        const { result } = await p.org.client.call("lockPlan", { params: { planId: p.planId } });
        expect(result.winningPitchId).toBe(p.pitch(kept));
        expect(result.runnerUpIds).not.toContain(p.pitch(gone));
      });

      it(`${flow}, ${kind}, the deadline passes: the timers lock on what is still listed`, async () => {
        const [gone, kept] = [await seed(), await kinds.place()];
        const p = await planWith(flow, [gone, kept], 3);
        await split(p, gone, kept);
        await hide(gone);
        await runTimers(p.planId);
        expect(await planRow(p.planId)).toEqual({ status: "locked", decidedPitchId: p.pitch(kept) });
      });
    }

    it(`${flow}, every option gone: nothing locks, by the organiser or by the timers`, async () => {
      const [a, b] = [await kinds.place(), await kinds.event()];
      const p = await planWith(flow, [a, b]);
      await p.say(p.others[0]!, a);
      await p.say(p.others[1]!, b);
      await hide(a);
      await hide(b);
      await expectApiError(p.org.client.call("lockPlan", { params: { planId: p.planId } }), 409);
      await runTimers(p.planId);
      const row = await planRow(p.planId);
      expect(row.decidedPitchId).toBeNull();
      expect(["draft", "gathering", "voting"]).toContain(row.status);
    });
  }

  it("the organiser cannot name a gone place: not by \"Just pick\", not as agreed in the chat, not by a later change", async () => {
    const [gone, kept] = [await kinds.place(), await kinds.event()];
    const p = await planWith("open", [gone, kept]);
    await hide(gone);
    for (const how of ["pick", "outside"] as const) {
      await expectApiError(
        p.org.client.call("updatePlan", { params: { planId: p.planId }, body: { lock: { pitchId: p.pitch(gone), how } } }), 404, "not_found");
    }
    await p.org.client.call("updatePlan", { params: { planId: p.planId }, body: { lock: { pitchId: p.pitch(kept), how: "pick" } } });
    await expectApiError(
      p.org.client.call("updatePlan", { params: { planId: p.planId }, body: { repick: { pitchId: p.pitch(gone) } } }), 404, "not_found");
    await expectApiError(p.org.client.call("pickOtherWinner", { params: { planId: p.planId } }), 409);
    expect((await planRow(p.planId)).decidedPitchId).toBe(p.pitch(kept));
  });

  for (const [kind, seed] of Object.entries(kinds)) {
    it(`after a coin flip the organiser cannot move to a ${kind} that has since gone`, async () => {
      // Two alike, so both are taken down in turn: whichever lost the flip is hidden.
      const [a, b] = [await seed(), await seed()];
      if ("placeId" in a && "placeId" in b) {
        await env.admin.sql`update public.places set price_per_head_minor = 150000,
          location = (select location from public.places where id = ${a.placeId}) where id in (${a.placeId}, ${b.placeId})`;
      } else if ("eventId" in a && "eventId" in b) {
        await env.admin.sql`update public.events set (place_id, starts_at, ends_at) =
          (select place_id, starts_at, ends_at from public.events where id = ${a.eventId}) where id = ${b.eventId}`;
      }
      const p = await planWith("older", [a, b], 1);
      for (const m of [p.org, ...p.others]) {
        await p.say(m, a);
        await p.say(m, b);
      }
      await env.worker.tick();
      const r = (await p.org.client.call("getResult", { params: { planId: p.planId } })).result;
      expect(r.tieBreak).toBe("coin_flip");
      await hide(r.winningPitchId === p.pitch(a) ? b : a);
      await expectApiError(p.org.client.call("pickOtherWinner", { params: { planId: p.planId } }), 409, "conflict");
      expect((await planRow(p.planId)).decidedPitchId).toBe(r.winningPitchId);
    });
  }

  for (const flow of ["simple", "older"] as const) {
    it(`${flow}: a Plan already decided keeps its place when that place is taken down`, async () => {
      const [won, other] = [await kinds.place(), await kinds.place()];
      const p = await planWith(flow, [won, other], 3);
      await split(p, won, other);
      await p.org.client.call("lockPlan", { params: { planId: p.planId } });
      await hide(won);
      await runTimers(p.planId);
      expect(await planRow(p.planId)).toEqual({ status: "locked", decidedPitchId: p.pitch(won) });
      expect((await p.org.client.call("getResult", { params: { planId: p.planId } })).result.winningPitchId).toBe(p.pitch(won));
    });
  }
});

describe("what a member may still pitch", () => {
  for (const flow of ["simple", "open"] as const) {
    it(`${flow}: their own gone pitch still counts until they take it back`, async () => {
      const [a, own, next] = [await kinds.place(), await kinds.place(), await kinds.place()];
      const p = await planWith(flow, [a], 1);
      await env.admin.sql`update public.plans set settings = settings || '{"suggest_another": true}' where id = ${p.planId}`;
      const friend = p.others[0]!;
      const params = { planId: p.planId };
      const allowance = async () => (await friend.client.call("getPlan", { params })).plan.pitchAllowance;
      const { pitch } = await friend.client.call("createPitch", { params, body: own });
      await hide(own);

      expect(await allowance()).toEqual({ limit: 1, used: 1, left: 0 });
      await expectApiError(friend.client.call("createPitch", { params, body: next }), 409, "pitch_limit");

      await friend.client.call("withdrawPitch", { params: { ...params, pitchId: pitch.id } });
      expect(await allowance()).toEqual({ limit: 1, used: 0, left: 1 });
      await friend.client.call("createPitch", { params, body: next });
    });
  }

  it("the organiser has the room a gone pitch left", async () => {
    const targets = [await kinds.place(), await kinds.place(), await kinds.place()];
    const p = await planWith("simple", targets, 0);
    for (const t of targets) await hide(t);
    const { plan } = await p.org.client.call("getPlan", { params: { planId: p.planId } });
    expect(plan.pitchAllowance).toEqual({ limit: 3, used: 0, left: 3 });
    await p.org.client.call("createPitch", { params: { planId: p.planId }, body: await kinds.place() });
  });
});

describe("the WhatsApp card", () => {
  const card = (planId: string) => new DbHuddleClient(env.deps, { phoneOf: () => undefined }).getPlan(planId);

  for (const [kind, seed] of Object.entries(kinds)) {
    it(`does not offer a gone ${kind} to vote on, and still names a decided one`, async () => {
      const [gone, kept] = [await seed(), await kinds.place()];
      const p = await planWith("older", [gone, kept], 0);
      await hide(gone);
      expect((await card(p.planId))!.pitches.map((x) => x.pitchId)).toEqual([p.pitch(kept)]);

      await p.org.client.call("lockPlan", { params: { planId: p.planId } });
      await hide(kept);
      expect((await card(p.planId))!.winner?.pitchId).toBe(p.pitch(kept));
    });
  }
});
