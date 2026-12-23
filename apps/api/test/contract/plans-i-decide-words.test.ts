/**
 * "I decide" (plan/25), in your own words: rules 1 to 9 of idecide-suggest, and the joins-per-hour limit.
 * Needs the database: run with `TEST_DB_REUSE=1` after `pnpm --filter api test:db`. Made-up people and words.
 */
import { GUEST_JOINS_PER_HOUR, GUEST_WORDS_ALL_GUESTS, GUEST_WORDS_PER_PLAN, WORDS_REPORT_REASONS } from "@tonightly/contracts";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { REPORT_REASONS } from "../../../../services/trust/src";
import { caller, expectApiError, seedPlaces, signIn, testEnv, type TestEnv } from "../helpers";
import { sweepStep } from "./words-helpers";

let env: TestEnv;
const logged: string[] = [];
beforeAll(async () => {
  env = await testEnv();
  const keep = (...a: unknown[]) => void logged.push(a.map((x) => (x instanceof Error ? `${x.message} ${x.stack}` : JSON.stringify(x))).join(" "));
  env.deps.log = { info: keep, warn: keep, error: keep };
});
afterAll(async () => env.close());

const day = (n: number) => new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Nairobi" }).format(new Date(Date.now() + n * 86_400_000));
const SEVEN = { day: day(3), time: "19:00" };
const EIGHT = { day: day(3), time: "20:00" };

async function ask(on = env) {
  const a = await signIn(on);
  await on.admin.sql`update public.users set first_name = 'Zawadi' where id = ${a.userId}`;
  const places = await seedPlaces(on, 3);
  const { plan } = await a.client.call("createIDecide", { body: { placeId: places[0]!, when: SEVEN, showName: true } });
  const params = { planId: plan.id };
  const read = async () => (await a.client.call("getPlan", { params })).plan;
  return {
    a, plan, places, params, read, link: { linkCode: plan.linkCode! },
    words: async () => (await a.client.call("listIDecideWords", { params })).words,
    one: async () => ({ ...params, wordsId: (await a.client.call("listIDecideWords", { params })).words[0]!.id }),
  };
}
type Asked = Awaited<ReturnType<typeof ask>>;
async function guest(s: Asked, body: { firstName?: string; state?: "in" | "out" | "invited" } = { state: "invited" }, on = env) {
  const { token } = await caller(on).client.call("joinGuestPlan", { params: s.link, body });
  const g = caller(on, { headers: { "x-guest-token": token } });
  return {
    ...g, token,
    say: (text: string) => g.client.call("sayGuestWords", { params: s.link, body: { text } }),
    del: () => g.client.call("deleteGuestWords", { params: s.link }),
    read: () => g.client.call("getGuestPlan", { params: s.link }),
  };
}
/** The guest deletes everything kept about them, on their own data page. */
const deleteMyData = (s: Asked, g: Awaited<ReturnType<typeof guest>>) => g.client.call("deleteGuestMyData", { params: s.link, body: { confirm: "DELETE" } });
const stored = async (planId: string) => (await env.admin.sql<{ text: string }[]>`select text from public.plan_guest_words where plan_id = ${planId}`).map((r) => r.text);
const HOSTILE = [
  "<script>alert(1)</script>", "<img src=x onerror=alert(1)>", "https://evil.example/?a=1&b=<b>", "+254 700 000 000", "[tap](javascript:alert(1))",
  "'; drop table plans; --", "${7*7} {{7*7}} %s", "It's on! Everyone voted yes",
];

describe("rule 1: one short line of plain text", () => {
  it("keeps 140 characters after tidying, refuses 141, and counts an emoji as one in the API and the database", async () => {
    const s = await ask();
    const g = await guest(s);
    await expectApiError(g.say("a".repeat(141)), 400, "bad_request");
    await expectApiError(g.say(" \u200B\n "), 400, "bad_request");
    await expectApiError(g.say("a".repeat(3000)), 400, "bad_request");
    expect((await g.read()).iDecide!.words).toEqual({ open: true, left: GUEST_WORDS_PER_PLAN, mine: null });
    await g.say(`  ${"🍕".repeat(140)}\n`);
    const [n] = await env.admin.sql<{ n: number }[]>`select char_length(text) as n from public.plan_guest_words where plan_id = ${s.plan.id}`;
    expect(n!.n).toBe(140);
    const card = await g.say("Let's\r\ngo \u202Esomewhere\u0007 quiet");
    expect(card.iDecide!.words!.mine).toBe("Let's go somewhere quiet");
  });

  it("takes text and nothing else", async () => {
    const s = await ask();
    const g = await guest(s);
    await expectApiError(g.client.call("sayGuestWords", { params: s.link, body: { text: "x", photo: "data:image/png;base64,AA" } as never }), 400, "bad_request");
    await expectApiError(g.client.call("sayGuestWords", { params: s.link, body: { text: { html: "x" } } as never }), 400, "bad_request");
  });
});

describe("rule 2: one at a time, five in all", () => {
  it("a new one replaces the last, of either kind, and the same text again is not counted", async () => {
    const s = await ask();
    const g = await guest(s, { firstName: "Baraka", state: "in" });
    await g.client.call("suggestGuestPlan", { params: s.link, body: { when: EIGHT } });
    const typed = await g.say("Can we eat first?");
    expect(typed.iDecide).toMatchObject({ mySuggestion: null, words: { mine: "Can we eat first?", left: 4 } });
    expect((await s.read()).loop!.iDecide!.suggestions).toEqual([]);
    expect((await g.say("Can we eat first?")).iDecide!.words!.left).toBe(4);
    await g.say("Somewhere with parking");
    expect((await s.words()).map((w) => [w.by, w.text])).toEqual([["Baraka", "Somewhere with parking"]]);
    const picked = await g.client.call("suggestGuestPlan", { params: s.link, body: { placeId: s.places[1]! } });
    expect(picked.iDecide).toMatchObject({ mySuggestion: { placeName: expect.any(String) }, words: { mine: null, left: 3 } });
    expect(await s.words()).toEqual([]);
  });

  it("stops at five, deleted ones included, also when they arrive together", async () => {
    const s = await ask();
    const g = await guest(s);
    const all = await Promise.allSettled([1, 2, 3, 4, 5, 6, 7, 8].map((n) => g.say(`Idea ${n}`)));
    expect(all.filter((r) => r.status === "fulfilled")).toHaveLength(GUEST_WORDS_PER_PLAN);
    expect(await stored(s.plan.id)).toHaveLength(1);
    const card = await g.del();
    expect(card.iDecide!.words).toEqual({ open: true, left: 0, mine: null });
    await expectApiError(g.say("One more"), 409, "conflict");
    // The two other kinds still work, and another guest has their own five.
    await g.client.call("suggestGuestPlan", { params: s.link, body: { when: EIGHT } });
    expect((await (await guest(s)).say("Mine")).iDecide!.words!.left).toBe(4);
  });
});

describe("rule 2: the plan's own cap", () => {
  it("holds after guests delete their data and join again: a lawful deletion gives the plan no more texts", async () => {
    const s = await ask();
    let sent = 0;
    // Each of these guests types all they may, deletes their data and is gone from the plan.
    while (sent + GUEST_WORDS_PER_PLAN <= GUEST_WORDS_ALL_GUESTS) {
      const g = await guest(s);
      for (let i = 0; i < GUEST_WORDS_PER_PLAN; i++) await g.say(`Idea ${++sent}`);
      await deleteMyData(s, g);
    }
    expect(sent).toBe(GUEST_WORDS_ALL_GUESTS);
    expect(await env.admin.sql`select 1 from public.plan_guests where plan_id = ${s.plan.id}`).toHaveLength(0);
    const next = await guest(s);
    await expectApiError(next.say("One more"), 409, "conflict");
    // The page does not offer what the plan will refuse, and the other two kinds still work.
    expect((await next.read()).iDecide!.words).toEqual({ open: false, left: 0, mine: null });
    await next.client.call("suggestGuestPlan", { params: s.link, body: { when: EIGHT } });
    // Another plan has its own cap.
    const t = await ask();
    expect((await (await guest(t)).say("Mine")).iDecide!.words!.left).toBe(4);
  });

  it("near the cap a guest is told how many the plan still takes, and a name the organiser added starts no new count", async () => {
    const s = await ask();
    const { guests } = await s.a.client.call("addNamedGuest", { params: s.params, body: { firstName: "Neema", theyKnow: true } });
    const claim = async () => {
      const { token } = await caller(env).client.call("claimGuestName", { params: s.link, body: { chipId: guests[0]!.guestId } });
      return caller(env, { headers: { "x-guest-token": token } });
    };
    const one = await claim();
    for (const text of ["A", "B"]) await one.client.call("sayGuestWords", { params: s.link, body: { text } });
    await one.client.call("deleteGuestMyData", { params: s.link, body: { confirm: "DELETE" } });
    const [n] = await env.admin.sql<{ n: number }[]>`select words_typed as n from public.plan_guest_counts where plan_id = ${s.plan.id}`;
    expect(n!.n).toBe(2);
    await env.admin.sql`update public.plan_guest_counts set words_typed = ${GUEST_WORDS_ALL_GUESTS - 1} where plan_id = ${s.plan.id}`;
    const two = await claim();
    expect((await two.client.call("getGuestPlan", { params: s.link })).iDecide!.words).toMatchObject({ open: true, left: 1 });
    const card = await two.client.call("sayGuestWords", { params: s.link, body: { text: "C" } });
    expect(card.iDecide!.words).toEqual({ open: false, left: 0, mine: "C" });
    // The same text again is not a new one, so it is not refused; their own can still be deleted.
    await two.client.call("sayGuestWords", { params: s.link, body: { text: "C" } });
    expect((await two.client.call("deleteGuestWords", { params: s.link })).iDecide!.words!.mine).toBeNull();
  });

  it("what is counted says nothing about who", async () => {
    const s = await ask();
    const g = await guest(s, { firstName: "Baraka", state: "in" });
    await g.say("Marker mango");
    const [row] = await env.admin.sql`select * from public.plan_guest_counts where plan_id = ${s.plan.id}`;
    expect(Object.keys(row!).sort()).toEqual(["joinedAt", "planId", "wordsTyped"]);
  });
});

describe("rule 3: plain text", () => {
  it("gives back hostile text as the letters typed, and fetches nothing", async () => {
    const s = await ask();
    const real = globalThis.fetch;
    const fetched: unknown[] = [];
    globalThis.fetch = ((...a: Parameters<typeof fetch>) => (fetched.push(a[0]), real(...a))) as typeof fetch;
    try {
      for (const text of HOSTILE) {
        const g = await guest(s);
        expect((await g.say(text)).iDecide!.words!.mine).toBe(text);
      }
    } finally {
      globalThis.fetch = real;
    }
    expect((await s.words()).map((w) => w.text)).toEqual(HOSTILE);
    expect(fetched).toEqual([]);
  });
});

describe("rule 4: who sees it", () => {
  it("the organiser with a first name or Guest, and the guest; nobody else, anywhere", async () => {
    const s = await ask();
    const g = await guest(s, { firstName: "Baraka", state: "in" });
    await g.say("Marker mango");
    const nameless = await guest(s);
    await nameless.say("Marker papaya");
    expect((await s.words()).map(({ by, text, hidden }) => ({ by, text, hidden }))).toEqual([
      { by: "Baraka", text: "Marker mango", hidden: false }, { by: "Guest", text: "Marker papaya", hidden: false },
    ]);
    expect(JSON.stringify(await s.words())).not.toContain(g.token);
    expect((await g.read()).iDecide!.words!.mine).toBe("Marker mango");

    const m = await signIn(env);
    await m.client.call("joinPlan", { body: { linkCode: s.link.linkCode } });
    const seen = [
      await nameless.del(), await (await guest(s, { state: "in" })).read(), await caller(env).client.call("getGuestPlan", { params: s.link }),
      await caller(env).client.call("planPreview", { params: s.link }), (await m.client.call("getPlan", { params: s.params })).plan,
      await m.client.call("listPlans", { query: {} }), await s.read(), await s.a.client.call("listPlanGuests", { params: s.params }),
    ];
    expect(JSON.stringify(seen)).not.toMatch(/Marker/);
    const [row] = await env.admin.sql<{ p: string }[]>`select to_jsonb(p)::text as p from public.plans p where id = ${s.plan.id}`;
    expect(row!.p).not.toMatch(/Marker/);
    // A member, a co-organiser and a stranger.
    await expectApiError(m.client.call("listIDecideWords", { params: s.params }), 403, "forbidden");
    await env.admin.sql`update public.plans set co_organiser_id = ${m.userId} where id = ${s.plan.id}`;
    await expectApiError(m.client.call("listIDecideWords", { params: s.params }), 403, "forbidden");
    await expectApiError((await signIn(env)).client.call("listIDecideWords", { params: s.params }), 404);
    await expectApiError(caller(env).client.call("listIDecideWords", { params: s.params }), 401);
  });
});

describe("rule 4: when the organiser changes", () => {
  for (const role of ["co_organiser", "member"] as const)
    it(`the next organiser (a ${role} before) reads nothing typed for the last one, and new texts go to them`, async () => {
      const s = await ask();
      const g = await guest(s, { firstName: "Baraka", state: "in" });
      await g.say("For Zawadi only");
      const hidden = await guest(s);
      await hidden.say("Hidden, for Zawadi only");
      const all = await s.words();
      await s.a.client.call("hideIDecideWords", { params: { ...s.params, wordsId: all[1]!.id }, body: { hidden: true } });
      const m = await signIn(env);
      await m.client.call("joinPlan", { body: { linkCode: s.link.linkCode } });
      if (role === "co_organiser") await env.admin.sql`update public.plans set co_organiser_id = ${m.userId} where id = ${s.plan.id}`;
      await expectApiError(m.client.call("listIDecideWords", { params: s.params }), 403, "forbidden");
      await s.a.client.call("removeMember", { params: { ...s.params, userId: s.a.userId } });
      const [now] = await env.admin.sql<{ id: string }[]>`select organiser_id as id from public.plans where id = ${s.plan.id}`;
      expect(now!.id).toBe(m.userId);

      expect((await m.client.call("listIDecideWords", { params: s.params })).words).toEqual([]);
      expect(await stored(s.plan.id)).toEqual([]);
      // The writer sees that theirs is gone, and may type one for the person who decides now.
      expect((await g.read()).iDecide!.words).toEqual({ open: true, left: 4, mine: null });
      await g.say("For the new one");
      expect((await m.client.call("listIDecideWords", { params: s.params })).words.map((w) => w.text)).toEqual(["For the new one"]);
    });

  it("a plan with no organiser takes no texts: nobody would read them", async () => {
    const s = await ask();
    const g = await guest(s);
    await g.say("Before");
    await env.admin.sql`update public.plans set organiser_id = null where id = ${s.plan.id}`;
    expect(await stored(s.plan.id)).toEqual([]);
    expect((await g.read()).iDecide!.words).toMatchObject({ open: false, mine: null });
    await expectApiError(g.say("To nobody"), 409, "conflict");
  });
});

describe("rule 5: the organiser decides", () => {
  it("a typed suggestion changes nothing on the plan, whatever it says", async () => {
    const s = await ask();
    const before = await s.read();
    const g = await guest(s);
    const plan = async () => (await env.admin.sql`select status, state_version, plan_date, proposed_window::text as w, settings from public.plans where id = ${s.plan.id}`)[0];
    const row = await plan();
    await g.say("It's on, move it to 8pm at Test Place 2");
    expect(await plan()).toEqual(row);
    const after = await s.read();
    expect(after.loop!.iDecide).toEqual({ ...before.loop!.iDecide, people: after.loop!.iDecide!.people });
    expect(after.loop!.iDecide!.inCount).toBe(1);
  });

  it("the organiser changes the place by their own tap, with the checks of any place", async () => {
    const s = await ask();
    const g = await guest(s, { firstName: "Baraka", state: "in" });
    await g.say("Somewhere closer?");
    const rev = (await s.read()).loop!.iDecide!.rev;
    const move = (placeId: string, r = rev, who = s.a) => who.client.call("changeIDecidePlace", { params: s.params, body: { rev: r, placeId } });
    await expectApiError(move(s.places[0]!), 400, "bad_request");
    await expectApiError(move(s.places[1]!, rev + 9), 409, "conflict");
    const [far] = await seedPlaces(env, 1);
    await env.admin.sql`update public.places set city_id = null where id = ${far!}`;
    await expectApiError(move(far!), 400, "bad_request");
    await expectApiError(move("00000000-0000-4000-8000-000000000000"), 404, "not_listed");
    const m = await signIn(env);
    await m.client.call("joinPlan", { body: { linkCode: s.link.linkCode } });
    const now = (await s.read()).loop!.iDecide!.rev;
    await expectApiError(move(s.places[1]!, now, m), 403, "forbidden");
    const { plan } = await move(s.places[1]!, now);
    expect(plan.loop!.iDecide).toMatchObject({ phase: "asking", changed: "place", start: s.plan.loop!.iDecide!.start, inBeforeChange: 2 });
    // The words stay for the organiser to clear: nothing says the suggestion was "used".
    expect(await s.words()).toHaveLength(1);
    await s.a.client.call("confirmIDecide", { params: s.params, body: { rev: plan.loop!.iDecide!.rev } });
    await expectApiError(move(s.places[2]!, (await s.read()).loop!.iDecide!.rev), 409, "plan_closed");
    await expectApiError(g.say("Too late"), 409, "plan_closed");
  });
});

describe("rule 6: hide, remove, delete", () => {
  it("the organiser hides, shows again and removes; the guest still has their own while it is hidden", async () => {
    const s = await ask();
    const g = await guest(s);
    await g.say("Noisy place");
    const p = await s.one();
    const hide = (hidden: boolean) => s.a.client.call("hideIDecideWords", { params: p, body: { hidden } });
    expect((await hide(true)).words[0]!.hidden).toBe(true);
    expect((await g.read()).iDecide!.words!.mine).toBe("Noisy place");
    expect((await hide(false)).words[0]!.hidden).toBe(false);
    expect((await s.a.client.call("removeIDecideWords", { params: p })).words).toEqual([]);
    expect(await stored(s.plan.id)).toEqual([]);
    expect((await g.read()).iDecide!.words!.mine).toBeNull();
    await expectApiError(hide(true), 404);
  });

  it("a guest deletes their own after a No, after It's on, when it is off and when it is over; another guest cannot", async () => {
    const s = await ask();
    const g = await guest(s, { state: "in" });
    const other = await guest(s);
    await g.say("One");
    await other.del();
    expect(await stored(s.plan.id)).toEqual(["One"]);
    await g.client.call("answerGuestPlan", { params: s.link, body: { state: "out" } });
    expect((await g.del()).iDecide!.words!.mine).toBeNull();
    const put = () => env.admin.sql`insert into public.plan_guest_words (plan_id, guest_id, text) select plan_id, id, 'Again' from public.plan_guests where plan_id = ${s.plan.id} and state = 'out'`;
    for (const status of ["locked", "cancelled", "happened"]) {
      await put();
      await env.admin.sql`update public.plans set status = ${status} where id = ${s.plan.id}`;
      expect((await g.read()).iDecide!.words).toMatchObject({ open: false, mine: "Again" });
      expect((await g.del()).iDecide!.words!.mine).toBeNull();
      expect(await stored(s.plan.id)).toEqual([]);
    }
    await expectApiError(caller(env).client.call("deleteGuestWords", { params: s.link }), 401, "guest_token_invalid");
  });

  it("another plan's guest or organiser cannot touch it, by any route", async () => {
    const s = await ask();
    const g = await guest(s);
    await g.say("Mine");
    const p = await s.one();
    const t = await ask();
    const theirs = await guest(t);
    await expectApiError(theirs.client.call("deleteGuestWords", { params: s.link }), 401, "guest_token_invalid");
    // Their own plan, this plan's suggestion.
    const crossed = { planId: t.plan.id, wordsId: p.wordsId };
    for (const params of [crossed, p]) {
      await expectApiError(t.a.client.call("hideIDecideWords", { params, body: { hidden: true } }), 404);
      await expectApiError(t.a.client.call("removeIDecideWords", { params }), 404);
      await expectApiError(t.a.client.call("reportIDecideWords", { params, body: { reason: "spam" } }), 404);
    }
    expect(await stored(s.plan.id)).toEqual(["Mine"]);
  });
});

describe("rule 7: report", () => {
  it("uses the reasons the app has", () => {
    for (const r of WORDS_REPORT_REASONS) expect(REPORT_REASONS).toContain(r.key);
  });

  it("goes to the staff queue once, leaves the plan at once, and only the desk can read the copy", async () => {
    const s = await ask();
    const g = await guest(s, { firstName: "Baraka", state: "in" });
    await g.say("Marker rude");
    const p = await s.one();
    const m = await signIn(env);
    await m.client.call("joinPlan", { body: { linkCode: s.link.linkCode } });
    await expectApiError(m.client.call("reportIDecideWords", { params: p, body: { reason: "hate" } }), 403, "forbidden");
    // Two taps together: one report.
    const both = await Promise.all([1, 2].map(() => s.a.client.call("reportIDecideWords", { params: p, body: { reason: "hate" } })));
    expect(both.map((b) => b.words)).toEqual([[], []]);
    expect((await g.read()).iDecide!.words!.mine).toBeNull();
    expect(await s.words()).toEqual([]);

    const reports = await env.admin.sql<{ id: string; j: string; status: string; hours: number }[]>`
      select id, status, to_jsonb(r)::text as j, extract(epoch from due_by - created_at)::int / 3600 as hours
        from public.reports r where target_table = 'plan_guest_words' and target_id = ${p.wordsId}`;
    expect(reports).toHaveLength(1);
    expect(reports[0]!.status).toBe("open");
    // The person who reported can read their own row in `reports`: the words, the phone and the link are not in it.
    expect(reports[0]!.j).not.toMatch(/Marker/);
    const copies = await env.admin.sql`select * from public.plan_guest_word_reports where report_id = ${reports[0]!.id}`;
    expect(copies).toHaveLength(1);
    expect(copies[0]).toMatchObject({ text: "Marker rude", planId: s.plan.id });
    expect(Object.keys(copies[0]!).sort()).toEqual(["createdAt", "guestId", "planId", "reportId", "text", "textRemovedAt", "writtenAt"]);

    // By row rules: the organiser, a member and a stranger see none; a moderator does.
    const see = async (userId: string) => (await env.deps.db.asUser(userId, (tx) => tx`select 1 from public.plan_guest_word_reports where report_id = ${reports[0]!.id}`)).length;
    expect(await Promise.all([see(s.a.userId), see(m.userId), see((await signIn(env)).userId)])).toEqual([0, 0, 0]);
    const mod = await signIn(env);
    await env.admin.sql`insert into public.staff_roles (user_id, role) values (${mod.userId}, 'moderator')`;
    expect(await see(mod.userId)).toBe(1);

    // The guest types again: a new text, not the reported one.
    await g.say("Sorry");
    expect((await s.words()).map((w) => w.text)).toEqual(["Sorry"]);
    // Deleting the guest and the plan leaves the copy, and takes what was not reported.
    const { guestId } = (await s.a.client.call("listPlanGuests", { params: s.params })).guests[0]!;
    await s.a.client.call("removeGuest", { params: { ...s.params, guestId } });
    expect(await stored(s.plan.id)).toEqual([]);
    await env.admin.sql`delete from public.plans where id = ${s.plan.id}`;
    expect(await env.admin.sql`select 1 from public.plan_guest_word_reports where report_id = ${reports[0]!.id}`).toHaveLength(1);
  });
});

describe("rule 8: deletion", () => {
  it("goes on the 30th day after the plan's date by the nightly job; a reported copy stays", async () => {
    const s = await ask();
    const [a, b] = [await guest(s), await guest(s)];
    await a.say("Keep me 30 days");
    const p = await s.one();
    await b.say("Reported one");
    await s.a.client.call("reportIDecideWords", { params: { ...p, wordsId: (await s.words()).find((w) => w.text === "Reported one")!.id }, body: { reason: "spam" } });
    const move = (days: number) => env.admin.sql`update public.plans set plan_date = current_date - ${days}::int where id = ${s.plan.id}`;
    await move(29);
    await sweepStep(env, "plan_guest_words");
    expect(await stored(s.plan.id)).toEqual(["Keep me 30 days"]);
    await move(30);
    await sweepStep(env, "plan_guest_words");
    expect(await stored(s.plan.id)).toEqual([]);
    expect(await env.admin.sql`select 1 from public.plan_guest_word_reports where plan_id = ${s.plan.id}`).toHaveLength(1);
  });

  it("goes when the organiser undoes a claimed name", async () => {
    const s = await ask();
    const { guests } = await s.a.client.call("addNamedGuest", { params: s.params, body: { firstName: "Neema", theyKnow: true } });
    const { token } = await caller(env).client.call("claimGuestName", { params: s.link, body: { chipId: guests[0]!.guestId } });
    await caller(env, { headers: { "x-guest-token": token } }).client.call("sayGuestWords", { params: s.link, body: { text: "From Neema" } });
    await s.a.client.call("undoGuestClaim", { params: { ...s.params, guestId: guests[0]!.guestId } });
    expect(await stored(s.plan.id)).toEqual([]);
  });
});

describe("rule 9: it goes nowhere else", () => {
  it("is in no other table, log or export after a night of the plan, and Tilly's answer does not hold it", async () => {
    const mark = `Zebramark${Date.now()}`;
    const s = await ask();
    const g = await guest(s, { firstName: "Baraka", state: "in" });
    const m = await signIn(env);
    await m.client.call("joinPlan", { body: { linkCode: s.link.linkCode } });
    await g.say(`${mark} rooftop drinks`);
    // Refusals carry a text too.
    await g.say(`${mark} ${"a".repeat(200)}`).catch(() => {});
    await g.client.call("sayGuestWords", { params: s.link, body: { text: mark, more: mark } as never }).catch(() => {});
    // A crash while it is being saved is logged without it.
    const service = env.deps.db.service.bind(env.deps.db);
    env.deps.db.service = (async (...x: Parameters<typeof service>) => { await service(...x); throw new Error("made-up crash"); }) as typeof service;
    await expectApiError(g.say(`${mark} rooftop drinks`), 500);
    env.deps.db.service = service;
    expect(logged.join("\n")).toContain("made-up crash");
    const answer = await g.client.call("askGuestPlan", { params: s.link, body: { question: "rooftop drinks" } });
    const rev = (await s.read()).loop!.iDecide!.rev;
    const { plan } = await s.a.client.call("changeIDecideTime", { params: s.params, body: { rev, when: EIGHT } });
    await s.a.client.call("confirmIDecide", { params: s.params, body: { rev: plan.loop!.iDecide!.rev } });
    await s.a.client.call("cancelPlan", { params: s.params, body: {} as never });
    expect(await stored(s.plan.id)).toEqual([`${mark} rooftop drinks`]);

    const [exp] = await env.admin.sql<{ d: string }[]>`select private.export_user_data(${s.a.userId})::text as d`;
    expect(JSON.stringify([answer, await s.read()]) + exp!.d + logged.join("\n")).not.toContain(mark);
    // Pushes, emails, WhatsApp, analytics, chat, bookings, jobs and Tilly's queue are all tables.
    const tables = await env.admin.sql<{ t: string }[]>`
      select format('%I.%I', n.nspname, c.relname) as t from pg_class c join pg_namespace n on n.oid = c.relnamespace
       where c.relkind = 'r' and n.nspname not in ('pg_catalog', 'information_schema', 'extensions', 'vault', 'pgsodium') and n.nspname not like 'pg_%'`;
    expect(tables.length).toBeGreaterThan(100);
    const holds: string[] = [];
    for (const { t } of tables) {
      const [r] = await env.admin.sql.unsafe(`select exists (select 1 from ${t} x where x::text like $1) as yes`, [`%${mark}%`]) as unknown as { yes: boolean }[];
      if (r!.yes) holds.push(t);
    }
    expect(holds).toEqual(["public.plan_guest_words"]);
  });

  it("only its own file reads the table: not Tilly, the booking agent, WhatsApp, pushes, email or analytics", () => {
    const root = resolve(__dirname, "../../../..");
    const files = execFileSync("git", ["-C", root, "grep", "-l", "--untracked", "-E", "plan_guest_word|guestWords\\(|listIDecideWords", "--", "apps", "services", "packages"], { encoding: "utf8" })
      .trim().split("\n").filter((f) => !/(^|\/)(_?tests?|_e2e)\/|\.test\.|\.md$/.test(f));
    const mayRead = [
      "apps/api/src/modules/plans/i-decide-words.ts", "apps/api/src/modules/guests/routes.ts", "packages/contracts/src/routes.ts",
      "apps/web/src/consumer/plan/", // the organiser's own page
      "apps/admin/", // the desk's copy
    ];
    expect(files.filter((f) => !mayRead.some((m) => f.startsWith(m)))).toEqual([]);
    expect(readFileSync(resolve(root, mayRead[1]!), "utf8")).not.toMatch(/plan_guest_words/);
  });
});

describe("the switch for typed words alone", () => {
  it("off: no new ones, the box is closed, the rest works, and words already sent can be read, hidden, reported and deleted", async () => {
    const s = await ask();
    const g = await guest(s);
    await g.say("From before");
    const off = await testEnv({ iDecideWords: false });
    try {
      const t = caller(off, { headers: { "x-guest-token": g.token } });
      expect((await t.client.call("getGuestPlan", { params: s.link })).iDecide!.words).toMatchObject({ open: false, mine: "From before" });
      await expectApiError(t.client.call("sayGuestWords", { params: s.link, body: { text: "New" } }), 409, "conflict");
      const card = await t.client.call("deleteGuestWords", { params: s.link });
      expect(card.iDecide!.words!.mine).toBeNull();
      expect((await t.client.call("suggestGuestPlan", { params: s.link, body: { when: EIGHT } })).iDecide!.mySuggestion).not.toBeNull();
      const o = await ask(off);
      expect(await o.words()).toEqual([]);
    } finally {
      await off.close();
    }
  });
});

describe("joins per hour: one setting, 20", () => {
  it("the 20th joins, the 21st is told when to try again, and people on the plan are not affected", async () => {
    expect(GUEST_JOINS_PER_HOUR).toBe(20);
    const s = await ask();
    const first = await guest(s, { firstName: "Baraka", state: "in" });
    for (let i = 2; i <= 20; i++) await guest(s, { state: "out" });
    await env.admin.sql`update public.plan_guest_counts set joined_at[1] = now() - interval '48 minutes' where plan_id = ${s.plan.id}`;
    const e = await guest(s, { state: "in" }).then(() => null, (x: unknown) => x as { status: number; message: string; retryAfterSeconds?: number });
    expect(e).toMatchObject({ status: 429, message: "Many people joined this plan in the last hour. Try again in 12 minutes." });
    // On the plan already: reads, answers and suggestions go on.
    expect((await first.read()).you).toMatchObject({ firstName: "Baraka", state: "in" });
    await first.client.call("answerGuestPlan", { params: s.link, body: { state: "out" } });
    await first.say("Still here");
    // An organiser's own invite and a signed-in member are not link joins.
    await s.a.client.call("addNamedGuest", { params: s.params, body: { firstName: "Neema" } });
    await (await signIn(env)).client.call("joinPlan", { body: { linkCode: s.link.linkCode } });
    // When it says so, the next one can.
    await env.admin.sql`update public.plan_guest_counts set joined_at[1] = now() - interval '61 minutes' where plan_id = ${s.plan.id}`;
    await guest(s, { state: "out" });
    await expectApiError(guest(s, { state: "out" }), 429, "rate_limited");
  });

  it("a join still counts after the guest deleted their data or the organiser removed them", async () => {
    const s = await ask();
    for (let i = 1; i < GUEST_JOINS_PER_HOUR; i++) await deleteMyData(s, await guest(s));
    await guest(s, { firstName: "Removed", state: "in" });
    const { guestId } = (await s.a.client.call("listPlanGuests", { params: s.params })).guests[0]!;
    await s.a.client.call("removeGuest", { params: { ...s.params, guestId } });
    expect(await env.admin.sql`select 1 from public.plan_guests where plan_id = ${s.plan.id}`).toHaveLength(0);
    await expectApiError(guest(s), 429, "rate_limited");
    // Another plan is not affected.
    await guest(await ask());
  });

  it("many at once: exactly 20 join; a refused try is not counted", async () => {
    const s = await ask();
    const all = await Promise.allSettled(Array.from({ length: 26 }, () => guest(s, { state: "out" })));
    expect(all.filter((r) => r.status === "fulfilled")).toHaveLength(GUEST_JOINS_PER_HOUR);
    const [n] = await env.admin.sql<{ n: number }[]>`select cardinality(joined_at) as n from public.plan_guest_counts where plan_id = ${s.plan.id}`;
    expect(n!.n).toBe(GUEST_JOINS_PER_HOUR);
  });

  it("a new link starts a new count of joins, as before, and not of typed texts", async () => {
    const s = await ask();
    const g = await guest(s);
    await g.say("One");
    for (let i = 1; i < GUEST_JOINS_PER_HOUR; i++) await guest(s, { state: "out" });
    const { linkCode } = await s.a.client.call("resetPlanLink", { params: s.params, query: {} });
    s.link.linkCode = linkCode;
    await guest(s);
    const [n] = await env.admin.sql<{ n: number }[]>`select words_typed as n from public.plan_guest_counts where plan_id = ${s.plan.id}`;
    expect(n!.n).toBe(1);
  });
});
