// pex40: the Explore parts, on the v2 kit since pui30. Every state in light and dark, behaviour, tap sizes, the
// `windows` prop, a scan that the parts draw from v2 tokens only, and the same exports as the web kit.
import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { readFileSync, readdirSync } from "node:fs";
import { resolve } from "node:path";
import {
  EXPLORE_KINDS, EXPLORE_WINDOWS, ExploreSourceLine, KindChips, MAX_CARD_REASONS, TimeSwitch, WhyLine, WhySheet,
  PUBLIC_REASON_CODES, exploreStories, isPersonalReason, safeHref, shownReasons, sourceText,
} from "../src";
import { ThemeProvider, themeColors, tokens } from "../src/v2";
import { StoryFrame } from "../src/v2/stories";
import { SAMPLE_REASONS, SAMPLE_SOURCES } from "../src/explore/exploreStories";
import { shownWindows } from "../src/explore/model";
import { TAP_MIN, slopFor } from "../src/explore/tap";

const themed = (ui: React.ReactNode, theme: "light" | "dark" = "light") => render(<ThemeProvider theme={theme}>{ui}</ThemeProvider>);

describe("every state has a story, in light and dark", () => {
  it("covers each window, each chip state, the why line with 0, 1, 2 reasons, the sheet and the source line", () => {
    const ids = exploreStories.map((s) => s.id);
    for (const w of EXPLORE_WINDOWS) expect(ids).toContain(`explore-time-${w.value}`);
    expect(ids).toEqual(expect.arrayContaining([
      "explore-kinds-all", "explore-kinds-two", "explore-why-0", "explore-why-1", "explore-why-2", "explore-sheet",
      "explore-source-checked", "explore-source-unchecked", "explore-time-three",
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

describe("time switch: the windows prop (pui30)", () => {
  const names = () => screen.getAllByRole("radio").map((r) => r.getAttribute("aria-label")!.split(".")[0]);
  it("with Now, Tonight and This weekend, only those three pills show", () => {
    themed(<TimeSwitch value="tonight" onChange={() => undefined} windows={["now", "tonight", "weekend"]} />);
    expect(names()).toEqual(["Now", "Tonight", "This weekend"]);
    expect(screen.queryByRole("radio", { name: /^Today\./ })).toBeNull();
    expect(screen.queryByRole("radio", { name: /^Tomorrow\./ })).toBeNull();
    expect(screen.queryByRole("radio", { name: /^Pick a day\./ })).toBeNull();
    expect(screen.getByRole("radio", { name: /^Tonight\./ }).getAttribute("aria-checked")).toBe("true");
  });
  it("the pills keep the spec's order and show each window once, whatever order the screen names them", () => {
    themed(<TimeSwitch value="now" onChange={() => undefined} windows={["weekend", "now", "now", "tonight"]} />);
    expect(names()).toEqual(["Now", "Tonight", "This weekend"]);
  });
  it("a tap on a shown pill picks that window", () => {
    const onChange = vi.fn();
    themed(<TimeSwitch value="now" onChange={onChange} windows={["now", "tonight", "weekend"]} />);
    fireEvent.click(screen.getByRole("radio", { name: /^This weekend\./ }));
    expect(onChange).toHaveBeenCalledWith("weekend");
  });
  it("left out, empty or with names it does not know, all six show", () => {
    expect(shownWindows(undefined)).toHaveLength(6);
    expect(shownWindows([])).toHaveLength(6);
    expect(shownWindows(["nowhere"] as never)).toHaveLength(6);
    expect(shownWindows("now" as never)).toHaveLength(6);
    expect(shownWindows(["day"]).map((w) => w.value)).toEqual(["day"]);
  });
  it("Pick a day still opens the day picker when it is one of the pills", () => {
    const onPickDay = vi.fn();
    themed(<TimeSwitch value="now" onChange={() => undefined} onPickDay={onPickDay} windows={["now", "day"]} />);
    fireEvent.click(screen.getByRole("radio", { name: /^Pick a day\./ }));
    expect(onPickDay).toHaveBeenCalledTimes(1);
  });
});

describe("kind chips", () => {
  it("shows All kinds and the ten kinds; All is on when nothing is chosen", () => {
    themed(<KindChips value={[]} onChange={() => undefined} />);
    expect(screen.getAllByRole("button")).toHaveLength(1 + EXPLORE_KINDS.length);
    // The v2 chip says "chosen" with aria-pressed.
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
    themed(<WhyLine reasons={[{ text: "Because you eat halal", sensitive: true }, { code: "time.open_all_day", text: "Open all day" }]} />);
    expect(screen.queryByText(/halal/)).toBeNull();
    expect(screen.getByText("Open all day")).toBeTruthy();
  });
  it("personal reasons are left out on a shared screen and when personalisation is off", () => {
    const mine = { shared: false, personalised: true };
    expect(shownReasons(SAMPLE_REASONS, mine)).toHaveLength(3);
    expect(shownReasons(SAMPLE_REASONS, { ...mine, shared: true }).map((r) => r.text)).not.toContain("You saved 4 rooftop bars");
    expect(shownReasons(SAMPLE_REASONS, { ...mine, personalised: false }).map((r) => r.text)).not.toContain("You saved 4 rooftop bars");
  });
  it("the code decides what is personal: the reply sends no flag", () => {
    for (const code of ["taste.saved_similar", "taste.been_before", "taste.follows", "taste.matches", "taste.asked", "friends.going", "friends.saved"]) {
      expect(isPersonalReason({ code, text: "x" }), code).toBe(true);
      expect(shownReasons([{ code, text: "x" }], { shared: true, personalised: true }), code).toHaveLength(0);
      expect(shownReasons([{ code, text: "x" }], { shared: false, personalised: false }), code).toHaveLength(0);
      expect(shownReasons([{ code, text: "x" }], { shared: false, personalised: true }), code).toHaveLength(1);
      // location alone never shows a taste or friends reason
      expect(shownReasons([{ code, text: "x" }], { shared: false, personalised: false, locationOn: true }), code).toHaveLength(0);
    }
    expect(isPersonalReason({ code: "distance.minutes", text: "x" })).toBe(true);
    for (const code of PUBLIC_REASON_CODES) expect(isPersonalReason({ code, text: "x" }), code).toBe(false);
    expect(PUBLIC_REASON_CODES.size).toBe(19);
    expect(isPersonalReason({ code: "distance.area", text: "In Karen" })).toBe(false);
  });
  it("a reason with no code, or a code the kit does not know, counts as personal", () => {
    expect(isPersonalReason({ text: "No code" })).toBe(true);
    expect(isPersonalReason({ code: "taste.new_kind", text: "x" })).toBe(true);
    expect(isPersonalReason({ code: "something.else", text: "x" })).toBe(true);
    expect(isPersonalReason({ code: "time.open_till", text: "x", personal: false })).toBe(false);
    expect(isPersonalReason({ code: "friends.going", text: "x", personal: false })).toBe(true);
    expect(isPersonalReason({ code: "time.open_till", text: "x", personal: true })).toBe(true);
  });
  it("fails closed: with nothing said, the screen counts as shared and personalisation as off", () => {
    expect(shownReasons(SAMPLE_REASONS).map((r) => r.text)).toEqual(["Open till 23:00", "Dry afternoon, good for outdoors"]);
    expect(shownReasons(SAMPLE_REASONS, { personalised: true })).toHaveLength(2);
    expect(shownReasons(SAMPLE_REASONS, { shared: false })).toHaveLength(2);
    themed(<WhyLine reasons={[SAMPLE_REASONS[2]!, SAMPLE_REASONS[0]!]} />);
    expect(screen.queryByText("You saved 4 rooftop bars")).toBeNull();
    expect(screen.getByText("Open till 23:00")).toBeTruthy();
  });
  it("the distance reason follows the location setting alone, not personalisation", () => {
    const d = [{ code: "distance.minutes", text: "9 minutes from you" }];
    expect(shownReasons(d, { shared: false, personalised: false, locationOn: true })).toHaveLength(1);
    expect(shownReasons(d, { shared: false, personalised: true, locationOn: true })).toHaveLength(1);
    // location off or left out: hidden, whatever personalisation says
    expect(shownReasons(d, { shared: false, personalised: true, locationOn: false })).toHaveLength(0);
    expect(shownReasons(d, { shared: false, personalised: true })).toHaveLength(0);
    expect(shownReasons(d, { shared: false })).toHaveLength(0);
    // a shared screen, or "shared" left out: hidden even with location on
    expect(shownReasons(d, { shared: true, personalised: true, locationOn: true })).toHaveLength(0);
    expect(shownReasons(d, { personalised: true, locationOn: true })).toHaveLength(0);
    // forged values do not count as on
    for (const bad of [1, "true", "yes", {}, null]) {
      const forged = { shared: false, personalised: true, locationOn: bad } as never;
      expect(shownReasons(d, forged), String(bad)).toHaveLength(0);
    }
    expect(shownReasons(d, { shared: 0, locationOn: true } as never)).toHaveLength(0);
    // a sensitive reason is never shown, a reason with no or an unknown code ignores the location setting
    expect(shownReasons([{ code: "distance.minutes", text: "x", sensitive: true }], { shared: false, locationOn: true })).toHaveLength(0);
    expect(shownReasons([{ text: "No code" }, { code: "something.else", text: "x" }], { shared: false, personalised: false, locationOn: true })).toHaveLength(0);
  });
  it("Ask 7: personalisation off, location on: the card reads Open till 02:00, then 9 minutes from you", () => {
    const reasons = [
      { code: "time.open_till", text: "Open till 02:00" },
      { code: "distance.minutes", text: "9 minutes from you" },
      { code: "taste.saved_similar", text: "You saved 4 rooftop bars" },
    ];
    themed(<WhyLine reasons={reasons} shared={false} personalised={false} locationOn />);
    expect(screen.getByText("Open till 02:00")).toBeTruthy();
    expect(screen.getByText("9 minutes from you")).toBeTruthy();
    expect(screen.queryByText("You saved 4 rooftop bars")).toBeNull();
    expect(shownReasons(reasons, { shared: false, personalised: false, locationOn: true }).map((r) => r.text)).toEqual(["Open till 02:00", "9 minutes from you"]);
  });
  it("the why line hides the distance reason with location off, and on a shared screen", () => {
    const reasons = [{ code: "time.open_till", text: "Open till 02:00" }, { code: "distance.minutes", text: "9 minutes from you" }];
    const { unmount } = themed(<WhyLine reasons={reasons} shared={false} personalised />);
    expect(screen.queryByText("9 minutes from you")).toBeNull();
    unmount();
    themed(<WhyLine reasons={reasons} shared personalised locationOn />);
    expect(screen.queryByText("9 minutes from you")).toBeNull();
    expect(screen.getByText("Open till 02:00")).toBeTruthy();
  });
  it("a link out is http or https only", () => {
    expect(safeHref("https://example.com/venue")).toBe("https://example.com/venue");
    expect(safeHref("http://example.com")).toBe("http://example.com");
    for (const bad of ["javascript:alert(1)", "data:text/html,x", "tel:+254700000000", "plansy://plan/1", "//example.com", "", undefined]) {
      expect(safeHref(bad), String(bad)).toBeUndefined();
    }
  });
});

describe("why sheet", () => {
  const sheet = (extra: Partial<React.ComponentProps<typeof WhySheet>> = {}) => (
    <WhySheet inline open onClose={() => undefined} reasons={SAMPLE_REASONS} sources={SAMPLE_SOURCES} shared={false} personalised onPersonalisedChange={() => undefined} {...extra} />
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
  it("the sheet shows the distance reason with location on and personalisation off, and not otherwise", () => {
    const reasons = [{ code: "time.open_till", text: "Open till 02:00" }, { code: "distance.minutes", text: "9 minutes from you" }];
    const { unmount } = themed(sheet({ reasons, personalised: false, locationOn: true }));
    expect(screen.getByText("9 minutes from you")).toBeTruthy();
    unmount();
    const second = themed(sheet({ reasons, personalised: true }));
    expect(screen.queryByText("9 minutes from you")).toBeNull();
    second.unmount();
    themed(sheet({ reasons, personalised: true, locationOn: true, shared: true }));
    expect(screen.queryByText("9 minutes from you")).toBeNull();
  });
  it("on a shared screen, or with nothing said, there is no personal reason and no switch", () => {
    const { unmount } = themed(sheet({ shared: true }));
    expect(screen.queryByText("You saved 4 rooftop bars")).toBeNull();
    expect(screen.queryByRole("switch")).toBeNull();
    unmount();
    themed(sheet({ shared: undefined }));
    expect(screen.queryByText("You saved 4 rooftop bars")).toBeNull();
    expect(screen.queryByRole("switch")).toBeNull();
  });
  it("draws no switch when nothing listens to it", () => {
    themed(sheet({ onPersonalisedChange: undefined }));
    expect(screen.queryByRole("switch")).toBeNull();
  });
  it("a source whose link is not http or https gets no link", () => {
    themed(sheet({ sources: [{ name: "a bad page", href: "javascript:alert(1)" }, { name: "a phone line", href: "tel:+254700000000" }] }));
    expect(screen.getByText("Found on a bad page")).toBeTruthy();
    expect(screen.queryAllByRole("link")).toHaveLength(0);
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
    expect(screen.getByRole("link", { name: "Open source: the venue's own site" })).toBeTruthy();
  });
  it("leaves the check time out when there is none, and the link out when there is no link", () => {
    themed(<ExploreSourceLine source="Overture Maps" />);
    expect(screen.getByText("Found on Overture Maps")).toBeTruthy();
    expect(screen.queryByRole("link")).toBeNull();
    expect(sourceText("X", "1 day ago")).toBe("Found on X, checked 1 day ago");
  });
});

describe("tap sizes (README: controls 40 or more; small controls get hitSlop to 44)", () => {
  it("slopFor grows any visible size to at least 44", () => {
    for (let h = 10; h <= 44; h++) {
      const s = slopFor(h);
      expect(h + s.top + s.bottom).toBeGreaterThanOrEqual(TAP_MIN);
    }
    expect(TAP_MIN).toBe(44);
  });
  const src = readFileSync(resolve(__dirname, "../src/explore/ExploreParts.tsx"), "utf8");
  it("every Pressable in the Explore parts is 44 tall or has hitSlop to 44", () => {
    const tags = [...src.matchAll(/<Pressable\b(?:[^>]|=>)*?>/gs)].map((m) => m[0]);
    expect(tags.length).toBeGreaterThanOrEqual(3);
    for (const tag of tags) {
      const body = src.slice(src.indexOf(tag), src.indexOf("</Pressable>", src.indexOf(tag)));
      expect(/hitSlop=\{[^}]*slopFor\(|minHeight: TAP_MIN/.test(body), tag.slice(0, 120)).toBe(true);
    }
  });
  it("the parts built from v2 kit controls (chips, switch) keep the kit's own 44px rule", () => {
    const controls = readFileSync(resolve(__dirname, "../src/v2/controls.tsx"), "utf8");
    expect(controls).toMatch(/export const TAP = space\["cell-min"\]/);
    expect(controls).toMatch(/minHeight: TAP, minWidth: TAP, justifyContent: "center", alignSelf: "flex-start"/);
    expect(controls).toMatch(/role="switch"[^]*?minHeight: TAP/);
  });
});

describe("the parts draw from v2 tokens only (pui30)", () => {
  const src = readFileSync(resolve(__dirname, "../src/explore/ExploreParts.tsx"), "utf8");
  const stories = readFileSync(resolve(__dirname, "../src/explore/exploreStories.tsx"), "utf8");
  it("imports only v2 kit parts, never the old kit's theme or components", () => {
    const imports = [...src.matchAll(/from "([^"]+)"/g)].map((m) => m[1]!);
    for (const from of imports) expect(["react-native", "./model", "./tap"].includes(from) || from.startsWith("../v2/"), from).toBe(true);
    expect(src).not.toMatch(/from "\.\.\/(theme|components|gallery)/);
    expect(stories).not.toMatch(/gallery/);
  });
  it("writes no colour of its own: no hex, rgb(), hsl() or named colour", () => {
    for (const text of [src, stories]) {
      expect(text).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
      expect(text).not.toMatch(/\b(?:rgba?|hsla?)\(/);
      expect(text).not.toMatch(/(?:color|Color|background)\s*:\s*"(?!transparent)[a-z]+"/);
    }
  });
  it("every colour in the drawn HTML is a v2 theme role, in light and dark", () => {
    for (const theme of ["light", "dark"] as const) {
      const c = themeColors[theme];
      const roles = new Set<string>();
      const add = (hex: string) => {
        const m = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})?$/i.exec(hex)!;
        const a = m[4] ? Math.round((parseInt(m[4], 16) / 255) * 100) / 100 : 1;
        roles.add(`${parseInt(m[1]!, 16)},${parseInt(m[2]!, 16)},${parseInt(m[3]!, 16)},${a}`);
      };
      for (const v of Object.values(c)) if (/^#[0-9a-f]{6}([0-9a-f]{2})?$/i.test(v)) add(v);
      // The sheet's shadow and the chip's knob shadow are token colours too (tokens.shadow).
      for (const s of Object.values(tokens.shadow)) add(s.color);
      for (const story of exploreStories) {
        const { container, unmount } = render(<StoryFrame story={story} theme={theme} />);
        const html = container.innerHTML;
        for (const m of html.matchAll(/rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*(?:,\s*([\d.]+)\s*)?\)/g)) {
          const key = `${m[1]},${m[2]},${m[3]},${Math.round(Number(m[4] ?? 1) * 100) / 100}`;
          if (key === "0,0,0,0") continue; // transparent
          expect(roles.has(key), `${story.id} (${theme}) draws ${m[0]}`).toBe(true);
        }
        unmount();
      }
    }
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
