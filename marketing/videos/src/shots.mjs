/**
 * Every clip the videos use, filmed from the real screens (docs/marketing/CONTENT-CALENDAR-2026-12-22.md
 * says which screen goes where). Each clip makes its own plan, so clips can be filmed side by side.
 *
 *   node marketing/videos/src/shots.mjs            # all clips
 *   node marketing/videos/src/shots.mjs vote swipe # only these
 *
 * Kept out of the picture on purpose: the assistant's round button and speech bubbles (cropTop, or
 * scrolled past), the guest page's "Ask Tilly" panel, the "Drinks" chip and the "No alcohol tonight" chip.
 * No button that messages or calls anybody is ever pressed.
 */
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { launch } from "./browser.mjs";
import { Film, openPhone } from "./film.mjs";
import * as w from "./world.mjs";

const here = fileURLToPath(new URL(".", import.meta.url));
const OUT = join(process.env.VIDEO_WORK ?? resolve(here, "../build"), "clips");
const cal = w.calendar();
/** The page's assistant button sits in the top 54 points of some screens. */
const TOP = 54;

/** Amani plus friends with accounts, for a plan that is already decided. */
async function crew(names) {
  const people = [];
  for (const n of names) people.push(await w.signIn(n));
  return people;
}
const appUrl = (p) => `${w.APP}${p}`;
const guestUrl = (plan) => `${w.WEB}/p/${plan.code}`;

/** A decided plan with all six in it as members. */
async function decided() {
  const [amani, ...friends] = await crew(["Amani", "Wanjiru", "Brian", "Zawadi", "Otieno", "Njeri"]);
  const plan = await w.makePlan(cal, amani, { members: friends });
  const votes = [["in", "in", "in", "in", "maybe"], ["maybe", "in", "pass", "maybe", "in"], ["pass", "maybe", "in", "pass", "pass"]];
  for (let i = 0; i < 3; i++) for (const [k, f] of friends.entries()) await w.memberVote(plan, f, i, votes[i][k]);
  await w.lock(plan, amani);
  return { amani, friends, plan };
}

const CLIPS = {
  /** M: start a plan. Dinner is the app's own first choice; the shot starts below it. */
  newplan: (o) => newPlan(o, "newplan", null),
  /** V1: start a plan, with the occasion picked. */
  newbirthday: (o) => newPlan(o, "newbirthday", "occasion-birthday"),

  /** V4: the "Simply decide" choice. */
  async simply({ phone }) {
    const [amani] = await crew(["Amani"]);
    const { page, film } = await phone("simply", { person: amani, now: cal.wednesdayLunch });
    await page.goto(appUrl("/crew/pick/new-plan"));
    await film.ready("new-plan");
    await page.getByRole("button", { name: /^Fri / }).first().click();
    await film.calm();
    await film.scroll(await film.below(page.getByText("More occasions"), 44), 0.1);
    film.finger = false;
    await film.calm(300);
    film.mark("open");
    await film.hold(0.4);
    await film.scroll(300, 1);
    await film.hold(0.2);
    await film.tap(page.getByRole("button", { name: "Simply decide" }), { move: 0.5, after: 0.4 });
    await film.hold(1.2);
  },

  /** M, V1: the invite, written and ready. The finger stops on the button and never presses it. */
  invite: (o) => invite(o, "invite", "dinner"),
  invitebirthday: (o) => invite(o, "invitebirthday", "birthday"),

  /** M, V2, V3: a friend votes in a phone browser. */
  async guest({ phone }) {
    const [amani, wanjiru, brian] = await crew(["Amani", "Wanjiru", "Brian"]);
    const plan = await w.makePlan(cal, amani, { members: [wanjiru, brian] });
    const zawadi = await w.guestJoin(plan, "Zawadi");
    for (const [i, v] of ["in", "maybe", "pass"].entries()) { await w.memberVote(plan, wanjiru, i, v); await w.guestVote(plan, zawadi, i, ["in", "in", "maybe"][i]); }
    const { page, film } = await phone("guest", { now: cal.wednesdayLunch });
    await page.goto(guestUrl(plan));
    await film.ready(page.getByText("Which places work?"));
    await film.calm();
    const vote = (v, name) => page.getByRole("button", { name: `${v} on ${name} (demo)` });
    const on = (v, name) => page.locator(`[aria-label="${v} on ${name} (demo)"][aria-pressed="true"]`);
    film.mark("open");
    await film.hold(1.4);
    await film.scroll(425, 1.1);
    film.mark("list");
    await film.hold(0.4);
    await film.tap(vote("In", "The Tin Giraffe"), { move: 0.6, after: 0.6, until: on("In", "The Tin Giraffe") });
    film.mark("in");
    await film.tap(vote("Maybe", "Mango Steps"), { move: 0.6, after: 0.6, until: on("Maybe", "Mango Steps") });
    film.mark("maybe");
    await film.tap(vote("Pass", "Blue Kettle Yard"), { move: 0.6, after: 0.6, until: on("Pass", "Blue Kettle Yard") });
    film.mark("pass");
    await film.hold(1.2);
  },

  /** V3: the same page, one tap only: the "You're in" note goes away at the next vote. */
  async note({ phone }) {
    const [amani, wanjiru, brian] = await crew(["Amani", "Wanjiru", "Brian"]);
    const plan = await w.makePlan(cal, amani, { members: [wanjiru, brian] });
    const { page, film } = await phone("note", { now: cal.wednesdayLunch });
    await page.goto(guestUrl(plan));
    await film.ready(page.getByText("Which places work?"));
    await film.calm();
    film.mark("open");
    await film.hold(1.4);
    await film.scroll(425, 1.1);
    film.mark("list");
    await film.hold(0.4);
    await film.tap(page.getByRole("button", { name: "In on The Tin Giraffe (demo)" }), { move: 0.8, after: 0.6, until: page.getByText("You're in. Vote on the rest if you like.") });
    film.mark("in");
    await film.hold(3);
  },

  /** M, V2, V6: the organiser's Huddle, then the lock. */
  async vote({ phone }) {
    const [amani, wanjiru, brian] = await crew(["Amani", "Wanjiru", "Brian"]);
    const plan = await w.makePlan(cal, amani, { members: [wanjiru, brian] });
    const guests = [];
    for (const n of ["Zawadi", "Otieno", "Njeri"]) guests.push(await w.guestJoin(plan, n));
    const votes = [["in", "in", "in", "in"], ["maybe", "in", "pass", "maybe"], ["pass", "maybe", "maybe", "pass"]];
    for (let i = 0; i < 3; i++) {
      await w.memberVote(plan, amani, i, ["in", "maybe", "pass"][i]);
      await w.memberVote(plan, wanjiru, i, votes[i][0]);
      await w.guestVote(plan, guests[0], i, votes[i][1]);
      await w.guestVote(plan, guests[1], i, votes[i][2]);
      await w.guestVote(plan, guests[2], i, votes[i][3]);
    }
    const { page, film } = await phone("vote", { person: amani, now: cal.at("12:40", -1) });
    await page.goto(appUrl(`/plan/${plan.id}/vote`));
    await film.ready("lock-now");
    await film.ready("tally");
    await film.calm();
    film.mark("open");
    await film.hold(1);
    await film.scroll(170, 1);
    film.mark("totals");
    await film.hold(1.4);
    film.mark("lock");
    await film.tap("lock-now", { move: 0.6, after: 0.6 });
    await film.hold(0.4);
    await film.tap("lock-confirm", { move: 0.5, after: 0.5, until: "deciding" });
    film.mark("locked");
  },

  /** M: It's on, seen by a friend, so no booking bubble shows. */
  async result({ phone }) {
    const { friends, plan } = await decided();
    const { page, film } = await phone("result", { person: friends[0], now: cal.at("12:45", -1) });
    await page.goto(appUrl(`/plan/${plan.id}/result?deciding=1`));
    await film.ready("deciding");
    film.mark("deciding");
    await film.run(1);
    await film.ready("winner");
    film.mark("on");
    await film.run(1.2);
    await film.hold(3);
  },

  /** M: the table request, written. The number on the made-up place reaches nobody and is never pressed. */
  async booking({ phone }) {
    const { amani, plan } = await decided();
    const { page, film } = await phone("booking", { person: amani, now: cal.at("12:50", -1) });
    await page.goto(appUrl(`/plan/${plan.id}/booking?self=1`));
    await film.ready("request-text");
    await film.calm();
    const card = page.getByText(/^From you to /).first();
    const y = (await card.boundingBox()).y;
    // Past the assistant's bubble: the shot starts with the message card at the top.
    await film.scroll(y - 14, 0.1);
    film.finger = false;
    await film.calm(300);
    film.mark("open");
    await film.hold(3.2);
    await film.point("message-venue", 0.7, { stay: true });
    await film.hold(2);
  },

  /** M, V7: the night, two hours before. */
  async night({ phone }) {
    const { amani, plan } = await decided();
    const { page, film } = await phone("night", { person: amani, now: cal.at("18:05") });
    await page.goto(appUrl(`/plan/${plan.id}/directions`));
    await film.ready("act-directions");
    await film.ready("phase-line");
    await film.calm();
    film.mark("open");
    await film.hold(1.6);
    await film.point("phase-line", 0.6);
    await film.hold(2);
    film.mark("directions");
    await film.tap("act-directions", { move: 0.7, after: 0.7 });
    await film.hold(1.6);
    await film.tap(page.getByRole("button", { name: "Close" }).last(), { move: 0.5, after: 0.6 });
    film.mark("calendar");
    await film.tap("act-calendar", { move: 0.6, after: 0.6 });
    await film.hold(1.6);
    film.mark("ride");
    await film.point("act-ride", 0.6);
    await film.hold(2);
  },

  /** M, V8: the bill, split. */
  async bill({ phone }) {
    const { amani, friends, plan } = await billPlan();
    void friends;
    const { page, film } = await phone("bill", { person: amani, now: cal.at("22:10") });
    await page.goto(appUrl(`/plan/${plan.id}/square-up`));
    await film.ready("bill-total");
    await film.ready(page.getByText("Who's in the split · 6"));
    await film.calm();
    film.mark("open");
    await film.hold(0.5);
    const box = page.locator('[data-testid="bill-total"] input, input[data-testid="bill-total"]').first();
    await film.tap(box, { move: 0.6, after: 0.1 });
    await film.type("12,600", 0.9);
    await film.hold(0.3);
    await film.scroll(330, 1);
    film.mark("lines");
    await film.hold(2);
    film.mark("share");
    await film.point("review-split", 0.6);
    await film.hold(0.3);
    // The number is typed off film, from the fake range, and covered in every picture.
    await page.locator('[data-testid="pay-number"] input, input[data-testid="pay-number"]').first().fill("0000 900 456");
    const post = page.getByRole("switch", { name: "Post this number in the plan chat" });
    if ((await post.getAttribute("aria-checked")) !== "true") await post.click();
    await film.calm(400);
    await film.tap("review-split", { move: 0.1, after: 0.7, until: "confirm-split" });
    film.mark("check");
    await film.hold(1.6);
  },

  /** V8: the same bill on a friend's phone, in the browser. */
  async part({ phone }) {
    const { amani, plan, njeri } = await billPlan();
    await shareBill(plan, amani);
    const { page, film } = await phone("part", { now: cal.at("22:20"), guestToken: { plan, token: njeri.token } });
    await page.goto(guestUrl(plan));
    await film.ready("guest-square-up");
    await film.calm();
    const top = (await page.getByTestId("guest-square-up").boundingBox()).y;
    await film.scroll(top - 300, 0.1);
    film.finger = false;
    film.mark("open");
    await film.hold(0.3);
    await film.scroll(284, 0.9);
    film.mark("mine");
    await film.hold(1.8);
    await film.scroll(250, 1);
    film.mark("paid");
    await film.hold(2);
  },

  /** V4: one tap on the guest page, "You're in.", then the locked plan. */
  async simpleguest({ phone }) {
    const [amani, wanjiru, brian] = await crew(["Amani", "Wanjiru", "Brian"]);
    // 8pm, because the words on screen say 8pm.
    const late = { ...cal, start: cal.at("20:00"), end: cal.at("22:30") };
    const plan = await w.makePlan(late, amani, { mode: "simple", members: [wanjiru, brian] });
    await w.memberVote(plan, wanjiru, 0, "in");
    await w.memberVote(plan, brian, 0, "in");
    const { page, film } = await phone("simpleguest", { now: cal.wednesdayLunch });
    await page.goto(guestUrl(plan));
    await film.ready(page.getByText("Which works for you?"));
    await film.calm();
    film.mark("open");
    await film.hold(1.6);
    await film.tap(page.getByRole("button", { name: "I'm in, The Tin Giraffe (demo)" }), { move: 0.6, after: 0.1, until: "you-are-in" });
    film.mark("in");
    await film.run(0.6);
    await film.hold(3);
    await w.lock(plan, amani);
    film.finger = false;
    await page.goto(guestUrl(plan));
    await film.ready("its-on");
    await film.calm();
    film.mark("on");
    await film.hold(4);
  },

  /** V5: the private budget. */
  async private({ phone }) {
    const [amani, wanjiru, brian] = await crew(["Amani", "Wanjiru", "Brian"]);
    const plan = await w.makePlan(cal, amani, { members: [wanjiru, brian] });
    const { page, film } = await phone("private", { person: wanjiru, now: cal.wednesdayLunch, cropTop: TOP });
    await page.goto(appUrl(`/plan/${plan.id}`));
    await film.ready("needs");
    await film.calm();
    film.mark("open");
    await film.hold(0.8);
    await film.scroll(150, 0.9);
    await film.hold(0.3);
    await film.tap("needs", { move: 0.6, after: 0.1, until: "needs-form" });
    await film.run(0.6);
    film.mark("form");
    await film.hold(1);
    await film.tap(page.getByRole("button", { name: "KSh 1,500" }), { move: 0.7, after: 0.6 });
    film.mark("capped");
    await film.hold(2);
    await film.point(page.getByText(/^Nobody else sees these/), 0.8);
    film.mark("nobody");
    await film.hold(2.5);
  },

  /** V6: swipe through three places, then "voted on every spot". */
  async swipe({ phone }) {
    const [amani, wanjiru, brian] = await crew(["Amani", "Wanjiru", "Brian"]);
    const plan = await w.makePlan(cal, amani, { members: [wanjiru, brian] });
    const { page, film } = await phone("swipe", { person: brian, now: cal.wednesdayLunch });
    await page.goto(appUrl(`/plan/${plan.id}/vote?mode=swipe`));
    await film.ready("swipe");
    await film.calm();
    const card = (n) => page.getByTestId("swipe").getByText(`${n} (demo)`).first();
    // Past the notes at the top, so the whole card and its three buttons are in the picture.
    await film.scroll(188, 0.1);
    film.finger = false;
    await film.calm(300);
    film.mark("open");
    await film.hold(0.8);
    await film.swipe(card("The Tin Giraffe"), 190, { sec: 0.7, after: 0.7, until: card("Mango Steps") });
    film.mark("one");
    await film.hold(0.3);
    await film.tap(page.getByRole("button", { name: "Maybe Mango Steps (demo)" }), { move: 0.6, after: 0.7, until: card("Blue Kettle Yard") });
    film.mark("two");
    await film.hold(0.3);
    await film.swipe(card("Blue Kettle Yard"), -190, { sec: 0.7, after: 0.1 });
    await film.ready(page.getByText(/voted on every spot/));
    film.mark("done");
    film.finger = false;
    await film.run(0.3);
    await film.hold(2.5);
  },
};

async function newPlan({ phone }, name, occasion) {
  const [amani] = await crew(["Amani"]);
  const { page, film } = await phone(name, { person: amani, now: cal.wednesdayLunch });
  await page.goto(appUrl("/crew/pick/new-plan"));
  await film.ready("new-plan");
  await film.calm();
  await film.scroll(await film.below("occasion-birthday", -6), 0.1);
  film.finger = false;
  await film.calm(300);
  film.mark("open");
  await film.hold(0.5);
  if (occasion) await film.tap(occasion, { move: 0.6, after: 0.4 });
  await film.tap(page.getByRole("button", { name: /^Fri / }).first(), { move: 0.7, after: 0.5 });
  film.mark("day");
  await film.hold(0.5);
  film.mark("next");
  await film.point("new-plan-next", 0.6, { stay: true });
  await film.hold(0.5);
}

async function invite({ phone }, name, occasion) {
  const [amani] = await crew(["Amani"]);
  const plan = await w.makePlan(cal, amani, { pitches: 3, occasion });
  const { page, film } = await phone(name, { person: amani, now: cal.wednesdayLunch, cropTop: TOP });
  await page.goto(appUrl(`/plan/${plan.id}/members?new=1`));
  await film.ready("invite-text");
  const no = page.getByTestId("consent-notifications-no");
  await film.calm();
  if (await no.isVisible().catch(() => false)) { await no.click(); await film.calm(); }
  film.mark("open");
  await film.hold(1.2);
  await film.scroll(150, 0.9);
  await film.hold(0.4);
  await film.point("share-whatsapp", 0.7, { stay: true });
  film.mark("share");
  await film.hold(2);
}

/** A decided plan of six: three with the app, three who only opened the link. */
async function billPlan() {
  const [amani, wanjiru, brian] = await crew(["Amani", "Wanjiru", "Brian"]);
  const plan = await w.makePlan(cal, amani, { members: [wanjiru, brian] });
  const guests = [];
  for (const n of ["Zawadi", "Otieno", "Njeri"]) guests.push(await w.guestJoin(plan, n));
  for (const g of guests) await w.guestVote(plan, g, 0, "in");
  for (const m of [amani, wanjiru, brian]) await w.memberVote(plan, m, 0, "in");
  await w.lock(plan, amani);
  return { amani, friends: [wanjiru, brian], plan, njeri: guests[2] };
}

/** The split Amani shares: KSh 12,600 between six. Nobody but Amani has paid yet. */
async function shareBill(plan, amani) {
  const { guests } = await w.api(`/plans/${plan.id}/guests`, { token: amani.token });
  const { plan: full } = await w.api(`/plans/${plan.id}`, { token: amani.token });
  const people = [...full.members.map((m) => ({ id: m.userId, name: m.firstName })), ...guests.map((g) => ({ id: g.guestId, name: g.firstName, guest: true }))];
  return w.shareSplit(plan, amani, people, 12_600);
}

async function main() {
  const wanted = process.argv.slice(2);
  const names = wanted.length ? wanted : Object.keys(CLIPS);
  for (const n of names) if (!CLIPS[n]) throw new Error(`no clip called ${n}. Clips: ${Object.keys(CLIPS).join(", ")}`);
  w.seedPlaces();
  const browser = await launch();
  const bad = [];
  const queue = [...names];
  const worker = async () => {
    for (let n = queue.shift(); n; n = queue.shift()) {
      const t = Date.now();
      let open = null;
      try {
        await CLIPS[n]({
          phone: async (id, o) => {
            open = await openPhone(browser, { ...o, allowed: [w.APP, w.WEB] });
            if (o.guestToken) await w.keepGuest(open.ctx, o.guestToken.plan, o.guestToken.token);
            open.film = new Film(open.page, join(OUT, id), { cropTop: o.cropTop });
            return open;
          },
        });
        const frames = open.film.save();
        if (open.errors.length) throw new Error(`page errors: ${open.errors.join("; ")}`);
        console.log(`  filmed ${n}: ${(frames / 30).toFixed(1)} s, ${open.film.seen.size} pictures, took ${Math.round((Date.now() - t) / 1000)} s`);
      } catch (e) {
        bad.push(n);
        console.error(`  ${n} FAILED: ${e instanceof Error ? e.message.split("\n").slice(0, 3).join(" | ") : e}`);
        if (open) await open.page.screenshot({ path: join(OUT, `${n}-failed.png`) }).catch(() => undefined);
      } finally {
        await open?.ctx.close();
      }
    }
  };
  await Promise.all(Array.from({ length: Number(process.env.VIDEO_JOBS ?? 4) }, worker));
  await browser.close();
  if (bad.length) { console.error(`not filmed: ${bad.join(", ")}`); process.exit(1); }
}

await main();
