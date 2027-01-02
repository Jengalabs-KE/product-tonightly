// The night page in a real browser: what is in the first view, how large the buttons are, and their places before
// and after the marks are read. Then large letters, on this page and its neighbours. Every answer is made up (made-up-api.ts).
import { expect, test, type Page } from "@playwright/test";
import { ApiCallError, type Client } from "@tonightly/contracts";
import { END, ME, OTIENO, PLAN, START, WANJIRU, makeWorld } from "../../../../app/(consumer)/night/_tests/world";
import { makeData, makePlace, makePlan, makeResult } from "../../plan/_tests/world";
import { madeUpApi } from "../made-up-api";
import { API } from "../support";

const HOUR = 3600_000;
const SIZES = [[320, 568], [360, 640], [393, 852], [1440, 900]] as const;
type Moment = { at: number; here?: string[]; home?: string[] };

const LONG = "A very long name for a plan with every friend from the old days and one more party"; // over 80 letters
/** `through`: stands between the page and what it asks, by name. */
type Through = (name: string, send: () => Promise<unknown>) => Promise<unknown>;
const no = () => { throw new ApiCallError(503, "unavailable", "Not here."); };

async function open(page: Page, m: Moment, size: readonly [number, number], night?: Promise<void>, through: Through = (_n, send) => send()) {
  await page.setViewportSize({ width: size[0], height: size[1] });
  const world = makeWorld({ now: () => m.at, status: m.here?.length ? "happened" : "locked" });
  for (const id of m.here ?? []) await world.api(id).call("nightHere", { params: { planId: PLAN } });
  for (const id of m.home ?? []) await world.api(id).call("nightHomeSafe", { params: { planId: PLAN } });
  const api = world.api(ME) as unknown as { call(n: string, r: unknown): Promise<unknown> } & Client;
  await madeUpApi(page, { api: API, userId: ME, now: m.at, answers: async (name, req) => { if (name === "getNight") await night; return through(name, () => api.call(name as never, req as never)); } });
  await page.goto(`/night/${PLAN}`);
  await expect(page.getByTestId("on-the-night")).toBeVisible();
}
/** Every button and link that can be seen, with where it stands on the page. A second one of a name has a number. */
const places = (page: Page) => page.evaluate(() => [...document.querySelectorAll<HTMLElement>("main a, main button")]
  .filter((b) => b.checkVisibility({ visibilityProperty: true }))
  .map((b) => { const r = b.getBoundingClientRect(); return { name: b.textContent!.trim(), x: Math.round(r.x), y: Math.round(r.y + scrollY), w: Math.round(r.width), h: Math.round(r.height) }; })
  .map((b, i, all) => { const n = all.slice(0, i).filter((x) => x.name === b.name).length; return n ? { ...b, name: `${b.name} ${n + 1}` } : b; }));
/** The height of the screen that nothing lies on: without the tab bar of a phone. */
const free = (page: Page) => page.evaluate(() => { const bar = [...document.querySelectorAll<HTMLElement>("nav")].find((n) => getComputedStyle(n).position === "fixed" && n.offsetHeight > 0); return bar ? bar.getBoundingClientRect().top : innerHeight; });

for (const size of SIZES) {
  test.describe(`${size[0]} wide`, () => {
    test("\"I'm home safe\" is whole in the first view, right under \"We're here\" and as large", async ({ page }) => {
      await open(page, { at: START + HOUR, here: [WANJIRU] }, size);
      const all = await places(page);
      const [here, home] = ["We're here", "I'm home safe"].map((n) => all.find((b) => b.name === n)!);
      expect([home!.x, home!.w, home!.h]).toEqual([here!.x, here!.w, here!.h]);
      expect(home!.y - (here!.y + here!.h)).toBeLessThanOrEqual(20);
      expect(home!.y).toBeGreaterThan(here!.y);
      expect(home!.y + home!.h).toBeLessThanOrEqual(await free(page));
      // Nothing lies on it.
      expect(await page.evaluate(({ x, y }) => document.elementFromPoint(x, y)?.closest("button")?.textContent, { x: home!.x + home!.w / 2, y: home!.y + home!.h / 2 })).toBe("I'm home safe");
    });

    for (const [name, m] of [["you are there", { at: START + HOUR, here: [ME] }], ["the planned end has passed", { at: END }], ["5:59", { at: Date.parse("2026-12-06T05:59:00+03:00"), here: [WANJIRU] }]] as Array<[string, Moment]>) {
      test(`${name}: "I'm home safe" is in the first view`, async ({ page }) => {
        await open(page, m, size);
        const home = (await places(page)).find((b) => b.name === "I'm home safe")!;
        expect(home.y + home.h).toBeLessThanOrEqual(await free(page));
        expect(home.h).toBeGreaterThanOrEqual(44);
      });
    }

    for (const [name, at] of [["started", START + HOUR], ["1am", END + 3 * HOUR]] as const) {
      test(`${name}: the venue's numbers are whole in the first view, under "I'm home safe"`, async ({ page }) => {
        await open(page, { at }, size);
        const [all, end] = [await places(page), await free(page)];
        const home = all.find((b) => b.name === "I'm home safe")!;
        for (const n of ["Call the venue", "Message the venue"]) {
          const b = all.find((x) => x.name.startsWith(n))!;
          expect(b.y, n).toBeGreaterThanOrEqual(home.y + home.h);
          expect(b.y + b.h, n).toBeLessThanOrEqual(end);
          expect(b.h, n).toBeGreaterThanOrEqual(44);
        }
      });
    }

    test("a plan with a very long name: \"I'm home safe\" is whole in the first view", async ({ page }) => {
      await open(page, { at: START + HOUR }, size, undefined, async (n, send) => { const a = await send() as { plan: object }; return n === "getPlan" ? { ...a, plan: { ...a.plan, title: LONG } } : a; });
      await expect(page.getByRole("heading", { level: 1 })).toHaveText(LONG);
      const home = (await places(page)).find((b) => b.name === "I'm home safe")!;
      expect(home.y + home.h).toBeLessThanOrEqual(await free(page));
    });

    test("\"I'm home safe\" did not go: the words that say so are whole in the first view, and the button keeps its place", async ({ page }) => {
      await open(page, { at: START + HOUR }, size, undefined, (n, send) => (n === "nightHomeSafe" ? no() : send()));
      await page.waitForTimeout(300); // the page's own fade and fonts
      const was = (await places(page)).find((b) => b.name === "I'm home safe");
      await page.getByRole("button", { name: "I'm home safe" }).click();
      const words = page.getByTestId("on-the-night").getByText("That didn't work on our side.");
      await expect(words).toBeVisible();
      const at = (await words.boundingBox())!;
      expect(at.y + at.height).toBeLessThanOrEqual(await free(page));
      expect((await places(page)).find((b) => b.name === "I'm home safe")).toEqual(was);
    });

    test("one failed look at who is there moves nothing", async ({ page }) => {
      let bad = false;
      await open(page, { at: START + HOUR }, size, undefined, (n, send) => (n === "getNight" && bad ? no() : send()));
      await expect(page.getByTestId("ask-crew")).toBeVisible();
      await page.waitForTimeout(300); // the page's own fade and fonts
      const before = await places(page);
      bad = true;
      await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
      await expect(page.getByTestId("marks-error")).toBeVisible();
      expect((await places(page)).filter((b) => b.name !== "Try again")).toEqual(before);
    });

    test("opened with no connection: \"I'm home safe\" comes back with it, by itself", async ({ page }) => {
      await open(page, { at: START + HOUR }, size);
      await expect(page.getByRole("button", { name: "I'm home safe" })).toBeVisible();
      let down = true;
      await page.route((u) => u.origin === new URL(API).origin, (route) => (down ? route.abort() : route.fallback()));
      await page.reload();
      await expect(page.getByText("Connect to tell your crew.")).toBeVisible();
      const end = await free(page);
      for (const n of ["Call the venue", "Message the venue"]) { const b = (await places(page)).find((x) => x.name.startsWith(n))!; expect(b.y + b.h, n).toBeLessThanOrEqual(end); }
      await expect(page.getByRole("button", { name: "I'm home safe" })).toHaveCount(0);
      down = false;
      await page.evaluate(() => window.dispatchEvent(new Event("online")));
      await expect(page.getByRole("button", { name: "I'm home safe" })).toBeVisible();
      await expect(page.getByText("No connection")).toHaveCount(0);
    });

    test("the plan page: \"Open the night\" stands high, and a late answer about the place moves neither it nor \"Square up\"", async ({ page }) => {
      await page.setViewportSize({ width: size[0], height: size[1] });
      const plan = makeData({ planOver: { status: "locked", deadline: null, agreedWindow: makePlan().proposedWindow } });
      let go!: () => void;
      const place = new Promise<void>((r) => { go = r; });
      const own: Record<string, () => unknown> = { getPlan: () => ({ plan: plan.plan }), listPitches: () => ({ pitches: plan.pitches }), myVotes: () => ({ votes: [] }), planTotals: () => ({ totals: plan.totals }), getResult: () => ({ result: makeResult() }), getPlace: () => place.then(() => ({ place: makePlace() })) };
      await madeUpApi(page, { api: API, userId: ME, now: START + HOUR, answers: async (n) => (own[n] ?? no)() });
      await page.goto(`/plans/${PLAN}`);
      await expect(page.getByRole("link", { name: "Square up" })).toBeVisible();
      await page.waitForTimeout(600); // the page's own fade, and "It's on" settling in
      const two = async () => (await places(page)).filter((b) => ["Open the night", "Square up"].includes(b.name));
      const before = await two();
      expect(before.map((b) => b.name)).toEqual(["Open the night", "Square up"]);
      // Main: 986 to 1030 at 393 wide, 1184 to 1228 at 320.
      expect(before[0]!.y + before[0]!.h).toBeLessThanOrEqual(700);
      go();
      await expect(page.getByRole("link", { name: /^Directions to/ })).toBeVisible();
      expect(await two()).toEqual(before);
    });

    for (const [name, m] of [
      ["nobody there", { at: START + HOUR }], ["you are there", { at: START + HOUR, here: [ME] }], ["a friend is there", { at: START + HOUR, here: [WANJIRU] }],
      ["you are home", { at: START + HOUR, here: [ME], home: [ME] }], ["everybody else is home", { at: END + HOUR, here: [ME], home: [WANJIRU, OTIENO] }],
    ] as Array<[string, Moment]>) {
      test(`${name}: the places are the same before and after the marks are read`, async ({ page }) => {
        let go!: () => void;
        await open(page, m, size, new Promise<void>((r) => { go = r; }));
        await page.waitForTimeout(300); // the page's own fade and fonts
        const before = await places(page);
        expect(before.map((b) => b.name)).toContain("I'm home safe");
        go();
        await expect(page.locator('[data-testid="here-list"], [data-testid="home-safe-list"], [data-testid="ask-crew"]').first()).toBeAttached();
        const after = await places(page);
        for (const b of after) {
          const was = before.find((x) => x.name === b.name);
          if (was && Math.abs(was.x - b.x) + Math.abs(was.y - b.y) > 1) expect(b, `${b.name} moved`).toEqual(was);
          const hit = before.find((x) => x.name !== b.name && x.x < b.x + b.w && b.x < x.x + x.w && x.y < b.y + b.h && b.y < x.y + x.h);
          expect(hit, `${b.name} stands where ${hit?.name} stood`).toBeUndefined();
        }
      });
    }
  });
}

for (const [name, path, at] of [["Square up", `/night/${PLAN}/square-up`, END + HOUR], ["the night", `/night/${PLAN}`, START + HOUR], ["a decided plan", `/plans/${PLAN}`, START - 30 * HOUR]] as const) {
  test(`letters at twice the size, 320 wide: ${name} stays inside the page`, async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 700 });
    const api = makeWorld({ now: () => at, status: "locked" }).api(ME);
    const plan = makeData({ planOver: { status: "locked", deadline: null, agreedWindow: makePlan().proposedWindow } });
    const own: Record<string, unknown> = path.startsWith("/plans") ? { getPlan: { plan: plan.plan }, listPitches: { pitches: plan.pitches }, myVotes: { votes: [] }, planTotals: { totals: plan.totals }, getResult: { result: makeResult() }, getPlace: { place: makePlace() } } : {};
    await madeUpApi(page, { api: API, userId: ME, now: at, answers: async (n, req) => own[n] ?? api.call(n as never, req as never) });
    await page.goto(path);
    await expect(page.getByText("Saffron Yard").or(page.getByText("Custom")).first()).toBeVisible();
    await page.addStyleTag({ content: "html { font-size: 200% !important; }" });
    const width = await page.evaluate(() => ({ page: document.documentElement.scrollWidth, buttons: [...document.querySelectorAll("main a, main button")].map((b) => Math.round(b.getBoundingClientRect().right)).filter((r) => r > innerWidth) }));
    expect(width).toEqual({ page: 320, buttons: [] });
  });
}
