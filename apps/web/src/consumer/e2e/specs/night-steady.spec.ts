// The night page while it changes by itself, in a real browser: the line comes back, a slow answer comes, the night
// starts, a tap fails. In every frame: a button that tells the crew something stands where no other one stood in the
// last second, or takes no press. Every answer is made up (made-up-api.ts).
import { expect, test, type Page } from "@playwright/test";
import { ApiCallError, type Client } from "@tonightly/contracts";
import { ME, PLAN, START, WANJIRU, makeWorld } from "../../../../app/(consumer)/night/_tests/world";
import { madeUpApi } from "../made-up-api";
import { API } from "../support";

const HOUR = 3600_000;
const SIZES = [[320, 568], [393, 852], [768, 1024], [1440, 900]] as const;
const no = () => { throw new ApiCallError(503, "unavailable", "Not here."); };
type Hook = (name: string) => unknown;

async function night(page: Page, size: readonly [number, number], at: number, hook: Hook = () => undefined) {
  await page.setViewportSize({ width: size[0], height: size[1] });
  const world = makeWorld({ now: () => at, status: "locked" });
  const api = world.api(ME) as unknown as { call(n: string, r: unknown): Promise<unknown> } & Client;
  const asked: string[] = [];
  await madeUpApi(page, { api: API, userId: ME, now: at, answers: async (name, req) => { asked.push(name); await hook(name); return api.call(name as never, req as never); } });
  return { world, asked, open: async () => { await page.goto(`/night/${PLAN}`); await expect(page.getByTestId("on-the-night")).toBeVisible(); await page.waitForTimeout(1200); } };
}
type Spot = { name: string; x: number; y: number; w: number; h: number };
const places = (page: Page) => page.evaluate(() => [...document.querySelectorAll<HTMLElement>("main a, main button, main summary")]
  .filter((b) => b.checkVisibility({ visibilityProperty: true }))
  .map((b): Spot => { const r = b.getBoundingClientRect(); return { name: b.textContent!.trim(), x: Math.round(r.x), y: Math.round(r.y + scrollY), w: Math.round(r.width), h: Math.round(r.height) }; }));
/** Looks at every frame from now on. `faults`: what came to stand on another one's place and could be pressed. `held`: what was held. */
const watch = (page: Page) => page.evaluate(() => {
  const w = window as unknown as { faults: string[]; held: string[] };
  w.faults = []; w.held = [];
  const TELLS = /^(We're here|I'm home safe|Ask the crew)/;
  type S = { name: string; x: number; y: number; w: number; h: number; t: number };
  const old: S[] = [];
  const frame = () => {
    const t = performance.now();
    const now = [...document.querySelectorAll<HTMLElement>("main a, main button, main summary")].filter((b) => b.checkVisibility({ visibilityProperty: true }))
      .map((b) => { const r = b.getBoundingClientRect(); return { b, name: b.textContent!.trim(), x: r.x, y: r.y + scrollY, w: r.width, h: r.height, t }; });
    for (const s of now) if (TELLS.test(s.name)) {
      if (s.b.hasAttribute("data-hold")) { w.held.push(s.name); continue; }
      // 60 ms less than the second: the frame's own time.
      const hit = old.find((o) => o.name !== s.name && t - o.t < 940 && o.x + 2 < s.x + s.w && s.x + 2 < o.x + o.w && o.y + 2 < s.y + s.h && s.y + 2 < o.y + o.h);
      if (hit) w.faults.push(`${s.name} where ${hit.name} stood ${Math.round(t - hit.t)} ms before`);
    }
    for (const { name, x, y, w: wide, h } of now) old.push({ name, x, y, w: wide, h, t });
    while (old.length && t - old[0]!.t > 1100) old.shift();
    requestAnimationFrame(frame);
  };
  frame();
});
const seen = (page: Page) => page.evaluate(() => { const w = window as unknown as { faults: string[]; held: string[] }; return { faults: [...new Set(w.faults.map((f) => f.replace(/ \d+ ms before/, "")))], held: [...new Set(w.held)] }; });
const look = (page: Page) => page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
const home = (page: Page) => page.getByRole("button", { name: "I'm home safe" });

for (const size of SIZES) {
  test.describe(`${size[0]} wide`, () => {
    test("the connection comes back: nothing moves, and \"I'm home safe\" stands where nothing could be pressed", async ({ page }) => {
      const n = await night(page, size, START + HOUR);
      await n.open();
      const live = await places(page);
      let down = true;
      await page.route((u) => u.origin === new URL(API).origin, (r) => (down ? r.abort() : r.fallback()));
      await page.reload();
      await expect(page.getByText("Connect to tell your crew.")).toBeVisible();
      await page.waitForTimeout(500);
      const cut = await places(page);
      expect(cut.length).toBeGreaterThan(8);
      // Without a connection: the same places, less what can't be sent.
      expect(cut.filter((b) => !live.some((x) => JSON.stringify(x) === JSON.stringify(b)))).toEqual([]);
      await watch(page);
      down = false;
      await page.evaluate(() => window.dispatchEvent(new Event("online")));
      await expect(home(page)).toBeVisible();
      await page.waitForTimeout(400);
      expect(await places(page)).toEqual(live);
      expect(await seen(page)).toEqual({ faults: [], held: [] });
    });

    test("a slow answer: the saved copy after a second, \"I'm home safe\" in its place, and nothing moves when the answer comes", async ({ page }) => {
      let slow: Promise<void> | null = null;
      let go!: () => void;
      const n = await night(page, size, START + HOUR, (name) => (name === "getPlan" ? slow : undefined));
      await n.open();
      const live = await places(page);
      slow = new Promise((r) => { go = r; });
      await page.reload();
      await expect(home(page)).toBeVisible({ timeout: 4_000 });
      await expect(page.getByTestId("saved-copy")).toBeVisible();
      await page.waitForTimeout(500);
      expect(await places(page)).toEqual(live);
      await watch(page);
      go();
      await expect(page.getByTestId("saved-copy")).toHaveCount(0);
      await page.waitForTimeout(300);
      expect(await places(page)).toEqual(live);
      expect(await seen(page)).toEqual({ faults: [], held: [] });
    });

    test("the place alone fails: the venue's numbers stay; with no copy they come later and move no other button", async ({ page }) => {
      let bad = true;
      const n = await night(page, size, START + HOUR, (name) => { if (name === "getPlace" && bad) no(); });
      await n.open();
      await expect(page.getByTestId("numbers-late")).toBeVisible();
      const before = await places(page);
      await watch(page);
      bad = false;
      await look(page);
      await expect(page.getByRole("link", { name: "Call the venue" })).toBeVisible();
      const after = await places(page);
      const y = (all: Spot[]) => all.filter((b) => !/^(Call the venue|Message the venue|Directions)/.test(b.name)).map((b) => [b.name, b.x, b.y]);
      expect(y(after).filter((b) => /home safe|We're here|Open |Send /.test(b[0] as string) && !/Saffron/.test(b[0] as string))).toEqual(y(before).filter((b) => /home safe|We're here|Open |Send /.test(b[0] as string) && !/Saffron/.test(b[0] as string)));
      expect((await seen(page)).faults).toEqual([]);
      bad = true;
      await page.reload();
      await expect(home(page)).toBeVisible();
      await expect(page.getByRole("link", { name: "Call the venue" })).toBeVisible();
    });

    test("the night starts while the page is open: what tells the crew something takes no press meant for what stood there", async ({ page }) => {
      const n = await night(page, size, START - HOUR / 2);
      await n.open();
      await watch(page);
      const before = await places(page);
      await n.world.api(WANJIRU).call("nightHere", { params: { planId: PLAN } });
      await look(page);
      await expect(home(page)).toBeVisible();
      const now = await places(page);
      const at = now.find((b) => b.name === "I'm home safe")!;
      const hit = before.some((b) => b.x < at.x + at.w && at.x < b.x + b.w && b.y < at.y + at.h && at.y < b.y + b.h);
      if (hit) {
        await page.mouse.click(at.x + at.w / 2, at.y + at.h / 2);
        await page.waitForTimeout(200);
        expect(n.asked).not.toContain("nightHomeSafe");
      }
      await page.waitForTimeout(1200);
      expect((await seen(page)).faults).toEqual([]);
      expect(await page.locator("[data-hold]").count()).toBe(0);
      await home(page).click();
      await expect(page.getByText("You're home. Your crew can see it.")).toBeVisible();
    });

    test("a tap that did not go, and once more: no button that tells the crew something lands on another one's place", async ({ page }) => {
      let bad = true;
      const n = await night(page, size, START + HOUR, (name) => { if (name === "nightHomeSafe" && bad) no(); });
      await n.open();
      await watch(page);
      const was = (await places(page)).find((b) => b.name === "I'm home safe");
      await home(page).click();
      await expect(page.getByText("That didn't work on our side.")).toBeVisible();
      await page.waitForTimeout(1300);
      const failed = await places(page);
      expect(failed.find((b) => b.name === "I'm home safe")).toEqual(was);
      await home(page).click(); // it fails again: nothing moves
      await page.waitForTimeout(400);
      expect(await places(page)).toEqual(failed);
      bad = false;
      await home(page).click();
      await expect(page.getByText("You're home. Your crew can see it.")).toBeVisible();
      await page.waitForTimeout(1200);
      expect((await seen(page)).faults).toEqual([]);
    });
  });
}
