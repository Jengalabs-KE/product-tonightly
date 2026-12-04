// The time switch and the kind chips are wired to the address: a tap moves to the new state's link.
// apps/web has no browser test environment, so the kit's two parts are stood in for here and their
// callbacks are called by hand; explore.test.tsx draws the real ones.
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const seen = vi.hoisted(() => ({
  pushed: [] as Array<{ to: string; opts: unknown }>,
  when: null as null | { value: string; dayLabel?: string; onChange: (w: string) => void; onPickDay?: () => void },
  kinds: null as null | { value: string[]; onChange: (k: string[]) => void },
}));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: (to: string, opts: unknown) => seen.pushed.push({ to, opts }) }) }));
// On the server a transition cannot start; here it just runs.
vi.mock("react", async (original) => ({ ...(await original<typeof import("react")>()), useTransition: () => [false, (run: () => void) => run()] }));
vi.mock("@tonightly/ui-web", async (original) => ({
  ...(await original<typeof import("@tonightly/ui-web")>()),
  TimeSwitch: (props: NonNullable<typeof seen.when>) => { seen.when = props; return null; },
  KindChips: (props: NonNullable<typeof seen.kinds>) => { seen.kinds = props; return null; },
}));

const { ExploreControls } = await import("./ExploreControls");
type ExploreState = import("./model").ExploreState;

const draw = (s: ExploreState, dayLabel?: string) =>
  renderToStaticMarkup(<ExploreControls s={s} dayLabel={dayLabel} minDate="2026-12-05" maxDate="2026-12-19" />);

beforeEach(() => {
  seen.pushed.length = 0;
  seen.when = null;
  seen.kinds = null;
});

describe("the Explore controls", () => {
  it("hand the kit the chosen time, the picked day's label and the chosen kinds", () => {
    draw({ when: "day", date: "2026-12-09", kinds: ["outdoors", "wildlife"], view: "list" }, "Wed 9 Dec");
    expect(seen.when).toMatchObject({ value: "day", dayLabel: "Wed 9 Dec" });
    expect(seen.kinds?.value).toEqual(["outdoors", "wildlife"]);
  });

  it("a tap on a time moves to its address, keeping the kinds and the view", () => {
    draw({ when: "now", date: null, kinds: ["outdoors"], view: "map" });
    seen.when!.onChange("tonight");
    seen.when!.onChange("tomorrow");
    seen.when!.onChange("day");
    seen.when!.onChange("now");
    expect(seen.pushed.map((p) => p.to)).toEqual([
      "/explore?when=tonight&kinds=outdoors&view=map",
      "/explore?when=tomorrow&kinds=outdoors&view=map",
      "/explore?when=day&kinds=outdoors&view=map",
      "/explore?kinds=outdoors&view=map",
    ]);
    // The page does not jump to the top on each tap.
    expect(seen.pushed[0]!.opts).toEqual({ scroll: false });
  });

  it("a tap on a kind adds it, a second tap drops it, and All kinds clears them", () => {
    draw({ when: "weekend", date: null, kinds: ["outdoors"], view: "list" });
    seen.kinds!.onChange(["outdoors", "wildlife"]);
    seen.kinds!.onChange([]);
    draw({ when: "weekend", date: null, kinds: ["outdoors", "wildlife"], view: "list" });
    seen.kinds!.onChange(["wildlife"]);
    expect(seen.pushed.map((p) => p.to)).toEqual(["/explore?when=weekend&kinds=outdoors,wildlife", "/explore?when=weekend", "/explore?when=weekend&kinds=wildlife"]);
  });

  it("leaving Pick a day drops the date", () => {
    draw({ when: "day", date: "2026-12-09", kinds: [], view: "list" });
    seen.when!.onChange("weekend");
    expect(seen.pushed[0]!.to).toBe("/explore?when=weekend");
  });
});
