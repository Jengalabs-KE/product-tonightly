/**
 * The organiser's guest routes. Needs the database: run with `pnpm --filter api test:db`.
 * Every name and place here is made up.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { ApiCallError } from "@tonightly/contracts";
import { caller, expectApiError, seedPlaces, signIn, testEnv, tomorrowEvening, type TestEnv } from "../helpers";

let env: TestEnv;
beforeAll(async () => {
  env = await testEnv();
});
afterAll(async () => env.close());

async function newPlan() {
  const options = await seedPlaces(env, 2);
  const org = await signIn(env);
  const { plan } = await org.client.call("createPlan", { body: { occasion: "dinner", ...tomorrowEvening(), preset: "simple", options } });
  const { pitches } = await org.client.call("listPitches", { params: { planId: plan.id } });
  return { org, plan, code: plan.linkCode!, pitchIds: pitches.map((p) => p.id) };
}

async function join(code: string, firstName: string) {
  const res = await caller(env).client.call("joinGuestPlan", { params: { linkCode: code }, body: { firstName } });
  return { ...res, who: caller(env, { headers: { "x-guest-token": res.token } }) };
}
const card = (who: ReturnType<typeof caller>, linkCode: string) => who.client.call("getGuestPlan", { params: { linkCode } });

describe("named guests", () => {
  it("count for the head count, show as +1 guest until 'they know', then by first name", async () => {
    const { org, plan, code } = await newPlan();
    const me = await join(code, "Amani");
    const before = (await card(me.who, code)).inCount;
    const { guests } = await org.client.call("addNamedGuest", { params: { planId: plan.id }, body: { firstName: "Baraka" } });
    const named = guests.find((g) => g.kind === "named")!;
    expect(named).toMatchObject({ firstName: "Baraka", state: "in", theyKnow: false, claimed: false });
    let c = await card(me.who, code);
    expect(c.inCount).toBe(before + 1);
    expect(c.plusGuests).toBe(1);
    expect(c.names).not.toContain("Baraka");
    await org.client.call("setGuestTheyKnow", { params: { planId: plan.id, guestId: named.guestId }, body: { theyKnow: true } });
    c = await card(me.who, code);
    expect(c.plusGuests).toBe(0);
    expect(c.names).toContain("Baraka");
    expect((await org.client.call("listPlanGuests", { params: { planId: plan.id } })).guests).toHaveLength(2);
  });
});

describe("vote totals on the guest page", () => {
  it("wait for the guest's own vote while open, and show to every guest once decided", async () => {
    const { plan, code, pitchIds } = await newPlan();
    const voter = await join(code, "Amani");
    const quiet = await join(code, "Bahati");
    await voter.who.client.call("voteGuestPlan", { params: { linkCode: code }, body: { pitchId: pitchIds[0]!, value: "in" } });
    expect((await card(quiet.who, code)).options.every((o) => o.counts === null)).toBe(true);
    await env.admin.sql`update public.plans set status = 'locked', decided_pitch_id = ${pitchIds[0]!} where id = ${plan.id}`;
    expect((await card(quiet.who, code)).options.every((o) => o.counts !== null)).toBe(true);
    // The link alone is not being in the plan.
    expect((await card(caller(env), code)).options.every((o) => o.counts === null)).toBe(true);
  });
});

describe("only the organiser", () => {
  it("a member, the co-organiser and an outsider are refused on every route", async () => {
    const { org, plan, code } = await newPlan();
    const { guests } = await org.client.call("addNamedGuest", { params: { planId: plan.id }, body: { firstName: "Baraka" } });
    const guestId = guests[0]!.guestId;
    const member = await signIn(env);
    const co = await signIn(env);
    const outsider = await signIn(env);
    for (const u of [member, co]) await u.client.call("joinPlan", { body: { linkCode: code } });
    await env.admin.sql`update public.plans set co_organiser_id = ${co.userId} where id = ${plan.id}`;
    const base = `/plans/${plan.id}`;
    const calls: [string, string, object?][] = [
      ["GET", `${base}/guests`],
      ["POST", `${base}/guests`, { firstName: "Chui" }],
      ["PUT", `${base}/guests/${guestId}/they-know`, { theyKnow: true }],
      ["DELETE", `${base}/guests/${guestId}/claim`],
      ["POST", `${base}/guests/${guestId}/approve`],
      ["DELETE", `${base}/guests/${guestId}`],
      ["POST", `${base}/link/reset`],
    ];
    for (const [method, path, body] of calls) {
      for (const u of [member, co]) expect((await u.raw(method, path, body)).status, `${method} ${path}`).toBe(403);
      expect((await outsider.raw(method, path, body)).status, `${method} ${path}`).toBe(404);
    }
    expect((await org.client.call("listPlanGuests", { params: { planId: plan.id } })).guests).toEqual(guests);
  });
});

describe("remove, reset and approve", () => {
  it("removing a guest removes their votes and the counts drop", async () => {
    const { org, plan, code, pitchIds } = await newPlan();
    const a = await join(code, "Amani");
    await a.who.client.call("voteGuestPlan", { params: { linkCode: code }, body: { pitchId: pitchIds[0]!, value: "in" } });
    const before = (await card(caller(env), code)).inCount;
    const { guests } = await org.client.call("listPlanGuests", { params: { planId: plan.id } });
    await org.client.call("removeGuest", { params: { planId: plan.id, guestId: guests[0]!.guestId } });
    expect((await card(caller(env), code)).inCount).toBe(before - 1);
    const [v] = await env.admin.sql<{ n: number }[]>`select count(*)::int as n from public.votes where plan_id = ${plan.id} and guest_id is not null`;
    expect(v!.n).toBe(0);
    await expectApiError(org.client.call("removeGuest", { params: { planId: plan.id, guestId: guests[0]!.guestId } }), 404, "not_found");
  });

  it("a reset link refuses the old link and old tokens, and frees a claimed name", async () => {
    const { org, plan, code } = await newPlan();
    const a = await join(code, "Amani");
    const { guests } = await org.client.call("addNamedGuest", { params: { planId: plan.id }, body: { firstName: "Baraka", theyKnow: true } });
    const chipId = guests.find((g) => g.kind === "named")!.guestId;
    const claimed = await caller(env).client.call("claimGuestName", { params: { linkCode: code }, body: { chipId } });
    const { linkCode } = await org.client.call("resetPlanLink", { params: { planId: plan.id } });
    expect(linkCode).not.toBe(code);
    expect((await caller(env).raw("GET", `/guest/plans/${code}`)).status).toBe(404);
    for (const token of [a.token, claimed.token])
      expect((await caller(env, { headers: { "x-guest-token": token } }).raw("GET", `/guest/plans/${linkCode}`)).status).toBe(401);
    // A claim made after the reset works, although the name was added before it.
    const again = await caller(env).client.call("claimGuestName", { params: { linkCode }, body: { chipId } });
    expect((await card(caller(env, { headers: { "x-guest-token": again.token } }), linkCode)).you!.firstName).toBe("Baraka");
  });

  it("a reset leaves the next claimant of a name nothing from the first one", async () => {
    const { org, plan, code, pitchIds } = await newPlan();
    const { guests } = await org.client.call("addNamedGuest", { params: { planId: plan.id }, body: { firstName: "Baraka", theyKnow: true } });
    const chipId = guests.find((g) => g.kind === "named")!.guestId;
    const first = await caller(env).client.call("claimGuestName", { params: { linkCode: code }, body: { chipId } });
    const firstWho = caller(env, { headers: { "x-guest-token": first.token } });
    await firstWho.client.call("voteGuestPlan", { params: { linkCode: code }, body: { pitchId: pitchIds[0]!, value: "in" } });
    await env.admin.sql`insert into public.plan_cants (plan_id, pitch_id, guest_id, source) values (${plan.id}, ${pitchIds[1]!}, ${chipId}, 'guest')`;
    await env.admin.sql`update public.plan_guests set state = 'out' where id = ${chipId}`;
    const { linkCode } = await org.client.call("resetPlanLink", { params: { planId: plan.id } });
    const [row] = await env.admin.sql<{ state: string; n: number; c: number; s: number }[]>`
      select g.state,
             (select count(*) from public.votes where guest_id = g.id)::int as n,
             (select count(*) from public.plan_cants where guest_id = g.id)::int as c,
             (select count(*) from public.plan_slot_answers where guest_id = g.id)::int as s
        from public.plan_guests g where g.id = ${chipId}`;
    expect(row).toEqual({ state: "in", n: 0, c: 0, s: 0 });
    const second = await caller(env).client.call("claimGuestName", { params: { linkCode }, body: { chipId } });
    expect(second.card.you).toEqual({ firstName: "Baraka", state: "in" });
    expect(second.card.options.every((o) => o.mine === null && !o.picked)).toBe(true);
  });

  const reset = (org: Awaited<ReturnType<typeof newPlan>>["org"], planId: string) =>
    org.raw("POST", `/plans/${planId}/link/reset`);
  const lockIt = (planId: string, pitchId: string, status = "locked") =>
    env.admin.sql`update public.plans set status = ${status}, decided_pitch_id = ${pitchId} where id = ${planId}`;
  const guestRows = async (planId: string) => {
    const [r] = await env.admin.sql<{ n: number; invited: number; v: number }[]>`
      select count(*)::int as n, count(*) filter (where state = 'invited')::int as invited,
             (select count(*) from public.votes where plan_id = ${planId} and guest_id is not null)::int as v
        from public.plan_guests where plan_id = ${planId} and kind = 'light'`;
    return r!;
  };

  it("a reset deletes earlier light guests; rejoining does not count twice", async () => {
    const { org, plan, code, pitchIds } = await newPlan();
    const a = await join(code, "Amani");
    await a.who.client.call("voteGuestPlan", { params: { linkCode: code }, body: { pitchId: pitchIds[0]!, value: "in" } });
    const b = await join(code, "Bahati");
    await b.who.client.call("voteGuestPlan", { params: { linkCode: code }, body: { pitchId: pitchIds[1]!, value: "in" } });
    const tally = async (c: string, who: ReturnType<typeof caller>) => {
      const k = await card(who, c);
      return { inCount: k.inCount, ins: k.options.map((o) => o.counts?.in ?? 0) };
    };
    const before = await tally(code, a.who);
    const { linkCode } = await org.client.call("resetPlanLink", { params: { planId: plan.id } });
    // No invited rows and no votes are left behind.
    expect(await guestRows(plan.id)).toEqual({ n: 0, invited: 0, v: 0 });
    // The same two friends rejoin by the new link and vote the same way.
    const a2 = await join(linkCode, "Amani");
    await a2.who.client.call("voteGuestPlan", { params: { linkCode }, body: { pitchId: pitchIds[0]!, value: "in" } });
    const b2 = await join(linkCode, "Bahati");
    await b2.who.client.call("voteGuestPlan", { params: { linkCode }, body: { pitchId: pitchIds[1]!, value: "in" } });
    expect(await tally(linkCode, a2.who)).toEqual(before);
  });

  it("reset of a decided plan needs a confirm", async () => {
    const { org, plan, code, pitchIds } = await newPlan();
    const tokens: string[] = [];
    for (const n of ["Amani", "Bahati", "Chebet"]) tokens.push((await join(code, n)).token);
    await lockIt(plan.id, pitchIds[0]!);
    const before = (await card(caller(env), code)).inCount;
    // No query (typed client) and an empty query (raw) are both refused; the error is under `error`.
    const refused = await org.client.call("resetPlanLink", { params: { planId: plan.id } }).then(
      () => null,
      (e: unknown) => e as ApiCallError,
    );
    expect(refused).toBeInstanceOf(ApiCallError);
    expect(refused!.status).toBe(409);
    expect(refused!.code).toBe("conflict");
    expect(refused!.message).toContain("3 guests will need to rejoin");
    expect(refused!.message).toContain(`head count goes to ${before - 3}`);
    const rawRes = await reset(org, plan.id);
    expect(rawRes.status).toBe(409);
    const body = (await rawRes.json()) as { error: { code: string; message: string } };
    expect(body.error.code).toBe("conflict");
    expect(body.error.message).toContain("3 guests will need to rejoin");
    // Nothing changed: same link, same head count, same rows, tokens still work.
    expect((await card(caller(env), code)).inCount).toBe(before);
    expect((await guestRows(plan.id)).n).toBe(3);
    for (const t of tokens) expect((await caller(env, { headers: { "x-guest-token": t } }).raw("GET", `/guest/plans/${code}`)).status).toBe(200);
    // Confirmed: new link, old tokens refused, rows gone, head count as the 409 said.
    const { linkCode } = await org.client.call("resetPlanLink", { params: { planId: plan.id }, query: { confirm: "true" } });
    expect(linkCode).not.toBe(code);
    for (const t of tokens) expect((await caller(env, { headers: { "x-guest-token": t } }).raw("GET", `/guest/plans/${linkCode}`)).status).toBe(401);
    expect((await guestRows(plan.id)).n).toBe(0);
    expect((await card(caller(env), linkCode)).inCount).toBe(before - 3);
  });

  it("a reset needs no confirm with no light guest in, or on an open plan", async () => {
    const decided = await newPlan();
    const a = await join(decided.code, "Amani");
    await a.who.client.call("answerGuestPlan", { params: { linkCode: decided.code }, body: { state: "out" } });
    await lockIt(decided.plan.id, decided.pitchIds[0]!);
    expect((await reset(decided.org, decided.plan.id)).status).toBe(200);
    const open = await newPlan();
    await join(open.code, "Bahati");
    expect((await reset(open.org, open.plan.id)).status).toBe(200);
    expect((await guestRows(open.plan.id)).n).toBe(0);
  });

  it("20 friends rejoin after a reset", async () => {
    const { org, plan, code } = await newPlan();
    await env.admin.sql`update public.plans set max_members = 40 where id = ${plan.id}`;
    const names = Array.from({ length: 20 }, (_, i) => `Friend${i}`);
    for (const n of names) await join(code, n);
    const before = (await card(caller(env), code)).inCount;
    const { linkCode } = await org.client.call("resetPlanLink", { params: { planId: plan.id } });
    for (const n of names) await join(linkCode, n);
    expect((await card(caller(env), linkCode)).inCount).toBe(before);
    expect((await guestRows(plan.id)).n).toBe(20);
  });

  it("a reset of a happened plan leaves light guests and their picks", async () => {
    const { org, plan, code, pitchIds } = await newPlan();
    const a = await join(code, "Amani");
    await a.who.client.call("voteGuestPlan", { params: { linkCode: code }, body: { pitchId: pitchIds[0]!, value: "in" } });
    await lockIt(plan.id, pitchIds[0]!, "happened");
    expect((await reset(org, plan.id)).status).toBe(200);
    expect(await guestRows(plan.id)).toEqual({ n: 1, invited: 0, v: 1 });
  });

  it("the reset route rejects unknown query keys and other confirm values", async () => {
    const { org, plan } = await newPlan();
    for (const qs of ["?confirm=true&extra=1", "?extra=1", "?confirm=yes", "?confirm=false", "?confirm="]) {
      const res = await org.raw("POST", `/plans/${plan.id}/link/reset${qs}`);
      expect(res.status, qs).toBe(400);
    }
  });

  it("a claimed name's pick counts in the decision, as it does in the card totals", async () => {
    const { org, plan, code, pitchIds } = await newPlan();
    const ids: string[] = [];
    for (const firstName of ["Baraka", "Neema"]) {
      const { guests } = await org.client.call("addNamedGuest", { params: { planId: plan.id }, body: { firstName, theyKnow: true } });
      ids.push(guests.at(-1)!.guestId);
    }
    await org.client.call("castVote", { params: { planId: plan.id, pitchId: pitchIds[0]! }, body: { value: "in" } });
    for (const chipId of ids) {
      const c = await caller(env).client.call("claimGuestName", { params: { linkCode: code }, body: { chipId } });
      await caller(env, { headers: { "x-guest-token": c.token } }).client.call("voteGuestPlan", {
        params: { linkCode: code }, body: { pitchId: pitchIds[1]!, value: "in" } });
    }
    // B has two claimed picks, A has the organiser's one: B leads in the card and in the lock.
    const r = await org.client.call("lockPlan", { params: { planId: plan.id } });
    expect(r.result.winningPitchId).toBe(pitchIds[1]);
  });

  it("unticking 'they know' undoes a claim: the token dies, what the claimant said goes, the chip stays", async () => {
    const { org, plan, code, pitchIds } = await newPlan();
    const { guests } = await org.client.call("addNamedGuest", { params: { planId: plan.id }, body: { firstName: "Baraka", theyKnow: true } });
    const chipId = guests.find((g) => g.kind === "named")!.guestId;
    const claimed = await caller(env).client.call("claimGuestName", { params: { linkCode: code }, body: { chipId } });
    const who = caller(env, { headers: { "x-guest-token": claimed.token } });
    await who.client.call("voteGuestPlan", { params: { linkCode: code }, body: { pitchId: pitchIds[0]!, value: "in" } });
    expect((await org.client.call("listPlanGuests", { params: { planId: plan.id } })).guests.find((g) => g.guestId === chipId)).toMatchObject({ claimed: true, theyKnow: true });
    const after = await org.client.call("setGuestTheyKnow", { params: { planId: plan.id, guestId: chipId }, body: { theyKnow: false } });
    expect(after.guests.find((g) => g.guestId === chipId)).toMatchObject({ claimed: false, theyKnow: false, state: "in" });
    expect((await who.raw("GET", `/guest/plans/${code}`)).status).toBe(401);
    const [row] = await env.admin.sql<{ tokenHash: string | null; n: number }[]>`
      select g.token_hash, (select count(*) from public.votes where guest_id = g.id)::int as n
        from public.plan_guests g where g.id = ${chipId}`;
    expect(row).toEqual({ tokenHash: null, n: 0 });
  });

  it("a name chip can be claimed on a locked plan (late claim)", async () => {
    const { org, plan, code, pitchIds } = await newPlan();
    const { guests } = await org.client.call("addNamedGuest", { params: { planId: plan.id }, body: { firstName: "Baraka", theyKnow: true } });
    const chipId = guests.find((g) => g.kind === "named")!.guestId;
    await lockIt(plan.id, pitchIds[0]!);
    const claimed = await caller(env).client.call("claimGuestName", { params: { linkCode: code }, body: { chipId } });
    expect(claimed.card.you).toMatchObject({ firstName: "Baraka", state: "in" });
    const card2 = await card(caller(env, { headers: { "x-guest-token": claimed.token } }), code);
    expect(card2.you!.firstName).toBe("Baraka");
    expect((await org.client.call("listPlanGuests", { params: { planId: plan.id } })).guests.find((g) => g.guestId === chipId)!.claimed).toBe(true);
  });

  it("a guest id from another plan gives 404 on each organiser route", async () => {
    const mine = await newPlan();
    const other = await newPlan();
    const { guests } = await other.org.client.call("addNamedGuest", { params: { planId: other.plan.id }, body: { firstName: "Baraka", theyKnow: true } });
    const foreign = guests[0]!.guestId;
    const base = `/plans/${mine.plan.id}/guests/${foreign}`;
    const calls: [string, string, object?][] = [
      ["PUT", `${base}/they-know`, { theyKnow: false }],
      ["DELETE", `${base}/claim`],
      ["POST", `${base}/approve`],
      ["DELETE", base],
    ];
    for (const [method, path, body] of calls) expect((await mine.org.raw(method, path, body)).status, `${method} ${path}`).toBe(404);
    // The other plan's guest is untouched.
    expect((await other.org.client.call("listPlanGuests", { params: { planId: other.plan.id } })).guests).toEqual(guests);
  });

  it("an approved guest then counts", async () => {
    const { org, plan, code } = await newPlan();
    await join(code, "Held");
    await env.admin.sql`update public.plan_guests set join_approved = false where plan_id = ${plan.id}`;
    const before = (await card(caller(env), code)).inCount;
    const { guests } = await org.client.call("listPlanGuests", { params: { planId: plan.id } });
    expect(guests[0]!.approved).toBe(false);
    await org.client.call("approveGuest", { params: { planId: plan.id, guestId: guests[0]!.guestId } });
    expect((await card(caller(env), code)).inCount).toBe(before + 1);
  });
});
