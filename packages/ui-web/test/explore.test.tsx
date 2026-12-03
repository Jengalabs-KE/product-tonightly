// pex40: the Explore parts. Every state in light and dark, behaviour, tap sizes, and the same exports as the web kit.
import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { readFileSync, readdirSync } from "node:fs";
import { resolve } from "node:path";
import {
  EXPLORE_KINDS, EXPLORE_WINDOWS, ExploreSourceLine, KindChips, MAX_CARD_REASONS, ThemeProvider, TimeSwitch, WhyLine, WhySheet,
  exploreStories, shownReasons, sourceText,
} from "../src";
import { StoryFrame } from "../src/gallery/Gallery";
import { SAMPLE_REASONS, SAMPLE_SOURCES } from "../src/explore/exploreStories";
import { TAP_MIN } from "../src/explore/ExploreParts";

const themed = (ui: React.ReactNode, theme: "light" | "dark" = "light") => render(<ThemeProvider theme={theme}>{ui}</ThemeProvider>);

describe("every state has a story, in light and dark", () => {
  it("covers each window, each chip state, the why line with 0, 1, 2 reasons, the sheet and the source line", () => {
    const ids = exploreStories.map((s) => s.id);
    for (const w of EXPLORE_WINDOWS) expect(ids).toContain(`explore-time-${w.value}`);
    expect(ids).toEqual(expect.arrayContaining([
      "explore-kinds-all", "explore-kinds-two", "explore-why-0", "explore-why-1", "explore-why-2", "explore-sheet",
      "explore-source-checked", "explore-source-unchecked",
    ]));
    expect(ids.filter((i) => i.startsWith("explore-kinds-") && !["all", "two"].some((x) => i.endsWith(x))).length).toBeGreaterThanOrEqual(1);
    expect(new Set(ids).size).toBe(ids.length);
  });
  for (const story of exploreStories) {
    for (const theme of ["light", "dark"] as const) {
      it(`${story.id} (${theme})`, () => {
        const { container } = render(<StoryFrame story={story} theme={theme} />);
        expect(container.textContent!.length).toBeGreaterThan(0);
        expect(container.innerHTML).toMatchSnapshot();
      });
    }
  }
  it("light and dark draw with different colours", () => {
    const story = exploreStories.find((s) => s.id === "explore-time-tonight")!;
    const light = render(<StoryFrame story={story} theme="light" />).container.innerHTML;
    const dark = render(<StoryFrame story={story} theme="dark" />).container.innerHTML;
    expect(light).not.toBe(dark);
  });
});

describe("time switch", () => {
  it("offers the six windows and marks the chosen one", () => {
    themed(<TimeSwitch value="tonight" onChange={() => undefined} />);
    const radios = screen.getAllByRole("radio");
    expect(radios).toHaveLength(6);
    expect(radios.filter((r) => r.getAttribute("aria-checked") === "true")).toHaveLength(1);
    expect(screen.getByRole("radio", { name: /^Tonight\./ }).getAttribute("aria-checked")).toBe("true");
    expect(screen.getByRole("radiogroup", { name: "When" })).toBeTruthy();
  });
  it("a tap picks that window", () => {
    const onChange = vi.fn();
    themed(<TimeSwitch value="now" onChange={onChange} />);
    fireEvent.click(screen.getByRole("radio", { name: /^This weekend\./ }));
    expect(onChange).toHaveBeenCalledWith("weekend");
  });
  it("Pick a day opens the picker when there is one, and shows the picked day", () => {
    const onPickDay = vi.fn();
    const onChange = vi.fn();
    themed(<TimeSwitch value="day" dayLabel="Sat 5 Dec" onChange={onChange} onPickDay={onPickDay} />);
    fireEvent.click(screen.getByRole("radio", { name: /^Sat 5 Dec\./ }));
    expect(onPickDay).toHaveBeenCalledTimes(1);
    expect(onChange).not.toHaveBeenCalled();
  });
  it("says what each window means in city time", () => {
    themed(<TimeSwitch value="now" onChange={() => undefined} />);
    expect(screen.getByRole("radio", { name: /17:00 to 05:00/ })).toBeTruthy();
    expect(screen.getByRole("radio", { name: /Friday 17:00 to Sunday midnight/ })).toBeTruthy();
  });
});

describe("kind chips", () => {
  it("shows All kinds and the ten kinds; All is on when nothing is chosen", () => {
    themed(<KindChips value={[]} onChange={() => undefined} />);
    expect(screen.getAllByRole("button")).toHaveLength(1 + EXPLORE_KINDS.length);
    expect(screen.getByRole("button", { name: "All kinds" }).getAttribute("aria-pressed")).toBe("true");
    expect(screen.getByRole("button", { name: "Wellness" }).getAttribute("aria-pressed")).toBe("false");
  });
  it("taps add a kind, take it off again, and All clears", () => {
    const onChange = vi.fn();
    themed(<KindChips value={["outdoors"]} onChange={onChange} />);
    fireEvent.click(screen.getByRole("button", { name: "Wellness" }));
    expect(onChange).toHaveBeenLastCalledWith(["outdoors", "wellness"]);
    fireEvent.click(screen.getByRole("button", { name: "Outdoors" }));
    expect(onChange).toHaveBeenLastCalledWith([]);
    fireEvent.click(screen.getByRole("button", { name: "All kinds" }));
    expect(onChange).toHaveBeenLastCalledWith([]);
  });
});

describe("why line", () => {
  it("never shows more than 2 reasons, however many there are", () => {
    themed(<WhyLine reasons={SAMPLE_REASONS} onWhy={() => undefined} />);
    expect(MAX_CARD_REASONS).toBe(2);
    expect(screen.getByText("Open till 23:00")).toBeTruthy();
    expect(screen.getByText("Dry afternoon, good for outdoors")).toBeTruthy();
    expect(screen.queryByText("You saved 4 rooftop bars")).toBeNull();
  });
  it("shows 0 and 1 reasons as they are, and Why this? opens the sheet", () => {
    const onWhy = vi.fn();
    const { unmount } = themed(<WhyLine reasons={[]} onWhy={onWhy} />);
    expect(screen.queryByText("Open till 23:00")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Why this?" }));
    expect(onWhy).toHaveBeenCalledTimes(1);
    unmount();
    themed(<WhyLine reasons={SAMPLE_REASONS.slice(0, 1)} />);
    expect(screen.getByText("Open till 23:00")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Why this?" })).toBeNull();
  });
  it("a sensitive fact is never a reason", () => {
    themed(<WhyLine reasons={[{ text: "Because you eat halal", sensitive: true }, { text: "Open all day" }]} />);
    expect(screen.queryByText(/halal/)).toBeNull();
    expect(screen.getByText("Open all day")).toBeTruthy();
  });
  it("personal reasons are left out on a shared screen and when personalisation is off", () => {
    expect(shownReasons(SAMPLE_REASONS, { shared: true }).map((r) => r.text)).not.toContain("You saved 4 rooftop bars");
    expect(shownReasons(SAMPLE_REASONS, { personalised: false }).map((r) => r.text)).not.toContain("You saved 4 rooftop bars");
    expect(shownReasons(SAMPLE_REASONS)).toHaveLength(3);
  });
});

describe("why sheet", () => {
  const sheet = (extra: Partial<React.ComponentProps<typeof WhySheet>> = {}) => (
    <WhySheet inline open onClose={() => undefined} reasons={SAMPLE_REASONS} sources={SAMPLE_SOURCES} personalised onPersonalisedChange={() => undefined} {...extra} />
  );
  it("shows every reason, where it comes from, the personalisation switch and Not for me", () => {
    const onNotForMe = vi.fn();
    const onClose = vi.fn();
    themed(sheet({ onNotForMe, onClose }));
    const dialog = screen.getByRole("dialog", { name: "Why this?" });
    for (const r of SAMPLE_REASONS) expect(within(dialog).getByText(r.text)).toBeTruthy();
    expect(within(dialog).getByText("Found on the venue's own site, checked 2h ago")).toBeTruthy();
    expect(within(dialog).getByText("Found on the ticket page")).toBeTruthy();
    expect(within(dialog).getAllByRole("link")).toHaveLength(2);
    expect(within(dialog).getByRole("switch").getAttribute("aria-checked")).toBe("true");
    fireEvent.click(within(dialog).getByRole("button", { name: "Not for me" }));
    expect(onNotForMe).toHaveBeenCalledTimes(1);
    expect(onClose).toHaveBeenCalledTimes(1);
  });
  it("the switch reports a change", () => {
    const onChange = vi.fn();
    themed(sheet({ onPersonalisedChange: onChange }));
    fireEvent.click(screen.getByRole("switch"));
    expect(onChange).toHaveBeenCalledWith(false);
  });
  it("with personalisation off, personal reasons drop out; sensitive ones never show", () => {
    themed(sheet({ personalised: false, reasons: [...SAMPLE_REASONS, { text: "Because you eat halal", sensitive: true }] }));
    expect(screen.queryByText("You saved 4 rooftop bars")).toBeNull();
    expect(screen.queryByText(/halal/)).toBeNull();
    expect(screen.getByText("Open till 23:00")).toBeTruthy();
  });
  it("is closed when open is false", () => {
    themed(sheet({ open: false }));
    expect(screen.queryByRole("dialog")).toBeNull();
  });
});

describe("source line", () => {
  it("shows the source, the check time and a link out", () => {
    themed(<ExploreSourceLine source="the venue's own site" checked="2h ago" href="https://example.com/venue" />);
    expect(screen.getByText("Found on the venue's own site, checked 2h ago")).toBeTruthy();
    expect(screen.getByRole("link", { name: /^Open source/ })).toBeTruthy();
  });
  it("leaves the check time out when there is none, and the link out when there is no link", () => {
    themed(<ExploreSourceLine source="Overture Maps" />);
    expect(screen.getByText("Found on Overture Maps")).toBeTruthy();
    expect(screen.queryByRole("link")).toBeNull();
    expect(sourceText("X", "1 day ago")).toBe("Found on X, checked 1 day ago");
  });
});

describe("tap sizes (kit rule: controls 40 or more; small controls padded out to 44)", () => {
  /** Every control the Explore parts draw, across every story. */
  const controls = () => {
    const out: HTMLElement[] = [];
    for (const story of exploreStories) {
      const { container, unmount } = render(<StoryFrame story={story} theme="light" />);
      container.querySelectorAll<HTMLElement>("button, a[href], [role=radio], [role=switch]").forEach((el) => out.push(el.cloneNode(true) as HTMLElement));
      unmount();
    }
    return out;
  };
  // Controls the kit already sizes and tests in kit.css (a11y.test.tsx): chips pad to 44, the icon button and the switch row are 44.
  const KIT_SIZED = ["tn-chip", "tn-ibtn", "tn-toggle", "tn-btn"];
  it("TAP_MIN is 44", () => expect(TAP_MIN).toBe(44));
  it("every control is 44px tall in its own style, or uses a kit control with its own 44px test", () => {
    const list = controls();
    expect(list.length).toBeGreaterThan(40);
    for (const el of list) {
      const own = parseFloat(el.style.minHeight || "0");
      const kit = KIT_SIZED.some((c) => el.classList.contains(c));
      expect(own >= TAP_MIN || kit, el.outerHTML.slice(0, 140)).toBe(true);
    }
  });
  it("the kit controls these parts rely on keep their 44px rules in kit.css", () => {
    const css = readFileSync(resolve(__dirname, "../src/styles/kit.css"), "utf8");
    expect(css).toMatch(/\.tn-chip::after \{ content: ""; position: absolute; inset: -0\.25rem 0; \}/);
    expect(css).toMatch(/\.tn-toggle-wrap \{[^}]*min-height: 2\.75rem/);
    expect(css).toMatch(/\.tn-btn \{[^}]*min-height: 3\.25rem/s);
  });
});

describe("export parity with the web kit", () => {
  const names = ["TimeSwitch", "KindChips", "WhyLine", "WhySheet", "ExploreSourceLine"];
  const modelSrc = (kit: string) => readFileSync(resolve(__dirname, `../../${kit}/src/explore/model.ts`), "utf8");
  const partsSrc = (kit: string) => readFileSync(resolve(__dirname, `../../${kit}/src/explore/ExploreParts.tsx`), "utf8");
  const indexSrc = (kit: string) => readFileSync(resolve(__dirname, `../../${kit}/src/index.ts`), "utf8");
  /** The props type of a part, with the on-handler names normalised (onPress and onClick are the one difference). */
  const propsOf = (src: string, name: string) => {
    const m = new RegExp(`export type ${name}Props = \\{([\\s\\S]*?)\\n\\};`).exec(src);
    if (!m) throw new Error(`no props type for ${name}`);
    return [...m[1]!.matchAll(/^\s{2}(\w+)(\??):/gm)].map((x) => `${x[1]}${x[2]}`).sort();
  };
  it("both kits export the same five names", () => {
    for (const kit of ["ui-native", "ui-web"]) {
      const idx = indexSrc(kit);
      for (const n of names) expect(idx, `${kit} exports ${n}`).toMatch(new RegExp(`\\b${n}\\b`));
      for (const f of ["explore/ExploreParts"]) expect(idx).toContain(f);
    }
  });
  it("the five parts take the same props in both kits", () => {
    for (const n of names) expect(propsOf(partsSrc("ui-web"), n), n).toEqual(propsOf(partsSrc("ui-native"), n));
  });
  it("the model (windows, kinds, reasons) is the same file in both kits", () => {
    expect(modelSrc("ui-web")).toBe(modelSrc("ui-native"));
  });
  it("lists both kits' explore folders", () => {
    expect(readdirSync(resolve(__dirname, "../../ui-web/src/explore"))).toContain("ExploreParts.tsx");
  });
});
