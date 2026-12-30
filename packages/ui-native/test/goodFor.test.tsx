import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { useState } from "react";
import * as v2 from "../src/v2";
import { GOOD_FOR, GoodForChips, ThemeProvider, goodForBuzzStories, type GoodForChipsProps, type GoodForId } from "../src/v2";
import { StoryFrame, type Story } from "../src/v2/stories";
import { contrast } from "../src/a11y/contrast";
import { NOT_TOKENS, THEMES, colors, newExports, pkg, propNames, px, read, sameColour, web } from "./pui04Helpers";

// The stories have the same type as the kit's other stories (checked by the compiler).
const typed: Story[] = goodForBuzzStories;
const chipStories = typed.filter((s) => s.component === "GoodFor");

const chips = () => screen.getAllByTestId(/^good-for-/);
const chip = (name: string) => screen.getByRole("button", { name });
const dialog = () => screen.queryByRole("dialog", { name: "How many of you?" });
const count = () => screen.getByLabelText(/^\d+ people$/).textContent;
const pillOf = (c: HTMLElement) => c.firstElementChild as HTMLElement;
const textOf = (c: HTMLElement) => pillOf(c).lastElementChild as HTMLElement;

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
        expect(chips()).toHaveLength(8);
        expect(container.innerHTML).toMatchSnapshot();
      });
    }
  }

  it("the stories show what their names say", () => {
    const show = (id: string) => render(<StoryFrame story={chipStories.find((s) => s.id === id)!} theme="light" />);
    const on = () => chips().filter((c) => c.getAttribute("aria-selected") === "true").map((c) => c.textContent);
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
    render(<GoodForChips value={[]} onChange={() => undefined} />);
    const group = screen.getByRole("group", { name: "Good for" });
    expect(within(group).getByText("Good for")).toBeTruthy();
    expect(chips().map((c) => c.textContent)).toEqual(GOOD_FOR.map((o) => o.label));
    expect(chips().map((c) => c.getAttribute("data-testid"))).toEqual(GOOD_FOR.map((o) => `good-for-${o.id}`));
    expect(chips().map((c) => c.getAttribute("aria-label"))).toEqual(GOOD_FOR.map((o) => o.label));
    // One row: every chip has the same parent (the content of the one sideways scroller).
    expect(new Set(chips().map((c) => c.parentElement)).size).toBe(1);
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
    expect(chips().filter((c) => c.getAttribute("aria-selected") === "true")).toHaveLength(3);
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
      const c = colors[theme];
      render(<ThemeProvider theme={theme}><GoodForChips value={["dates", "groups", "budget"]} groupSize={6} onChange={() => undefined} /></ThemeProvider>);
      const on = chips().filter((x) => /-(dates|groups|budget)$/.test(x.getAttribute("data-testid")!));
      const off = chips().filter((x) => !on.includes(x));
      expect(on).toHaveLength(3);
      expect(off).toHaveLength(5);
      for (const x of on) {
        // KIT.md "Selected": ink fill with light text, plus a tick.
        expect(sameColour(pillOf(x).style.backgroundColor, c.text)).toBe(true);
        expect(sameColour(textOf(x).style.color, c.bg)).toBe(true);
        expect(textOf(x).style.fontWeight).toBe("600");
        expect(x.querySelectorAll("svg")).toHaveLength(1);
        expect(x.getAttribute("aria-selected")).toBe("true");
      }
      expect(new Set(on.map((x) => pillOf(x).getAttribute("style"))).size).toBe(1);
      expect(new Set(on.map((x) => textOf(x).getAttribute("style"))).size).toBe(1);
      for (const x of off) {
        expect(sameColour(pillOf(x).style.backgroundColor, c.fill)).toBe(true);
        expect(sameColour(textOf(x).style.color, c.text)).toBe(true);
        expect(textOf(x).style.fontWeight).toBe("400");
        expect(x.querySelector("svg")).toBeNull();
        expect(x.getAttribute("aria-selected")).toBe("false");
      }
      expect(new Set(off.map((x) => pillOf(x).getAttribute("style"))).size).toBe(1);
    });
  }
});

describe("groups stepper", () => {
  it("a tap on Groups opens the sheet and does not call onChange yet", () => {
    const onChange = vi.fn(), onGroupSize = vi.fn();
    render(<Host onChange={onChange} onGroupSize={onGroupSize} inline />);
    expect(dialog()).toBeNull();
    fireEvent.click(chip("Groups"));
    expect(dialog()).toBeTruthy();
    expect(count()).toBe("4");
    expect(onChange).not.toHaveBeenCalled();
    expect(onGroupSize).not.toHaveBeenCalled();
    expect(chip("Groups").getAttribute("aria-selected")).toBe("false");
  });

  it("plus and minus change the number and stop at 2 and 20", () => {
    render(<Host inline />);
    fireEvent.click(chip("Groups"));
    fireEvent.click(chip("One more"));
    expect(count()).toBe("5");
    for (let i = 0; i < 6; i++) fireEvent.click(chip("One fewer"));
    expect(count()).toBe("2");
    expect(chip("One fewer").getAttribute("aria-disabled")).toBe("true");
    expect(chip("One more").getAttribute("aria-disabled")).not.toBe("true");
    for (let i = 0; i < 30; i++) fireEvent.click(chip("One more"));
    expect(count()).toBe("20");
    expect(chip("One more").getAttribute("aria-disabled")).toBe("true");
    expect(chip("One fewer").getAttribute("aria-disabled")).not.toBe("true");
  });

  it("Done calls onGroupSize(n) and onChange with groups added, and closes", () => {
    const onChange = vi.fn(), onGroupSize = vi.fn();
    render(<Host start={["dates"]} onChange={onChange} onGroupSize={onGroupSize} inline />);
    fireEvent.click(chip("Groups"));
    fireEvent.click(chip("One more"));
    fireEvent.click(chip("One more"));
    fireEvent.click(chip("Done"));
    expect(onGroupSize).toHaveBeenCalledTimes(1);
    expect(onGroupSize).toHaveBeenCalledWith(6);
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange).toHaveBeenCalledWith(["dates", "groups"]);
    expect(dialog()).toBeNull();
    expect(chip("Groups of 6").getAttribute("aria-selected")).toBe("true");
  });

  it("closing without Done calls neither, by the close button or the dimmed area", () => {
    const onChange = vi.fn(), onGroupSize = vi.fn();
    render(<Host onChange={onChange} onGroupSize={onGroupSize} inline />);
    for (const which of [0, 1]) {
      fireEvent.click(chip("Groups"));
      fireEvent.click(chip("One more"));
      // The dimmed area over the sheet and the sheet's own button are both named Close.
      const closers = screen.getAllByRole("button", { name: "Close" });
      expect(closers).toHaveLength(2);
      fireEvent.click(closers[which]!);
      expect(dialog()).toBeNull();
    }
    expect(onChange).not.toHaveBeenCalled();
    expect(onGroupSize).not.toHaveBeenCalled();
    expect(chip("Groups").getAttribute("aria-selected")).toBe("false");
    // The number that was left behind is forgotten: the sheet starts again at 4.
    fireEvent.click(chip("Groups"));
    expect(count()).toBe("4");
  });

  it("starts at groupSize, and with groupSize 6 the chosen chip reads Groups of 6", () => {
    const { unmount } = render(<GoodForChips value={[]} groupSize={9} onChange={() => undefined} inline />);
    expect(chip("Groups")).toBeTruthy();
    fireEvent.click(chip("Groups"));
    expect(count()).toBe("9");
    unmount();
    render(<GoodForChips value={["groups"]} groupSize={6} onChange={() => undefined} />);
    expect(chip("Groups of 6").getAttribute("aria-selected")).toBe("true");
    expect(chip("Groups of 6").textContent).toBe("Groups of 6");
  });

  it("a size that is not a whole number from 2 to 20 is not shown: the chip reads Groups and the sheet starts at 4", () => {
    for (const bad of [50, 21, 1, 0, -3, 6.5, Number.NaN, Number.POSITIVE_INFINITY, "6" as unknown as number, null, undefined]) {
      const on = render(<GoodForChips value={["groups"]} groupSize={bad} onChange={() => undefined} />);
      expect(chip("Groups").getAttribute("aria-selected"), String(bad)).toBe("true");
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
    render(<Host start={["groups", "kids"]} size={6} onChange={onChange} onGroupSize={onGroupSize} inline />);
    fireEvent.click(chip("Groups of 6"));
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange).toHaveBeenCalledWith(["kids"]);
    expect(onGroupSize).not.toHaveBeenCalled();
    expect(dialog()).toBeNull();
    expect(chip("Groups").getAttribute("aria-selected")).toBe("false");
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

  it("the stepper is a named group and says its number to screen readers", () => {
    render(<GoodForChips value={[]} onChange={() => undefined} initialSheetOpen inline />);
    expect(screen.getByRole("group", { name: "Group size" })).toBeTruthy();
    expect(screen.getByLabelText("4 people").getAttribute("aria-live")).toBe("polite");
  });
});

describe("tap size", () => {
  it("every chip and both stepper buttons are at least 44 by 44", () => {
    render(<GoodForChips value={["dates"]} onChange={() => undefined} initialSheetOpen inline />);
    for (const c of chips()) {
      expect(px(c.style.minHeight)).toBeGreaterThanOrEqual(44);
      expect(px(c.style.minWidth)).toBeGreaterThanOrEqual(44);
      // The pill is the kit's 34 chip, inside the tap area.
      expect(px(pillOf(c).style.height)).toBe(34);
    }
    for (const name of ["One fewer", "One more"]) {
      expect(px(chip(name).style.width)).toBeGreaterThanOrEqual(44);
      expect(px(chip(name).style.height)).toBeGreaterThanOrEqual(44);
    }
    // Done is the kit's button, never under 44 high.
    expect(px(chip("Done").style.minHeight)).toBeGreaterThanOrEqual(44);
  });

  it("no part of a stepper button's 44 by 44 hangs outside the row that holds it (a phone may not take a tap there)", () => {
    render(<GoodForChips value={[]} onChange={() => undefined} initialSheetOpen inline />);
    const stepper = screen.getByRole("group", { name: "Group size" });
    expect(px(stepper.style.height)).toBeGreaterThanOrEqual(44);
    for (const name of ["One fewer", "One more"]) {
      const button = chip(name);
      expect(button.parentElement).toBe(stepper);
      for (const side of [button.style.marginTop, button.style.marginBottom, button.style.marginLeft, button.style.marginRight]) expect(side).not.toMatch(/^-/);
    }
  });
});

describe("contrast", () => {
  for (const theme of THEMES) {
    it(`text is at least 4.5:1 and control edges at least 3:1 (${theme})`, () => {
      const c = colors[theme];
      for (const page of [c.bg, c.surface]) {
        // A chip: its text on its fill, on the page.
        expect(contrast(c.text, c.fill, page)).toBeGreaterThanOrEqual(4.5);
        // The label over the row.
        expect(contrast(c["text-muted"], page)).toBeGreaterThanOrEqual(4.5);
        // The chosen chip's edge: its ink fill against the page.
        expect(contrast(c.text, page)).toBeGreaterThanOrEqual(3);
      }
      // A chosen chip: light text and tick on the ink fill.
      expect(contrast(c.bg, c.text)).toBeGreaterThanOrEqual(4.5);
      // The stepper sits in a sheet: the number, and the minus and plus glyphs (also when off at a limit).
      expect(contrast(c.text, c.fill, c.sheet)).toBeGreaterThanOrEqual(4.5);
      expect(contrast(c.text, c.fill, c.sheet)).toBeGreaterThanOrEqual(3);
      expect(contrast(c["text-muted"], c.fill, c.sheet)).toBeGreaterThanOrEqual(3);
      // Done is the kit's filled button.
      expect(contrast(c["on-primary"], c.primary)).toBeGreaterThanOrEqual(4.5);
    });

    it(`the stepper draws with those colours (${theme})`, () => {
      const c = colors[theme];
      render(<ThemeProvider theme={theme}><GoodForChips value={[]} groupSize={2} onChange={() => undefined} initialSheetOpen inline /></ThemeProvider>);
      const stepper = screen.getByRole("group", { name: "Group size" });
      // The 36 pill is drawn behind the buttons.
      const pill = stepper.firstElementChild as HTMLElement;
      expect(sameColour(pill.style.backgroundColor, c.fill)).toBe(true);
      expect(px(pill.style.height)).toBe(36);
      expect(sameColour(within(screen.getByLabelText("2 people")).getByText("2").style.color, c.text)).toBe(true);
      const html = stepper.innerHTML.toLowerCase();
      // Minus is off at 2 (muted), plus is on (ink).
      expect(html).toContain(c["text-muted"].toLowerCase());
      expect(html).toContain(c.text.toLowerCase());
    });

    it(`the stepper pill has a ring of at least 3:1 against the sheet (${theme})`, () => {
      const c = colors[theme];
      render(<ThemeProvider theme={theme}><GoodForChips value={[]} onChange={() => undefined} initialSheetOpen inline /></ThemeProvider>);
      const pill = screen.getByRole("group", { name: "Group size" }).firstElementChild as HTMLElement;
      expect(px(pill.style.borderTopWidth || pill.style.borderWidth)).toBe(1);
      expect(sameColour(pill.style.borderTopColor || pill.style.borderColor, c["control-edge"])).toBe(true);
      expect(contrast(c["control-edge"], c.sheet)).toBeGreaterThanOrEqual(3);
    });
  }
});

describe("parity", () => {
  const phone = read(pkg, "src/v2/index.ts");
  const webIndex = read(web, "src/v2/index.ts");

  it("both kits export the same new names", () => {
    expect(newExports(phone)).toEqual(newExports(webIndex));
    for (const name of ["GoodForChips", "GOOD_FOR", "BuzzPill", "BuzzLine", "BuzzSheet", "goodForBuzzStories"]) {
      expect(newExports(phone).join("\n")).toContain(name);
      expect(name in v2).toBe(true);
    }
    for (const type of ["GoodForChipsProps", "BuzzPillProps", "BuzzLineProps", "BuzzSheetProps", "BuzzTextLike", "BuzzSheetLike", "BuzzIconKind"]) {
      expect(newExports(phone).join("\n")).toContain(`type ${type}`);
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
      const here = propNames(read(pkg, "src/v2", file), type).map(same).sort();
      const there = propNames(read(web, "src/v2", file), type);
      expect(here).toEqual([...names]);
      expect(there).toEqual(here);
    }
  });

  it("the occasions and the stories are the same in both kits", () => {
    const list = (src: string) => /export const GOOD_FOR[\s\S]*?\];/.exec(src)![0];
    expect(list(read(pkg, "src/v2/goodFor.tsx"))).toBe(list(read(web, "src/v2/goodFor.tsx")));
    const ids = (src: string) => [...src.matchAll(/s\("(\w+)", (?:"([\w-]+)"|st\.id)/g)].map((m) => `${m[1]}-${m[2] ?? "*"}`);
    expect(ids(read(pkg, "src/v2/goodForBuzzStories.tsx"))).toEqual(ids(read(web, "src/v2/goodForBuzzStories.tsx")));
  });
});

describe("kit tokens only", () => {
  it("no hex colour, raw palette token, px font size or px radius in the part files", () => {
    for (const file of ["goodFor.tsx", "buzz.tsx"]) expect(read(pkg, "src/v2", file)).not.toMatch(NOT_TOKENS);
  });

  it("the parts use only what a phone supports: no aria-pressed, no web-only props", () => {
    for (const file of ["goodFor.tsx", "buzz.tsx"]) {
      const src = read(pkg, "src/v2", file);
      expect(src).not.toMatch(/aria-pressed|aria-haspopup|aria-invalid|className=|onClick=/);
    }
  });
});
