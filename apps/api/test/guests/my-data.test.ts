/**
 * pfgdel: a guest with only a link sees and deletes what Plansy keeps about them. Needs the database: run with
 * `pnpm --filter @tonightly/api test:db`. All people, places and words are made up.
 *
 * After each delete every table in the database is searched for the guest's ID, name, token and words. Only the ID
 * is still found, and only in the list that deletes the guest again after a restore (pt3a).
 */
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { caller, expectApiError, seedPlaces, signIn, testEnv, tomorrowEvening, type TestEnv } from "../helpers";
import { testCode } from "../contract/bookings-self-helpers";
import { sha256 } from "../../src/lib/crypto";

let env: TestEnv;
beforeAll(async () => {
  env = await testEnv();
});
afterAll(async () => env.close());

const YES = { confirm: "DELETE" as const };
const withToken = (token: string) => caller(env, { headers: { "x-guest-token": token } });
const word = (what: string) => `${what}${randomUUID().slice(0, 8)}`;

/** Every table a row of which holds one of these words, whatever the schema. */
async function whereIs(words: string[]): Promise<string[]> {
  const tables = await env.admin.sql<{ s: string; t: string }[]>`
    select n.nspname as s, c.relname as t from pg_class c join pg_namespace n on n.oid = c.relnamespace
     where c.relkind = 'r' and n.nspname not in ('pg_catalog', 'information_schema', 'pg_toast')
       and has_table_privilege(c.oid, 'select')`;
  expect(tables.length).toBeGreaterThan(150);
  const any = `array[${words.map((w) => `'%${w.replaceAll("'", "''")}%'`).join(",")}]`;
  const q = tables.map(({ s, t }) => `select '${s}.${t}' as t where exists (select 1 from "${s}"."${t}" x where x::text ilike any (${any}))`).join(" union all ");
  return (await env.admin.sql.unsafe<{ t: string }[]>(q)).map((r) => r.t).sort();
}

/** Kept for 45 days so that a restored backup deletes the guest again: IDs and a date, nothing else. */
const DELETION_LIST = "private.guest_deletion_list";
/** The deletion list has the guest's ID; the name, words and token are in no table at all, that list included. */
async function expectGone(id: string, words: string[]): Promise<void> {
  expect(await whereIs(words)).toEqual([]);
  expect(await whereIs([id])).toEqual([DELETION_LIST]);
}

const PAY = "Please send it to Amani on M-Pesa: +254 700 000 001. Then tap \"I've paid\" in Plansy.";
/** The split as the payer's app posts it in the plan chat (`splitMessage`, web and phone). */
const billText = (total: string, owed: string[]) => `Square up for Test Kitchen: KSh ${total} in all.${owed.length ? ` ${owed.join(", ")}.` : ""} ${PAY}`;
const billChat = async (planId: string) => (await env.admin.sql<{ body: string }[]>`
  select body from public.plan_messages where plan_id = ${planId} and body like 'Square up%' order by created_at, id`).map((m) => m.body);

async function openPlan() {
  const org = await signIn(env);
  const friend = await signIn(env);
  const options = await seedPlaces(env, 3);
  const { plan } = await org.client.call("createPlan", { body: { occasion: "dinner", ...tomorrowEvening(), mode: "open", options: options.slice(0, 2) } });
  await friend.client.call("joinPlan", { body: { linkCode: plan.linkCode! } });
  const pitches = await env.admin.sql<{ id: string }[]>`select id from public.pitches where plan_id = ${plan.id} order by created_at, id`;
  const gp = { linkCode: plan.linkCode! };
  const m = { planId: plan.id };
  return { org, friend, planId: plan.id, m, gp, spare: options[2]!, pitches: pitches.map((p) => p.id) };
}
type Open = Awaited<ReturnType<typeof openPlan>>;

/** A guest who has left something in every place a guest can. */
async function fullGuest(p: Open, o: { chip?: boolean } = {}) {
  const w = { name: word("Zuri"), diet: word("diet"), reason: word("reason") };
  let token: string;
  if (o.chip) {
    const { guests } = await p.org.client.call("addNamedGuest", { params: p.m, body: { firstName: "Baraka", theyKnow: true } });
    token = (await caller(env).client.call("claimGuestName", { params: p.gp, body: { chipId: guests.find((g) => g.firstName === "Baraka")!.guestId } })).token;
    await withToken(token).client.call("renameGuest", { params: p.gp, body: { firstName: w.name } });
  } else {
    token = (await caller(env).client.call("joinGuestPlan", { params: p.gp, body: { firstName: w.name } })).token;
  }
  const g = withToken(token).client;
  await g.call("putGuestLimits", { params: p.gp, body: { diet: [w.diet], maxSpendMinor: 250_000, currency: "KES", consent: true } });
  await g.call("voteGuestPlan", { params: p.gp, body: { pitchId: p.pitches[0]!, value: "in" } });
  await g.call("pitchGuestPlan", { params: p.gp, body: { placeId: p.spare } });
  const { sql } = env.admin;
  const [row] = await sql<{ id: string }[]>`select id from public.plan_guests where token_hash = ${sha256(token)}`;
  const id = row!.id;
  // No route of the guest page writes these yet, or not at this stage: the tables take them all the same.
  await sql`insert into public.plan_cants (plan_id, pitch_id, guest_id, source, reason) values (${p.planId}, ${p.pitches[1]!}, ${id}, 'guest', ${w.reason})`;
  await sql`insert into public.plan_rejects (plan_id, pitch_id, guest_id) values (${p.planId}, ${p.pitches[1]!}, ${id})`;
  await sql`insert into public.plan_repick_asks (plan_id, guest_id, reason_chip) values (${p.planId}, ${id}, 'not_my_thing')`;
  await sql`insert into public.plan_guest_still_coming (plan_id, guest_id, answer) values (${p.planId}, ${id}, 'late')`;
  await sql`insert into public.plan_seat_line (plan_id, guest_id) values (${p.planId}, ${id})`;
  await sql`update public.plans set shape = 'pick_both' where id = ${p.planId}`;
  await sql`insert into public.plan_slots (plan_id, position, starts_at) values (${p.planId}, 1, now() + interval '1 day') on conflict do nothing`;
  await sql`insert into public.plan_slot_answers (slot_id, plan_id, guest_id) select id, plan_id, ${id} from public.plan_slots where plan_id = ${p.planId}`;
  await sql`update public.plans set shape = 'pick_place' where id = ${p.planId}`;
  await sql`insert into public.plan_album_photos (plan_id, guest_id, path, content_type, bytes, consent_at, created_at, ready_at)
            values (${p.planId}, ${id}, ${`${p.planId}/${randomUUID()}.jpg`}, 'image/jpeg', 100, now() - interval '3 hours', now() - interval '3 hours', now()),
                   (${p.planId}, ${id}, ${`${p.planId}/${randomUUID()}.jpg`}, 'image/jpeg', 100, now(), now(), null)`;
  const [bill] = await sql<{ id: string }[]>`
    insert into public.square_ups (plan_id, created_by, total_minor, currency, mode, pay_to, pay_to_number, draft)
    values (${p.planId}, ${p.org.userId}, 400000, 'KES', 'even', 'organiser', '+254700000001',
            ${sql.json({ mode: "even", totalCents: 400_000, members: [p.org.userId, id] })}) returning id`;
  await sql`insert into public.square_up_shares (square_up_id, user_id, amount_minor, state) values (${bill!.id}, ${p.org.userId}, 200000, 'confirmed')`;
  await sql`insert into public.square_up_guest_shares (square_up_id, guest_id, first_name, amount_minor) values (${bill!.id}, ${id}, ${w.name}, 200000)`;
  await p.org.client.call("postMessage", { params: p.m, body: { body: billText("4,000", [`${w.name} KSh 2,000`]) } });
  await sql`insert into public.notifications (user_id, type, payload, dedupe_key)
            values (${p.org.userId}, 'plan_running_late', ${sql.json({ planId: p.planId })}, ${`plan_running_late:${p.planId}:${id}`})`;
  const words = [id, w.name, w.diet, w.reason, token, sha256(token)];
  return { g, token, id, w, words, billId: bill!.id };
}

const goingTo = async (planId: string) => (await env.admin.sql<{ n: number }[]>`
  select (select count(*) from public.plan_members where plan_id = ${planId} and state = 'in')::int
       + (select count(*) from public.plan_guests where plan_id = ${planId} and state = 'in')::int as n`)[0]!.n;
const planRow = async (planId: string) => (await env.admin.sql<{ status: string; decided: string | null }[]>`
  select status, decided_pitch_id as decided from public.plans where id = ${planId}`)[0]!;
const said = async (planId: string) => ({
  messages: await env.admin.sql`select body from public.plan_messages where plan_id = ${planId} and body not like 'Square up%' order by created_at, id`,
  changes: await env.admin.sql`select summary from public.plan_changes where plan_id = ${planId} order by created_at, id`,
  notes: await env.admin.sql`select type from public.notifications where payload ->> 'planId' = ${planId} order by created_at, id`,
});

describe("seeing it", () => {
  it("shows the guest everything they left, and names the place, not an ID", async () => {
    const p = await openPlan();
    const f = await fullGuest(p);
    const d = await f.g.call("getGuestMyData", { params: p.gp });
    expect(d).toMatchObject({
      firstName: f.w.name, nameFromOrganiser: false, answer: "in", stillComing: "late", waitingForSeat: true, askedForAnotherPlace: true, photos: 2,
      needs: { diet: [f.w.diet], maxSpendMinor: 250_000, currency: "KES", areas: [] },
      suggestions: [{ chosen: false, start: null }], bills: [{ amountMinor: 200_000, currency: "KES", state: "owed" }],
      votes: [{ value: "in" }], cant: [{ reason: f.w.reason }, { reason: null }],
    });
    expect(d.times).toHaveLength(1);
    expect(d.votes[0]!.place).toMatch(/^Test Place/);
    expect(d.suggestions[0]!.place).toMatch(/^Test Place/);
    for (const x of [f.id, p.org.userId, p.friend.userId, "+2547"]) expect(JSON.stringify(d)).not.toContain(x);
  });
});

describe("deleting at every stage of a plan", () => {
  for (const status of ["gathering", "voting", "locked", "booking", "booked", "happened", "cancelled", "expired"] as const) {
    it(`${status}: only the guest's ID is left, on the deletion list, and the plan goes on`, async () => {
      const p = await openPlan();
      const f = await fullGuest(p);
      const stays = await caller(env).client.call("joinGuestPlan", { params: p.gp, body: { firstName: word("Stays") } });
      const decided = !["gathering", "voting"].includes(status);
      await env.admin.sql`update public.plans set status = ${status}, decided_pitch_id = ${decided ? p.pitches[0]! : null} where id = ${p.planId}`;
      const before = { going: await goingTo(p.planId), row: await planRow(p.planId), said: await said(p.planId) };
      // The search does find them now, so finding nothing later means something.
      expect(await whereIs(f.words)).toEqual(expect.arrayContaining([
        "public.plan_guests", "public.votes", "public.plan_slot_answers", "public.plan_cants", "public.plan_rejects", "public.plan_repick_asks",
        "public.plan_album_photos", "public.plan_guest_limits", "public.plan_seat_line", "public.plan_guest_still_coming", "public.pitches",
        "public.square_up_guest_shares", "public.square_ups", "public.notifications", "public.plan_messages",
      ]));

      expect(await f.g.call("deleteGuestMyData", { params: p.gp, body: YES })).toEqual({ deleted: true, nameStays: false });
      await expectGone(f.id, f.words.slice(1));

      // Decided stays decided; the count drops by one; nobody is told anything.
      expect(await planRow(p.planId)).toEqual(before.row);
      expect(await goingTo(p.planId)).toBe(before.going - 1);
      expect(await said(p.planId)).toEqual(before.said);
      // The bill in the chat no longer names them.
      expect(await billChat(p.planId)).toEqual([billText("4,000", [])]);
      // The organiser's plan opens and the other guest is untouched.
      const { plan } = await p.org.client.call("getPlan", { params: p.m });
      expect(plan.status).toBe(status);
      expect((await p.org.client.call("listPlanGuests", { params: p.m })).guests).toHaveLength(1);
      if (!["cancelled", "expired"].includes(status)) {
        expect((await withToken(stays.token).client.call("getGuestPlan", { params: p.gp })).you?.state).toBe("in");
      }
      // The only part still owed went with them: the bill is settled and the number is gone.
      const [bill] = await env.admin.sql`select status, pay_to_number from public.square_ups where id = ${f.billId}`;
      expect(bill).toEqual({ status: "settled", payToNumber: null });
      // Both files are queued; the one whose upload link still works is queued again for later.
      const files = await env.admin.sql<{ later: boolean }[]>`
        select not_before is not null as later from public.storage_deletions where path like ${`${p.planId}/%`} order by 1`;
      expect(files.map((x) => x.later)).toEqual([false, false, true]);

      // A second tap does no harm.
      await expectApiError(f.g.call("deleteGuestMyData", { params: p.gp, body: YES }), 401, "guest_token_invalid");
      expect(await goingTo(p.planId)).toBe(before.going - 1);
    });
  }

  it("the organiser can still decide, book on and take new guests after a guest deletes", async () => {
    const p = await openPlan();
    const f = await fullGuest(p);
    await f.g.call("deleteGuestMyData", { params: p.gp, body: YES });
    const options = async () => (await p.org.client.call("listPitches", { params: p.m })).pitches.map((x) => x.id);
    // The place they suggested came off the list, as when a guest is removed.
    expect((await options()).sort()).toEqual([...p.pitches].sort());
    await p.friend.client.call("castVote", { params: { ...p.m, pitchId: p.pitches[0]! }, body: { value: "in" } } as never);
    const again = await caller(env).client.call("joinGuestPlan", { params: p.gp, body: { firstName: "Imani" } });
    expect(again.card.you?.firstName).toBe("Imani");
  });

  it("a place they suggested that the group decided on stays, with nobody's name on it", async () => {
    const p = await openPlan();
    const f = await fullGuest(p);
    const [mine] = await env.admin.sql<{ id: string }[]>`select id from public.pitches where guest_id = ${f.id}`;
    await env.admin.sql`update public.plans set status = 'locked', decided_pitch_id = ${mine!.id} where id = ${p.planId}`;
    expect((await f.g.call("getGuestMyData", { params: p.gp })).suggestions).toMatchObject([{ chosen: true }]);
    await f.g.call("deleteGuestMyData", { params: p.gp, body: YES });
    await expectGone(f.id, f.words.slice(1));
    const [pitch] = await env.admin.sql`select status, guest_id from public.pitches where id = ${mine!.id}`;
    expect(pitch).toEqual({ status: "active", guestId: null });
    expect((await planRow(p.planId)).decided).toBe(mine!.id);
  });

  it("works with the link switched off, and before the organiser has let them in", async () => {
    const p = await openPlan();
    const f = await fullGuest(p);
    await env.admin.sql`update public.plans set settings = settings || '{"anyone_with_link": false}'::jsonb where id = ${p.planId}`;
    await env.admin.sql`update public.plan_guests set join_approved = false where id = ${f.id}`;
    await expectApiError(f.g.call("getGuestPlan", { params: p.gp }), 404, "link_gone");
    await f.g.call("deleteGuestMyData", { params: p.gp, body: YES });
    await expectGone(f.id, f.words.slice(1));
  });

  it("\"I decide\": their suggestion goes, another guest's stays", async () => {
    const org = await signIn(env);
    const places = await seedPlaces(env, 2);
    const day = new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Nairobi" }).format(new Date(Date.now() + 3 * 86_400_000));
    const { plan } = await org.client.call("createIDecide", { body: { placeId: places[0]!, when: { day, time: "19:00" }, showName: false } });
    const gp = { linkCode: plan.linkCode! };
    const join = async (firstName: string) => withToken((await caller(env).client.call("joinGuestPlan", { params: gp, body: { firstName } })).token).client;
    const [name, other] = [word("Zuri"), word("Other")];
    const [a, b] = [await join(name), await join(other)];
    await a.call("suggestGuestPlan", { params: gp, body: { when: { day, time: "20:00" } } });
    await b.call("suggestGuestPlan", { params: gp, body: { placeId: places[1]! } });
    const [row] = await env.admin.sql<{ id: string }[]>`select id from public.plan_guests where first_name = ${name}`;
    expect((await a.call("getGuestMyData", { params: gp })).suggestions).toMatchObject([{ place: null, chosen: false }]);
    await a.call("deleteGuestMyData", { params: gp, body: YES });
    await expectGone(row!.id, [name]);
    const left = (await org.client.call("getPlan", { params: { planId: plan.id } })).plan.loop!.iDecide!;
    expect(left.suggestions!.map((s) => s.by)).toEqual([other]);
    expect(left.inCount).toBe(2);
  });

  it("\"I decide\": what they typed is shown and goes; a reported one is only in the safety desk's copy", async () => {
    const org = await signIn(env);
    const places = await seedPlaces(env, 1);
    const day = new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Nairobi" }).format(new Date(Date.now() + 3 * 86_400_000));
    const { plan } = await org.client.call("createIDecide", { body: { placeId: places[0]!, when: { day, time: "19:00" }, showName: false } });
    const gp = { linkCode: plan.linkCode! };
    const m = { planId: plan.id };
    const { token } = await caller(env).client.call("joinGuestPlan", { params: gp, body: { firstName: word("Zuri") } });
    const g = withToken(token).client;
    const [first, second] = [word("reported"), word("typed")];
    await g.call("sayGuestWords", { params: gp, body: { text: first } });
    const { words } = await org.client.call("listIDecideWords", { params: m });
    await org.client.call("reportIDecideWords", { params: { ...m, wordsId: words[0]!.id }, body: { reason: "hate" } });
    expect(await g.call("getGuestMyData", { params: gp })).toMatchObject({ iDecide: true, typed: null });
    await g.call("sayGuestWords", { params: gp, body: { text: second } });
    expect(await g.call("getGuestMyData", { params: gp })).toMatchObject({ iDecide: true, typed: second });
    await g.call("deleteGuestMyData", { params: gp, body: YES });
    expect(await whereIs([second])).toEqual([]);
    expect(await whereIs([first])).toEqual(["public.plan_guest_word_reports"]);
  });

  it("a seat they held goes to the next in line", async () => {
    const p = await openPlan();
    const first = await caller(env).client.call("joinGuestPlan", { params: p.gp, body: { firstName: "Holds" } });
    await env.admin.sql`update public.plans set seat_limit = ${await goingTo(p.planId)} where id = ${p.planId}`;
    const next = withToken((await caller(env).client.call("joinGuestPlan", { params: p.gp, body: { firstName: "Waits" } })).token).client;
    expect((await next.call("getGuestPlan", { params: p.gp })).seats?.you).toMatchObject({ position: 1, offerUntil: null });
    await withToken(first.token).client.call("deleteGuestMyData", { params: p.gp, body: YES });
    expect((await next.call("getGuestPlan", { params: p.gp })).seats?.you?.offerUntil).not.toBeNull();
  });

  it("two taps at once: one deletes, the other is refused, and the count drops once", async () => {
    const p = await openPlan();
    const f = await fullGuest(p);
    const before = await goingTo(p.planId);
    const r = await Promise.allSettled([1, 2, 3].map(() => f.g.call("deleteGuestMyData", { params: p.gp, body: YES })));
    expect(r.filter((x) => x.status === "fulfilled")).toHaveLength(1);
    for (const x of r) if (x.status === "rejected") expect(x.reason).toMatchObject({ status: 401, code: "guest_token_invalid" });
    expect(await goingTo(p.planId)).toBe(before - 1);
  });
});


/** The organiser paid: a split through the route, then the message their app posts. Amounts in shillings, by ID. */
async function split(p: Open, owed: Record<string, number>, total: number, memberNames: Record<string, string> = {}) {
  const { squareUp } = await p.org.client.call("createSquareUp", { params: p.m, body: {
    split: { mode: "custom", members: [p.org.userId, ...Object.keys(owed)], totalCents: total * 100,
      fixed: Object.entries(owed).map(([memberId, shillings]) => ({ memberId, shillings })) },
    payToNumber: "+254700000001", shareNumber: true, venueName: "Test Kitchen",
  } });
  const ksh = (n: number) => `KSh ${n.toLocaleString("en-US")}`;
  const lines = squareUp!.lines.filter((l) => l.userId !== p.org.userId && l.due > 0).map((l) => `${l.name ?? memberNames[l.userId]} ${ksh(l.due)}`);
  await p.org.client.call("postMessage", { params: p.m, body: { body: billText(total.toLocaleString("en-US"), lines) } });
}

describe("the bill in the plan chat", () => {
  /** A booked plan with these guests by link. */
  async function booked(...names: string[]) {
    const p = await openPlan();
    const guests = [];
    for (const firstName of names) {
      const { token } = await caller(env).client.call("joinGuestPlan", { params: p.gp, body: { firstName } });
      const [row] = await env.admin.sql<{ id: string }[]>`select id from public.plan_guests where token_hash = ${sha256(token)}`;
      guests.push({ id: row!.id, remove: () => withToken(token).client.call("deleteGuestMyData", { params: p.gp, body: YES }) });
    }
    await env.admin.sql`update public.plans set status = 'booked', decided_pitch_id = ${p.pitches[0]!} where id = ${p.planId}`;
    return { p, guests };
  }

  it("first, middle, last and only: their entry goes and the rest reads as before", async () => {
    const { p, guests: [sal, al, zuri, imani] } = await booked("Sal", "Al", "Zuri", "Imani");
    await split(p, { [sal!.id]: 2_000, [al!.id]: 2_000, [zuri!.id]: 200, [imani!.id]: 200_000 }, 210_000);
    const total = "210,000";
    expect(await billChat(p.planId)).toEqual([billText(total, ["Sal KSh 2,000", "Al KSh 2,000", "Zuri KSh 200", "Imani KSh 200,000"])]);
    await al!.remove();
    expect(await billChat(p.planId)).toEqual([billText(total, ["Sal KSh 2,000", "Zuri KSh 200", "Imani KSh 200,000"])]);
    await imani!.remove();
    expect(await billChat(p.planId)).toEqual([billText(total, ["Sal KSh 2,000", "Zuri KSh 200"])]);
    await sal!.remove();
    expect(await billChat(p.planId)).toEqual([billText(total, ["Zuri KSh 200"])]);
    await zuri!.remove();
    expect(await billChat(p.planId)).toEqual([billText(total, [])]);
  });

  it("\"Start over\": the old message loses the entry too; another plan's message, and what people wrote, stay", async () => {
    const { p, guests: [zuri, sal] } = await booked("Zuri", "Sal");
    const other = await booked("Zuri");
    await split(other.p, { [other.guests[0]!.id]: 2_000 }, 4_000);
    await split(p, { [zuri!.id]: 2_000, [sal!.id]: 1_000 }, 4_000);
    await p.org.client.call("discardSquareUp", { params: p.m });
    await split(p, { [sal!.id]: 1_000, [zuri!.id]: 1_500 }, 4_000);
    await p.friend.client.call("postMessage", { params: p.m, body: { body: "I sent Zuri KSh 2,000, all good" } });
    await zuri!.remove();
    expect(await billChat(p.planId)).toEqual([billText("4,000", ["Sal KSh 1,000"]), billText("4,000", ["Sal KSh 1,000"])]);
    expect(await billChat(other.p.planId)).toEqual([billText("4,000", ["Zuri KSh 2,000"])]);
    expect((await said(p.planId)).messages.map((m) => m.body)).toContain("I sent Zuri KSh 2,000, all good");
  });

  it("somebody else with the same name and amount keeps their entry, also on a bill the guest was not in", async () => {
    const { p, guests: [one, two] } = await booked("Zuri", "Zuri");
    await split(p, { [one!.id]: 2_000, [two!.id]: 2_000 }, 6_000);
    await p.org.client.call("discardSquareUp", { params: p.m });
    await split(p, { [two!.id]: 2_000 }, 6_000);
    await one!.remove();
    expect(await billChat(p.planId)).toEqual([billText("6,000", ["Zuri KSh 2,000"]), billText("6,000", ["Zuri KSh 2,000"])]);
    await two!.remove();
    expect(await billChat(p.planId)).toEqual([billText("6,000", []), billText("6,000", [])]);
  });

  it("the payer or a member with the same name: the payer is not on the list, the member is", async () => {
    const { p, guests: [zuri] } = await booked("Zuri");
    await env.admin.sql`update public.users set first_name = 'Zuri' where id in (${p.org.userId}, ${p.friend.userId})`;
    await split(p, { [zuri!.id]: 2_000, [p.friend.userId]: 2_000 }, 6_000, { [p.friend.userId]: "Zuri" });
    await p.org.client.call("discardSquareUp", { params: p.m });
    await split(p, { [zuri!.id]: 3_000 }, 6_000);
    await zuri!.remove();
    expect(await billChat(p.planId)).toEqual([billText("6,000", ["Zuri KSh 2,000"]), billText("6,000", [])]);
  });
});

describe("a name the organiser added", () => {
  it("everything said under it goes, and the organiser's list has the name they typed", async () => {
    const p = await openPlan();
    const f = await fullGuest(p, { chip: true });
    expect(await f.g.call("getGuestMyData", { params: p.gp })).toMatchObject({ firstName: f.w.name, nameFromOrganiser: true });
    const before = await goingTo(p.planId);
    expect(await f.g.call("deleteGuestMyData", { params: p.gp, body: YES })).toEqual({ deleted: true, nameStays: true });
    // The row is the organiser's own entry, so its ID stays; the new name, words and token are nowhere.
    expect(await whereIs(f.words.slice(1))).toEqual([]);
    // Their part of the bill is on that entry too.
    expect((await whereIs([f.id])).filter((t) => t !== "public.plan_seat_line")).toEqual([DELETION_LIST, "public.plan_guests", "public.square_up_guest_shares", "public.square_ups"]);
    expect(await billChat(p.planId)).toEqual([billText("4,000", ["Baraka KSh 2,000"])]);
    const { guests } = await p.org.client.call("listPlanGuests", { params: p.m });
    expect(guests).toMatchObject([{ firstName: "Baraka", state: "in", claimed: false, theyKnow: true }]);
    expect(await goingTo(p.planId)).toBe(before);
    await expectApiError(f.g.call("deleteGuestMyData", { params: p.gp, body: YES }), 401, "guest_token_invalid");
    // The next person to join with the name sees its part of the bill, as after an organiser's undo, and nothing else.
    const next = await caller(env).client.call("claimGuestName", { params: p.gp, body: { chipId: f.id } });
    expect(await withToken(next.token).client.call("getGuestMyData", { params: p.gp })).toMatchObject({
      firstName: "Baraka", votes: [], needs: null, suggestions: [], photos: 0, cant: [], times: [], stillComing: null,
      bills: [{ amountMinor: 200_000, currency: "KES", state: "owed" }],
    });
  });

  for (const renamed of [false, true]) {
    it(`with the link alone nobody can clear what is owed on it${renamed ? ", even after changing the name" : ""}`, async () => {
      const p = await openPlan();
      const { guests } = await p.org.client.call("addNamedGuest", { params: p.m, body: { firstName: "Baraka", theyKnow: true } });
      const id = guests[0]!.guestId;
      await env.admin.sql`update public.plans set status = 'booked', decided_pitch_id = ${p.pitches[0]!} where id = ${p.planId}`;
      const claim = async () => withToken((await caller(env).client.call("claimGuestName", { params: p.gp, body: { chipId: id } })).token).client;
      const typed = word("Zuri");
      let taker: Awaited<ReturnType<typeof claim>> | null = null;
      if (renamed) {
        taker = await claim();
        await taker.call("renameGuest", { params: p.gp, body: { firstName: typed } });
      }
      await split(p, { [id]: 2_000 }, 4_000);
      const shown = renamed ? typed : "Baraka";
      expect(await billChat(p.planId)).toEqual([billText("4,000", [`${shown} KSh 2,000`])]);
      taker ??= await claim();

      expect(await taker.call("deleteGuestMyData", { params: p.gp, body: YES })).toEqual({ deleted: true, nameStays: true });
      const su = (await p.org.client.call("getSquareUp", { params: p.m })).squareUp!;
      expect(su).toMatchObject({ status: "open", payTo: { number: "+254700000001" } });
      expect(su.lines.find((l) => l.userId === id)).toMatchObject({ name: "Baraka", due: 2_000, state: "owed", guest: true });
      const [draft] = await env.admin.sql<{ members: string[] }[]>`select draft -> 'members' as members from public.square_ups where id = ${su.id}`;
      expect(draft!.members).toEqual([p.org.userId, id]);
      expect(await billChat(p.planId)).toEqual([billText("4,000", ["Baraka KSh 2,000"])]);
      expect(await whereIs([typed])).toEqual([]);
    });
  }

  it("on a plan that is over it stays as it was answered, and says nothing new", async () => {
    const p = await openPlan();
    const f = await fullGuest(p, { chip: true });
    await env.admin.sql`update public.plans set status = 'happened', decided_pitch_id = ${p.pitches[0]!} where id = ${p.planId}`;
    await env.admin.sql`update public.plan_guests set state = 'out' where id = ${f.id}`;
    expect(await f.g.call("deleteGuestMyData", { params: p.gp, body: YES })).toEqual({ deleted: true, nameStays: true });
    expect(await whereIs(f.words.slice(1))).toEqual([]);
    expect((await p.org.client.call("listPlanGuests", { params: p.m })).guests).toMatchObject([{ firstName: "Baraka", state: "invited" }]);
  });
});

describe("who is refused", () => {
  /** Nothing about this guest changed. */
  const whole = async (f: Awaited<ReturnType<typeof fullGuest>>, p: Open) => {
    expect(await f.g.call("getGuestMyData", { params: p.gp })).toMatchObject({ firstName: f.w.name, photos: 2, votes: [{ value: "in" }] });
  };

  it("the shared link alone, another plan's guest, a made-up token, and a signed-in member of the plan", async () => {
    const p = await openPlan();
    const f = await fullGuest(p);
    const elsewhere = await openPlan();
    const theirs = await fullGuest(elsewhere);
    const made = [caller(env).client, theirs.g, withToken(`gst_${"x".repeat(32)}`).client, withToken("x").client, p.friend.client, p.org.client];
    for (const who of made) {
      await expectApiError(who.call("getGuestMyData", { params: p.gp }), 401, "guest_token_invalid");
      await expectApiError(who.call("deleteGuestMyData", { params: p.gp, body: YES }), 401, "guest_token_invalid");
    }
    await whole(f, p);
    await whole(theirs, elsewhere);
  });

  it("another guest of the same plan deletes only themselves, and there is no way to name someone else", async () => {
    const p = await openPlan();
    const f = await fullGuest(p);
    const j = await caller(env).client.call("joinGuestPlan", { params: p.gp, body: { firstName: "Other" } });
    const other = withToken(j.token);
    const sneaky = await other.raw("POST", `/guest/plans/${p.gp.linkCode}/my-data/delete`, { confirm: "DELETE", guestId: f.id });
    expect(sneaky.status).toBe(400);
    await other.client.call("deleteGuestMyData", { params: p.gp, body: YES });
    await whole(f, p);
  });

  it("an ended session: the link was reset (open or over), or the organiser removed them", async () => {
    for (const over of [false, true]) {
      const p = await openPlan();
      const f = await fullGuest(p);
      if (over) await env.admin.sql`update public.plans set status = 'happened', decided_pitch_id = ${p.pitches[0]!} where id = ${p.planId}`;
      const { linkCode } = await p.org.client.call("resetPlanLink", { params: p.m, query: { confirm: "true" } });
      const [n] = await env.admin.sql<{ n: number }[]>`select count(*)::int as n from public.plan_guests where plan_id = ${p.planId}`;
      expect(n!.n).toBe(over ? 1 : 0);
      for (const call of ["getGuestMyData", "deleteGuestMyData"] as const) {
        const body = call === "deleteGuestMyData" ? { body: YES } : {};
        await expectApiError(f.g.call(call, { params: p.gp, ...body } as never), 404, "link_gone");
        await expectApiError(f.g.call(call, { params: { linkCode }, ...body } as never), 401, "guest_token_invalid");
      }
      if (over) expect(await env.admin.sql`select 1 from public.plan_guests where id = ${f.id}`).toHaveLength(1);
    }
    const p = await openPlan();
    const f = await fullGuest(p);
    await p.org.client.call("removeGuest", { params: { ...p.m, guestId: f.id } });
    await expectApiError(f.g.call("deleteGuestMyData", { params: p.gp, body: YES }), 401, "guest_token_invalid");
  });

  it("without the word DELETE nothing goes; a link that names no plan is 404", async () => {
    const p = await openPlan();
    const f = await fullGuest(p);
    for (const body of [undefined, {}, { confirm: "delete" }, { confirm: true }]) {
      expect((await withToken(f.token).raw("POST", `/guest/plans/${p.gp.linkCode}/my-data/delete`, body)).status).toBe(400);
    }
    await expectApiError(f.g.call("getGuestMyData", { params: { linkCode: "NoSuchLink9" } }), 404, "link_gone");
    await expectApiError(f.g.call("deleteGuestMyData", { params: { linkCode: "NoSuchLink9" }, body: YES }), 404, "link_gone");
    // On a plan whose link has ended, the link alone is told no more than on any other route.
    await env.admin.sql`update public.plans set status = 'expired' where id = ${p.planId}`;
    await expectApiError(caller(env).client.call("getGuestMyData", { params: p.gp }), 404, "link_gone");
    // A called-off plan can still be opened, so there it is only that this browser is not on it.
    await env.admin.sql`update public.plans set status = 'cancelled' where id = ${p.planId}`;
    await expectApiError(caller(env).client.call("getGuestMyData", { params: p.gp }), 401, "guest_token_invalid");
    await whole(f, p);
  });
});

describe("the plan around it", () => {
  it("a bill where somebody else still owes stays open, and still opens for the payer", async () => {
    const p = await openPlan();
    const f = await fullGuest(p);
    await env.admin.sql`update public.plans set status = 'happened', decided_pitch_id = ${p.pitches[0]!} where id = ${p.planId}`;
    await env.admin.sql`insert into public.square_up_shares (square_up_id, user_id, amount_minor) values (${f.billId}, ${p.friend.userId}, 100000)`;
    await f.g.call("deleteGuestMyData", { params: p.gp, body: YES });
    const su = (await p.org.client.call("getSquareUp", { params: p.m })).squareUp!;
    expect(su.status).toBe("open");
    expect(su.lines.map((l) => l.userId).sort()).toEqual([p.org.userId, p.friend.userId].sort());
  });

  it("a booked table: the organiser is offered the smaller size, with a number and no name", async () => {
    const p = await openPlan();
    const f = await fullGuest(p);
    await env.admin.sql`update public.plans set status = 'booking', decided_pitch_id = ${p.pitches[0]!} where id = ${p.planId}`;
    await env.admin.sql`insert into public.bookings (plan_id, place_id, requested_by, attempt, route, state, requested_slot, party_size, code)
      select ${p.planId}, place_id, ${p.org.userId}, 1, 'call_self', 'handed_off', now() + interval '1 day', ${await goingTo(p.planId)}, ${testCode()}
        from public.pitches where id = ${p.pitches[0]!}`;
    await env.admin.sql`delete from public.plan_guest_still_coming where guest_id = ${f.id}`;
    await f.g.call("deleteGuestMyData", { params: p.gp, body: YES });
    const notes = await env.admin.sql<{ userId: string }[]>`
      select user_id, payload from public.notifications where type = 'plan_resize_offer' and payload ->> 'planId' = ${p.planId}`;
    expect(notes.map((n) => n.userId)).toEqual([p.org.userId]);
    await expectGone(f.id, f.words.slice(1));
  });
});
