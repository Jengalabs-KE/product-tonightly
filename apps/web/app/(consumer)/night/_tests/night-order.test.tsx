// What comes first on the night page, and which one button is filled. Made-up people and places.
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { phaseOf } from "../_night/card";
import { loadMarks, loadNight } from "../_night/load";
import { NightView, type NightViewProps } from "../_night/NightView";
import { ProblemBlock } from "../_night/parts";
import { SetupView } from "../_night/SquareUpView";
import { END, ME, OTIENO, PLAN, START, WANJIRU, makeWorld } from "./world";

const HOUR = 3600_000;
const words = (s: string) => s.replace(/<span class="tn-sr">[^<]*<\/span>/g, "").replace(/<[^>]+>/g, " ").replace(/&#x27;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, "&").replace(/\s+/g, " ").trim();

async function page(at: number, o: { world?: Parameters<typeof makeWorld>[0]; home?: string[]; here?: string[]; marks?: null; over?: Partial<NightViewProps> } = {}) {
  const world = makeWorld({ now: () => at, ...o.world });
  const r = await loadNight(world.api(ME), PLAN, ME);
  if (r.kind !== "ready") throw new Error(r.kind);
  for (const id of o.here ?? []) await world.api(id).call("nightHere", { params: { planId: PLAN } });
  for (const id of o.home ?? []) await world.api(id).call("nightHomeSafe", { params: { planId: PLAN } });
  const m = await loadMarks(world.api(ME), PLAN);
  return renderToStaticMarkup(<NightView card={r.card} now={at} phase={phaseOf(r.card, at)} travelMin={null} onTravel={() => undefined}
    marks={o.marks === null || m.kind !== "ok" ? null : m.view} marksError={null} onRetryMarks={() => undefined} onHere={() => undefined} hereBusy={false}
    onHomeSafe={() => undefined} homeSafeBusy={false} tapError={null} onAskCrew={() => undefined} savedNote={null} {...o.over} />);
}

/** Every button or link that is filled: a kit button that is neither grey, plain nor green. */
const filled = (html: string) => [...html.matchAll(/<(?:a|button)[^>]*class="(tn-btn[^"]*)"[^>]*>(.*?)<\/(?:a|button)>/g)]
  .filter((m) => !/tn-btn-(secondary|ghost|danger)/.test(m[1]!)).map((m) => words(m[2]!));
const order = (html: string, ...ids: string[]) => ids.map((id) => [id, html.indexOf(id)] as const).filter(([, i]) => i >= 0).sort((a, b) => a[1] - b[1]).map(([id]) => id);

describe("the night has started: home safe is first", () => {
  it.each([["on", START + HOUR], ["after its end, before the morning", END + HOUR]])("%s: \"I'm home safe\" and \"Ask the crew\" stand before everything else", async (_w, at) => {
    const out = await page(at);
    const [safe, ask, card, square, ride] = ["I&#x27;m home safe", 'data-testid="ask-crew"', 'data-testid="night-card"', ">Square up<", "Open Uber"].map((x) => out.indexOf(x));
    expect(safe).toBeGreaterThan(0);
    expect(ask).toBeGreaterThan(safe!);
    for (const later of [card, square, ride]) expect(later).toBeGreaterThan(ask!);
    // Until this person has said "We're here", that one is filled.
    expect(filled(out)).toEqual([at < END ? "We're here" : "I'm home safe"]);
  });

  it("does not wait for who is home: on a slow line the button is there, before the card, and filled from the planned end", async () => {
    for (const at of [START + HOUR, END + HOUR]) {
      const out = await page(at, { marks: null });
      expect(out.indexOf("I&#x27;m home safe")).toBeLessThan(out.indexOf('data-testid="night-card"'));
      expect(filled(out)).toEqual([at < END ? "We're here" : "I'm home safe"]);
    }
  });

  it("once you are home, asking the crew is the one button, until everybody is", async () => {
    expect(filled(await page(START + HOUR, { home: [ME] }))).toEqual(["Ask the crew: home safe?"]);
    expect(filled(await page(START + HOUR, { home: [ME, WANJIRU, OTIENO] }))).toEqual([]);
    expect(filled(await page(END + HOUR, { home: [ME, WANJIRU, OTIENO] }))).toEqual(["Square up"]);
  });
});

describe("one filled button, before and after", () => {
  it("before the night: Directions; the rides are in one row that opens, and messages are not green", async () => {
    for (const at of [START - 30 * HOUR, START - 100 * 60_000]) {
      const out = await page(at);
      expect(filled(out)).toEqual(["Directions"]);
      const fold = out.slice(out.indexOf("<details"), out.indexOf("</details>"));
      expect(words(fold)).toMatch(/^Get a ride Uber to Saffron Yard Open Bolt Open Little /);
      expect(out).not.toContain("tn-btn-whatsapp");
    }
    expect(filled(await page(START - 30 * 60_000))).toEqual(["Leave now: directions"]);
  });

  it("home safe is not offered before the start", async () => {
    expect(await page(START - HOUR)).not.toContain("home safe");
  });

  it("from the morning on: Square up is first and filled, home safe is next, and the way there is folded", async () => {
    const at = Date.parse("2026-12-06T09:00:00+03:00");
    const out = await page(at);
    expect(filled(out)).toEqual(["Square up"]);
    expect(order(out, ">Square up<", "I&#x27;m home safe", 'data-testid="night-card"', 'data-testid="actions"')).toEqual([">Square up<", "I&#x27;m home safe", 'data-testid="night-card"', 'data-testid="actions"']);
    expect(out.slice(out.indexOf('data-testid="actions"'))).toMatch(/^data-testid="actions"><details class="nt-fold"><summary/);
  });

  it("called off, or still deciding", async () => {
    expect(filled(await page(START - HOUR, { world: { status: "cancelled" } }))).toEqual([]);
    expect(filled(await page(START - HOUR, { world: { status: "voting", noWinner: true } }))).toEqual(["Back to the plan"]);
  });

  it("a night that is over leads to the plan, and does not say that there was a booking", async () => {
    const out = await page(END + 30 * HOUR, { world: { status: "happened" } });
    expect(out).toContain(`href="/plans/${PLAN}">See the plan and any booking</a>`);
    expect(words(out)).not.toContain("Bookings are on the plan's page");
  });
});

describe("Square up starts empty and says why its button is grey", () => {
  it("an empty bill", async () => {
    const r = await loadNight(makeWorld().api(ME), PLAN, ME);
    if (r.kind !== "ready") throw new Error(r.kind);
    const out = renderToStaticMarkup(<SetupView card={r.card} busy={false} error={null} onShare={() => undefined} />);
    expect(out).toContain('placeholder="0"');
    expect(out).not.toContain("11,680");
    const why = /<button[^>]*disabled=""[^>]*aria-describedby="([^"]+)"[^>]*>|<button[^>]*aria-describedby="([^"]+)"[^>]*disabled=""[^>]*>/.exec(out)!;
    const id = why[1] ?? why[2]!;
    expect(out.slice(out.indexOf(`id="${id}"`))).toMatch(/^[^>]*>Add the bill total first\.</);
  });
});

describe("an error says what is safe", () => {
  it("and keeps what the server said when it said more", () => {
    const say = (message: string) => words(renderToStaticMarkup(<ProblemBlock offline={false} message={message} onRetry={() => undefined} />));
    expect(say("That didn't work on our side. Try again in a moment.")).toBe("We couldn't load this plan Your votes and plans are safe. Try again");
    expect(say("Too many tries. Wait 2 min and try again.")).toBe("We couldn't load this plan Too many tries. Wait 2 min and try again. Your votes and plans are safe. Try again");
  });
});

describe("the page's letters and sizes", () => {
  const css = readFileSync(resolve(import.meta.dirname, "../_night/night.css"), "utf8");
  it("has no small capitals and no spacing between letters", async () => {
    expect(css).not.toMatch(/uppercase|small-caps/);
    for (const m of css.matchAll(/letter-spacing:\s*([^;}]+)/g)) expect(m[1]!.trim()).toBe("0");
    for (const at of [START - 30 * HOUR, START + HOUR, END + 30 * HOUR]) expect(await page(at)).not.toContain("tn-t-overline");
  });
  it("is 44 high to tap", () => {
    for (const cls of [".nt-page .tn-btn, .nt-state .tn-btn ", ".nt-page .tn-chip ", ".nt-page .tn-seg-opt ", ".nt-back, .nt-link ", ".nt-fold > summary "]) {
      const rule = css.slice(css.indexOf(`${cls}{`));
      expect(rule.slice(0, rule.indexOf("}")), cls).toContain("min-height: 2.75rem");
    }
  });
});

it("says nobody is still coming once it is over or called off, and does not send anybody to book then", async () => {
  const over = words(await page(END + 30 * HOUR));
  expect(over).toContain("Who was in");
  expect(over).not.toMatch(/Who's coming|· organiser Coming|To book one|going\b/);
  const off = words(await page(START - HOUR, { world: { status: "cancelled" } }));
  expect(off).toContain("Who was in");
  expect(off).not.toMatch(/Who's coming|going/);
  expect(words(await page(START - HOUR))).toContain("Who's coming");
});
