import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { useState } from "react";
import * as v2 from "../src/v2";
import { GOOD_FOR, GoodForChips, ThemeProvider, goodForBuzzStories, type GoodForChipsProps, type GoodForId } from "../src/v2";
import { StoryFrame, type Story } from "../src/v2/stories";
import { contrast } from "../src/a11y/contrast";
import { NOT_TOKENS, THEMES, allRules, block, blockRules, cssWithoutBlock, decl, native, newExports, pkg, propNames, px, read, role, roleOf } from "./pui04Helpers";

// The stories have the same type as the kit's other stories (checked by the compiler).
const typed: Story[] = goodForBuzzStories;
const chipStories = typed.filter((s) => s.component === "GoodFor");

const chips = () => within(screen.getByRole("group", { name: "Good for" })).getAllByRole("button").filter((b) => b.classList.contains("gf-chip"));
const chip = (name: string) => screen.getByRole("button", { name });
const dialog = () => screen.queryByRole("dialog", { name: "How many of you?" });
const count = () => document.querySelector(".gf-val")!.firstChild!.textContent;

/** A row that keeps its own state, as a screen would, and reports every call. */
function Host({ start = [], size, onChange, onGroupSize, ...rest }: { start?: GoodForId[]; size?: number; onChange?: (ids: GoodForId[]) => void; onGroupSize?: (n: number) => void } & Partial<GoodForChipsProps>) {
  const [ids, setIds] = useState<GoodForId[]>(start);
  const [n, setN] = useState<number | undefined>(size);
  return (
    <GoodForChips {...rest} value={ids} groupSize={n}
      onChange={(next) => { onChange?.(next); setIds(next); }}
      onGroupSize={(next) => { onGroupSize?.(next); setN(next); }} />
  );
}

describe("stories", () => {
  it("there is a story for every chip state", () => {
    expect(chipStories.map((s) => s.id)).toEqual(["GoodFor-none", "GoodFor-one", "GoodFor-several", "GoodFor-groups-sheet", "GoodFor-groups-on", "GoodFor-min", "GoodFor-max"]);
  });

  for (const story of chipStories) {
    for (const theme of THEMES) {
      it(`${story.id} (${theme})`, () => {
        const { container } = render(<StoryFrame story={story} theme={theme} />);
        expect(container.querySelectorAll(".gf-chip")).toHaveLength(8);
        expect(container.innerHTML).toMatchSnapshot();
      });
    }
  }

  it("the stories show what their names say", () => {
    const show = (id: string) => render(<StoryFrame story={chipStories.find((s) => s.id === id)!} theme="light" />);
    const on = () => chips().filter((c) => c.getAttribute("aria-pressed") === "true").map((c) => c.textContent);
    let r = show("GoodFor-none");
    expect(on()).toEqual([]);
    expect(dialog()).toBeNull();
    r.unmount();
    r = show("GoodFor-one");
    expect(on()).toEqual(["Dates"]);
    r.unmount();
    r = show("GoodFor-several");
    expect(on()).toEqual(["Dates", "Sunsets", "On a budget"]);
    r.unmount();
    r = show("GoodFor-groups-sheet");
    expect(dialog()).toBeTruthy();
    expect(count()).toBe("4");
    r.unmount();
    r = show("GoodFor-groups-on");
    expect(on()).toEqual(["Groups of 6"]);
    r.unmount();
    r = show("GoodFor-min");
    expect(count()).toBe("2");
    expect(chip("One fewer").getAttribute("aria-disabled")).toBe("true");
    r.unmount();
    show("GoodFor-max");
    expect(count()).toBe("20");
    expect(chip("One more").getAttribute("aria-disabled")).toBe("true");
  });
});

describe("eight occasions", () => {
  it("the row shows the label and the 8 occasions in order, from GOOD_FOR", () => {
    expect(GOOD_FOR.map((o) => [o.id, o.label])).toEqual([
      ["dates", "Dates"], ["groups", "Groups"], ["kids", "Kids"], ["after-work", "After work"],
      ["sundowners", "Sunsets"], ["birthdays", "Birthdays"], ["outdoors", "Outdoors"], ["budget", "On a budget"],
    ]);
    const { container } = render(<GoodForChips value={[]} onChange={() => undefined} />);
    expect(container.querySelector(".gf-label")!.textContent).toBe("Good for");
    expect(chips().map((c) => c.textContent)).toEqual(GOOD_FOR.map((o) => o.label));
    expect(chips().map((c) => c.getAttribute("data-id"))).toEqual(GOOD_FOR.map((o) => o.id));
    // One row: every chip sits in the one scrolling row.
    expect(container.querySelectorAll(".gf-row")).toHaveLength(1);
    expect(container.querySelectorAll(".gf-row > .gf-chip")).toHaveLength(8);
  });

  it("another label names the row too", () => {
    render(<GoodForChips value={[]} onChange={() => undefined} label="Occasion" />);
    expect(screen.getByRole("group", { name: "Occasion" })).toBeTruthy();
  });
});

describe("toggle", () => {
  it("a tap turns a chip on, a second tap turns it off, and several can be on", () => {
    const onChange = vi.fn();
    render(<Host onChange={onChange} />);
    fireEvent.click(chip("Dates"));
    expect(onChange).toHaveBeenLastCalledWith(["dates"]);
    fireEvent.click(chip("Kids"));
    expect(onChange).toHaveBeenLastCalledWith(["dates", "kids"]);
    fireEvent.click(chip("On a budget"));
    expect(onChange).toHaveBeenLastCalledWith(["dates", "kids", "budget"]);
    expect(chips().filter((c) => c.getAttribute("aria-pressed") === "true")).toHaveLength(3);
    fireEvent.click(chip("Dates"));
    expect(onChange).toHaveBeenLastCalledWith(["kids", "budget"]);
    expect(onChange).toHaveBeenCalledTimes(4);
    // Kids and On a budget only report their id: no sheet, nothing else.
    expect(dialog()).toBeNull();
  });
});

describe("one selected look", () => {
  for (const theme of THEMES) {
    it(`every chosen chip looks the same, shows the tick and is marked chosen (${theme})`, () => {
      render(<ThemeProvider theme={theme}><GoodForChips value={["dates", "groups", "budget"]} groupSize={6} onChange={() => undefined} /></ThemeProvider>);
      const on = chips().filter((c) => ["dates", "groups", "budget"].includes(c.getAttribute("data-id")!));
      const off = chips().filter((c) => !on.includes(c));
      expect(on).toHaveLength(3);
      expect(off).toHaveLength(5);
      for (const c of on) {
        expect(c.className).toBe("gf-chip on");
        expect(c.firstElementChild!.className).toBe("gf-pill t-label");
        expect(c.getAttribute("aria-pressed")).toBe("true");
        expect(c.querySelectorAll("svg")).toHaveLength(1);
      }
      for (const c of off) {
        expect(c.className).toBe("gf-chip");
        expect(c.firstElementChild!.className).toBe("gf-pill t-body");
        expect(c.getAttribute("aria-pressed")).toBe("false");
        expect(c.querySelector("svg")).toBeNull();
      }
    });
  }

  it("the look is KIT.md's: ink fill with light text; there is no second selected style", () => {
    expect(decl(".gf-chip.on .gf-pill")).toEqual({ background: "var(--text)", color: "var(--bg)" });
    const selected = blockRules.filter((r) => r.selectors.some((s) => /\.on\b|\.sel\b|aria-pressed/.test(s)));
    expect(selected).toHaveLength(1);
  });
});

describe("groups stepper", () => {
  it("a tap on Groups opens the sheet and does not call onChange yet", () => {
    const onChange = vi.fn(), onGroupSize = vi.fn();
    render(<Host onChange={onChange} onGroupSize={onGroupSize} />);
    expect(dialog()).toBeNull();
    fireEvent.click(chip("Groups"));
    expect(dialog()).toBeTruthy();
    expect(count()).toBe("4");
    expect(onChange).not.toHaveBeenCalled();
    expect(onGroupSize).not.toHaveBeenCalled();
    expect(chip("Groups").getAttribute("aria-pressed")).toBe("false");
  });

  it("plus and minus change the number and stop at 2 and 20", () => {
    render(<Host />);
    fireEvent.click(chip("Groups"));
    fireEvent.click(chip("One more"));
    expect(count()).toBe("5");
    for (let i = 0; i < 6; i++) fireEvent.click(chip("One fewer"));
    expect(count()).toBe("2");
    expect(chip("One fewer").getAttribute("aria-disabled")).toBe("true");
    expect(chip("One more").getAttribute("aria-disabled")).toBe("false");
    for (let i = 0; i < 30; i++) fireEvent.click(chip("One more"));
    expect(count()).toBe("20");
    expect(chip("One more").getAttribute("aria-disabled")).toBe("true");
    expect(chip("One fewer").getAttribute("aria-disabled")).toBe("false");
  });

  it("Done calls onGroupSize(n) and onChange with groups added, and closes", () => {
    const onChange = vi.fn(), onGroupSize = vi.fn();
    render(<Host start={["dates"]} onChange={onChange} onGroupSize={onGroupSize} />);
    fireEvent.click(chip("Groups"));
    fireEvent.click(chip("One more"));
    fireEvent.click(chip("One more"));
    fireEvent.click(chip("Done"));
    expect(onGroupSize).toHaveBeenCalledTimes(1);
    expect(onGroupSize).toHaveBeenCalledWith(6);
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange).toHaveBeenCalledWith(["dates", "groups"]);
    expect(dialog()).toBeNull();
    expect(chip("Groups of 6").getAttribute("aria-pressed")).toBe("true");
  });

  it("closing without Done calls neither, by the close button, the dimmed area or Esc", () => {
    const onChange = vi.fn(), onGroupSize = vi.fn();
    render(<Host onChange={onChange} onGroupSize={onGroupSize} />);
    const closers = [
      () => fireEvent.click(within(dialog()!).getByRole("button", { name: "Close" })),
      () => fireEvent.click(document.querySelector(".scrim-btn")!),
      () => fireEvent.keyDown(document, { key: "Escape" }),
    ];
    for (const close of closers) {
      fireEvent.click(chip("Groups"));
      fireEvent.click(chip("One more"));
      close();
      expect(dialog()).toBeNull();
    }
    expect(onChange).not.toHaveBeenCalled();
    expect(onGroupSize).not.toHaveBeenCalled();
    expect(chip("Groups").getAttribute("aria-pressed")).toBe("false");
    // The number that was left behind is forgotten: the sheet starts again at 4.
    fireEvent.click(chip("Groups"));
    expect(count()).toBe("4");
  });

  it("starts at groupSize, and with groupSize 6 the chosen chip reads Groups of 6", () => {
    const { unmount } = render(<GoodForChips value={[]} groupSize={9} onChange={() => undefined} />);
    expect(chip("Groups")).toBeTruthy();
    fireEvent.click(chip("Groups"));
    expect(count()).toBe("9");
    unmount();
    render(<GoodForChips value={["groups"]} groupSize={6} onChange={() => undefined} />);
    expect(chip("Groups of 6").getAttribute("aria-pressed")).toBe("true");
  });

  it("a size that is not a whole number from 2 to 20 is not shown: the chip reads Groups and the sheet starts at 4", () => {
    for (const bad of [50, 21, 1, 0, -3, 6.5, Number.NaN, Number.POSITIVE_INFINITY, "6" as unknown as number, null, undefined]) {
      const on = render(<GoodForChips value={["groups"]} groupSize={bad} onChange={() => undefined} />);
      expect(chip("Groups").getAttribute("aria-pressed"), String(bad)).toBe("true");
      on.unmount();
      const off = render(<GoodForChips value={[]} groupSize={bad} onChange={() => undefined} initialSheetOpen inline />);
      expect(count(), String(bad)).toBe("4");
      off.unmount();
    }
    for (const good of [2, 20]) {
      const r = render(<GoodForChips value={["groups"]} groupSize={good} onChange={() => undefined} />);
      expect(chip(`Groups of ${good}`)).toBeTruthy();
      r.unmount();
    }
  });

  it("a tap on the chosen Groups chip turns it off without opening the sheet", () => {
    const onChange = vi.fn(), onGroupSize = vi.fn();
    render(<Host start={["groups", "kids"]} size={6} onChange={onChange} onGroupSize={onGroupSize} />);
    fireEvent.click(chip("Groups of 6"));
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange).toHaveBeenCalledWith(["kids"]);
    expect(onGroupSize).not.toHaveBeenCalled();
    expect(dialog()).toBeNull();
    expect(chip("Groups").getAttribute("aria-pressed")).toBe("false");
  });

  it("a second tap on Groups while the sheet is open keeps the number", () => {
    render(<Host inline />);
    fireEvent.click(chip("Groups"));
    fireEvent.click(chip("One more"));
    fireEvent.click(chip("One more"));
    fireEvent.click(chip("Groups"));
    expect(dialog()).toBeTruthy();
    expect(count()).toBe("6");
  });

  it("value and groupSize changing while the sheet is open: Done keeps the person's number and adds groups to the newest list", () => {
    const onChange = vi.fn(), onGroupSize = vi.fn();
    const at = (value: GoodForId[], groupSize: number) => <GoodForChips value={value} groupSize={groupSize} onChange={onChange} onGroupSize={onGroupSize} inline />;
    const { rerender } = render(at([], 4));
    fireEvent.click(chip("Groups"));
    fireEvent.click(chip("One more"));
    rerender(at(["kids"], 9));
    expect(count()).toBe("5");
    fireEvent.click(chip("Done"));
    expect(onGroupSize).toHaveBeenCalledWith(5);
    expect(onChange).toHaveBeenCalledWith(["kids", "groups"]);
  });

  it("the stepper says its number to screen readers", () => {
    render(<GoodForChips value={[]} onChange={() => undefined} initialSheetOpen inline />);
    const value = document.querySelector(".gf-val")!;
    expect(value.textContent).toBe("4 people");
    expect(value.getAttribute("aria-live")).toBe("polite");
    expect(screen.getByRole("group", { name: "Group size" })).toBeTruthy();
  });
});

describe("tap size", () => {
  it("every chip and both stepper buttons are at least 44 by 44", () => {
    for (const cls of [".gf-chip", ".gf-step"]) {
      const d = decl(cls);
      expect(px(d["min-width"] ?? d.width), `${cls} width`).toBeGreaterThanOrEqual(44);
      expect(px(d["min-height"] ?? d.height), `${cls} height`).toBeGreaterThanOrEqual(44);
    }
    render(<GoodForChips value={["dates"]} onChange={() => undefined} initialSheetOpen inline />);
    expect(chips().every((c) => c.classList.contains("gf-chip"))).toBe(true);
    expect(chip("One fewer").className).toBe("gf-step");
    expect(chip("One more").className).toBe("gf-step");
    // Done is the kit's button, which is never under 44 high.
    expect(chip("Done").className).toBe("btn full");
    expect(px(decl(".btn", allRules)["min-height"])).toBeGreaterThanOrEqual(44);
  });

  it("the scrolling row does not clip the chips' tap area", () => {
    const row = decl(".gf-row");
    // The row has no height of its own, so it grows to the 44pt chips inside it.
    expect(Object.keys(row).filter((k) => /^(max-|min-)?height$|^block-size$/.test(k))).toEqual([]);
    expect(row["overflow-x"]).toBe("auto");
    expect(decl(".gf-chip").flex).toBe("none");
    // The tap area is the button's own box (no pseudo-element that a scroller could cut), and the pill fits inside it.
    expect(block).not.toMatch(/::(before|after)/);
    expect(px(decl(".gf-pill").height)).toBe(34);
    expect(px(decl(".gf-pill").height)).toBeLessThanOrEqual(px(decl(".gf-chip")["min-height"]));
    // The focus ring is on the pill: 34 + 2 * (2 + 2.5) fits in 44, so the row does not cut it either.
    expect(34 + 2 * (2 + 2.5)).toBeLessThanOrEqual(px(decl(".gf-chip")["min-height"]));
  });
});

describe("keyboard", () => {
  it("chips and stepper buttons are real buttons", () => {
    render(<GoodForChips value={["dates"]} onChange={() => undefined} initialSheetOpen inline />);
    for (const b of [...chips(), chip("One fewer"), chip("One more"), chip("Done")]) {
      expect(b.tagName).toBe("BUTTON");
      expect(b.getAttribute("type")).toBe("button");
      expect(b.hasAttribute("tabindex")).toBe(false);
    }
    // At the limit the button says it is off but keeps focus (it is not removed from the tab order).
    expect(chip("One fewer").hasAttribute("disabled")).toBe(false);
  });

  it("they show a focus ring", () => {
    // The kit's ring for everything that can take focus.
    expect(decl(":focus-visible", allRules).outline).toBe("2.5px solid var(--primary)");
    // Chips draw the same ring on the pill; nothing else in the new block takes a ring away.
    expect(decl(".gf-chip:focus-visible .gf-pill").outline).toBe("2.5px solid var(--primary)");
    const removed = blockRules.filter((r) => /^(none|0)/.test(r.decl.outline ?? "")).flatMap((r) => r.selectors);
    expect(removed).toEqual([".gf-chip:focus-visible"]);
    for (const theme of THEMES) {
      expect(contrast(role(theme, "primary"), role(theme, "bg"))).toBeGreaterThanOrEqual(3);
      expect(contrast(role(theme, "primary"), role(theme, "sheet"))).toBeGreaterThanOrEqual(3);
    }
  });

  it("Esc closes the Groups sheet and focus returns to the Groups chip", () => {
    const onChange = vi.fn();
    render(<Host onChange={onChange} />);
    const groups = chip("Groups");
    groups.focus();
    fireEvent.click(groups);
    expect(document.activeElement).toBe(dialog());
    fireEvent.keyDown(document, { key: "Escape" });
    expect(dialog()).toBeNull();
    expect(document.activeElement).toBe(groups);
    expect(onChange).not.toHaveBeenCalled();
  });

  it("focus returns to the Groups chip after Done too, even when the click did not focus the chip", () => {
    render(<Host />);
    // Safari does not focus a button on click: the chip is not focused here.
    fireEvent.click(chip("Groups"));
    fireEvent.click(chip("Done"));
    expect(document.activeElement).toBe(chip("Groups of 4"));
  });
});

describe("contrast", () => {
  for (const theme of THEMES) {
    it(`text is at least 4.5:1 and control edges at least 3:1 (${theme})`, () => {
      const c = (fg: string, bg: string, base?: string) => contrast(role(theme, fg), role(theme, bg), base ? role(theme, base) : undefined);
      const pill = decl(".gf-pill");
      const on = decl(".gf-chip.on .gf-pill");
      const pages = ["bg", "surface"];
      for (const page of pages) {
        // A chip: its text on its fill, on the page.
        expect(c(roleOf(pill.color), roleOf(pill.background), page), `chip on ${page}`).toBeGreaterThanOrEqual(4.5);
        // The label over the row.
        expect(c(roleOf(decl(".gf-label").color), page), `label on ${page}`).toBeGreaterThanOrEqual(4.5);
        // The chosen chip's edge: its ink fill against the page.
        expect(c(roleOf(on.background), page), `chosen chip edge on ${page}`).toBeGreaterThanOrEqual(3);
      }
      // A chosen chip: light text and tick on the ink fill.
      expect(c(roleOf(on.color), roleOf(on.background))).toBeGreaterThanOrEqual(4.5);
      // The stepper sits in a sheet: the number, and the minus and plus glyphs (also when off at a limit).
      const stp = roleOf(decl(".gf-stp").background);
      expect(c(roleOf(decl(".gf-val").color), stp, "sheet")).toBeGreaterThanOrEqual(4.5);
      expect(c(roleOf(decl(".gf-step").color), stp, "sheet")).toBeGreaterThanOrEqual(3);
      expect(c(roleOf(decl('.gf-step[aria-disabled="true"]').color), stp, "sheet")).toBeGreaterThanOrEqual(3);
      // Done is the kit's filled button.
      expect(c("on-primary", "primary")).toBeGreaterThanOrEqual(4.5);
    });

    it(`the stepper pill has a ring of at least 3:1 against the sheet (${theme})`, () => {
      const ring = /^inset 0 0 0 1px var\(--([a-z-]+)\)$/.exec(decl(".gf-stp")["box-shadow"] ?? "")?.[1];
      expect(ring).toBe("control-edge");
      expect(contrast(role(theme, ring!), role(theme, "sheet"))).toBeGreaterThanOrEqual(3);
    });
  }
});

describe("parity", () => {
  const web = read(pkg, "src/v2/index.ts");
  const phone = read(native, "src/v2/index.ts");

  it("both kits export the same new names", () => {
    expect(newExports(web)).toEqual(newExports(phone));
    for (const name of ["GoodForChips", "GOOD_FOR", "BuzzPill", "BuzzLine", "BuzzSheet", "goodForBuzzStories"]) {
      expect(newExports(web).join("\n")).toContain(name);
      expect(name in v2).toBe(true);
    }
    for (const type of ["GoodForChipsProps", "BuzzPillProps", "BuzzLineProps", "BuzzSheetProps", "BuzzTextLike", "BuzzSheetLike", "BuzzIconKind"]) {
      expect(newExports(web).join("\n")).toContain(`type ${type}`);
    }
  });

  it("the props types list the same prop names (but for onPress and onClick)", () => {
    const same = (n: string) => (n === "onPress" ? "onClick" : n);
    for (const [file, type, names] of [
      ["goodFor.tsx", "GoodForChipsProps", ["groupSize", "initialSheetOpen", "inline", "label", "onChange", "onGroupSize", "value"]],
      ["buzz.tsx", "BuzzPillProps", ["onPhoto", "testID", "text"]],
      ["buzz.tsx", "BuzzLineProps", ["onOpen", "text"]],
      ["buzz.tsx", "BuzzSheetProps", ["inline", "onClose", "open", "sheet", "ticketHref"]],
    ] as const) {
      const here = propNames(read(pkg, "src/v2", file), type);
      const there = propNames(read(native, "src/v2", file), type).map(same).sort();
      expect(here).toEqual([...names]);
      expect(there).toEqual(here);
    }
  });

  it("the occasions and the stories are the same in both kits", () => {
    const list = (src: string) => /export const GOOD_FOR[\s\S]*?\];/.exec(src)![0];
    expect(list(read(pkg, "src/v2/goodFor.tsx"))).toBe(list(read(native, "src/v2/goodFor.tsx")));
    const ids = (src: string) => [...src.matchAll(/s\("(\w+)", (?:"([\w-]+)"|st\.id)/g)].map((m) => `${m[1]}-${m[2] ?? "*"}`);
    expect(ids(read(pkg, "src/v2/goodForBuzzStories.tsx"))).toEqual(ids(read(native, "src/v2/goodForBuzzStories.tsx")));
  });
});

describe("kit tokens only", () => {
  it("no hex colour, raw palette token, px font size or px radius in the part files or the new style block", () => {
    for (const file of ["goodFor.tsx", "buzz.tsx"]) expect(read(pkg, "src/v2", file)).not.toMatch(NOT_TOKENS);
    expect(block).not.toMatch(NOT_TOKENS);
  });

  it("the new styles are one block of v2.css, and every class in it starts .gf- or .bz-", () => {
    expect(block.length).toBeGreaterThan(0);
    expect(blockRules.length).toBeGreaterThan(20);
    const classes = new Set(blockRules.flatMap((r) => r.selectors).flatMap((s) => s.match(/\.[a-z][\w-]*/g) ?? []));
    // ".on" is only ever the chosen chip (.gf-chip.on).
    expect([...classes].filter((cls) => !/^\.(gf|bz)-/.test(cls))).toEqual([".on"]);
    expect(blockRules.flatMap((r) => r.selectors).filter((s) => s.includes(".on")).every((s) => s.startsWith(".gf-chip.on"))).toBe(true);
    // Outside the block, nothing is styled with these prefixes.
    expect(cssWithoutBlock).not.toMatch(/\.(gf|bz)-/);
  });
});
