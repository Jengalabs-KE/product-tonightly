import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { useState } from "react";
import * as v2 from "../src/v2";
import {
  AREA_SEARCH_AFTER, AreaPickerSheet, DayPickerSheet, PICKER_COPY,
  type AreaChoice, type AreaPickerSheetProps, type DayPickerSheetProps, type LocationPermission, type PickerDay,
} from "../src/v2";
import { PICKER_AREAS, PICKER_DAYS, StoryFrame, pickerStories } from "../src/v2/stories";
import { contrast } from "../src/a11y/contrast";
import { NOT_TOKENS, THEMES, css, native, pkg, propNames, px, read, role } from "./pui04Helpers";

const radios = () => screen.queryAllByRole("radio");
const radio = (name: string | RegExp) => screen.getByRole("radio", { name });
const labels = () => radios().map((r) => r.getAttribute("aria-label")!.split(",")[0]);
const checked = () => radios().filter((r) => r.getAttribute("aria-checked") === "true").map((r) => r.getAttribute("aria-label"));
const dialog = (name: string) => screen.queryByRole("dialog", { name });
const alerts = () => screen.queryAllByRole("alert");
const stops = (group: HTMLElement) => within(group).getAllByRole("radio").filter((r) => r.tabIndex === 0).map((r) => r.getAttribute("aria-label"));
const key = (el: Element | Document, k: string) => fireEvent.keyDown(el, { key: k });

/** A day picker that keeps its own choice, as a screen would, and reports every call. */
function DayHost({ start = null, onPick, ...rest }: { start?: string | null; onPick?: (d: string) => void } & Partial<DayPickerSheetProps>) {
  const [day, setDay] = useState<string | null>(start);
  return <DayPickerSheet inline open onClose={() => undefined} days={PICKER_DAYS} {...rest} value={day} onPick={(d) => { onPick?.(d); setDay(d); }} />;
}

function AreaHost({ start = null, location = "on", onPick, ...rest }: { start?: AreaChoice | null; location?: LocationPermission; onPick?: (c: AreaChoice) => void } & Partial<AreaPickerSheetProps>) {
  const [choice, setChoice] = useState<AreaChoice | null>(start);
  return <AreaPickerSheet inline open onClose={() => undefined} areas={PICKER_AREAS} city="Nairobi" {...rest} location={location} value={choice} onPick={(c) => { onPick?.(c); setChoice(c); }} />;
}

describe("stories", () => {
  it("there is a story for every state the plan names", () => {
    expect(pickerStories.map((s) => s.id)).toEqual([
      "DayPicker-today", "DayPicker-picked", "DayPicker-past-refused", "DayPicker-empty",
      "AreaPicker-near-me", "AreaPicker-area", "AreaPicker-all-of-the-city", "AreaPicker-location-off", "AreaPicker-location-ask", "AreaPicker-search", "AreaPicker-few-areas",
    ]);
  });

  const rows: Record<string, number> = {
    "DayPicker-today": 12, "DayPicker-picked": 12, "DayPicker-past-refused": 12, "DayPicker-empty": 0,
    "AreaPicker-near-me": 12, "AreaPicker-area": 12, "AreaPicker-all-of-the-city": 12, "AreaPicker-location-off": 12, "AreaPicker-location-ask": 12, "AreaPicker-search": 6, "AreaPicker-few-areas": 6,
  };
  for (const story of pickerStories) {
    for (const theme of THEMES) {
      it(`${story.id} draws its sheet and its rows (${theme})`, () => {
        render(<StoryFrame story={story} theme={theme} />);
        expect(dialog(story.component === "DayPicker" ? "Pick a day" : "Pick an area")).toBeTruthy();
        expect(radios()).toHaveLength(rows[story.id]!);
      });
    }
  }

  it("the stories show what their names say", () => {
    const show = (id: string) => render(<StoryFrame story={pickerStories.find((s) => s.id === id)!} theme="light" />);
    let r = show("DayPicker-today");
    expect(checked()).toEqual(["Fri 4 Dec, Today"]);
    r.unmount();
    r = show("DayPicker-picked");
    expect(checked()).toEqual(["Sat 12 Dec"]);
    r.unmount();
    r = show("DayPicker-past-refused");
    expect(checked()).toEqual([]);
    expect(alerts()[0]!.textContent).toContain("Thu 3 Dec is over");
    r.unmount();
    r = show("DayPicker-empty");
    expect(screen.getByText("No days to pick yet.")).toBeTruthy();
    r.unmount();
    r = show("AreaPicker-near-me");
    expect(checked()).toEqual(["Near me, Closest to where you are"]);
    r.unmount();
    r = show("AreaPicker-area");
    expect(checked()).toEqual(["Westlands, 14 things on tonight"]);
    r.unmount();
    r = show("AreaPicker-all-of-the-city");
    expect(checked()).toEqual(["All of Nairobi, Everything, wherever it is"]);
    r.unmount();
    r = show("AreaPicker-location-off");
    expect(radio("Near me, Location is off").getAttribute("aria-disabled")).toBe("true");
    expect(screen.getByText(PICKER_COPY.offTitle)).toBeTruthy();
    r.unmount();
    r = show("AreaPicker-location-ask");
    expect(radio("Near me, Plansy asks you first")).toBeTruthy();
    r.unmount();
    r = show("AreaPicker-search");
    expect((screen.getByRole("searchbox", { name: "Search areas" }) as HTMLInputElement).value).toBe("la");
  });
});

describe("day picker", () => {
  it("lists every day it is given, in order, past days included", () => {
    render(<DayHost />);
    expect(labels()).toEqual(PICKER_DAYS.map((d) => d.label));
    expect(radio("Wed 2 Dec, Already passed").getAttribute("aria-disabled")).toBe("true");
    expect(radio("Thu 3 Dec, Already passed").getAttribute("aria-disabled")).toBe("true");
    expect(radio("Fri 4 Dec, Today").getAttribute("aria-disabled")).toBeNull();
  });

  it("the row group is named, and each row says its hint (Today, Tomorrow)", () => {
    render(<DayHost />);
    expect(screen.getByRole("radiogroup", { name: "Pick a day" })).toBeTruthy();
    expect(radio("Fri 4 Dec, Today")).toBeTruthy();
    expect(radio("Sat 5 Dec, Tomorrow")).toBeTruthy();
  });

  it("a click on a day that has not passed calls onPick with its date, once, and it shows the tick", () => {
    const onPick = vi.fn();
    render(<DayHost onPick={onPick} />);
    expect(checked()).toEqual([]);
    fireEvent.click(radio(/^Sun 6 Dec/));
    expect(onPick).toHaveBeenCalledTimes(1);
    expect(onPick).toHaveBeenCalledWith("2026-12-06");
    expect(checked()).toEqual(["Sun 6 Dec"]);
    expect(radio(/^Sun 6 Dec/).querySelectorAll("svg")).toHaveLength(1);
    expect(alerts()).toHaveLength(0);
  });

  it("a past day is refused with a reason: no call, no tick, the reason is spoken, and the day stays in the list", () => {
    const onPick = vi.fn();
    render(<DayHost start="2026-12-04" onPick={onPick} />);
    fireEvent.click(radio(/^Thu 3 Dec/));
    expect(onPick).not.toHaveBeenCalled();
    expect(checked()).toEqual(["Fri 4 Dec, Today"]);
    const alert = alerts()[0]!;
    expect(alert.textContent).toContain("Thu 3 Dec is over");
    expect(alert.textContent).toContain(PICKER_COPY.pastReason);
    expect(radios()).toHaveLength(12);
    fireEvent.click(radio(/^Sat 5 Dec/));
    expect(onPick).toHaveBeenCalledWith("2026-12-05");
    expect(alerts()).toHaveLength(0);
  });

  it("a past day that is also the given value is not shown as chosen", () => {
    render(<DayHost start="2026-12-03" />);
    expect(checked()).toEqual([]);
  });

  it("the reason can be changed by the screen", () => {
    render(<DayHost pastReason="Pick a day from today on." />);
    fireEvent.click(radio(/^Wed 2 Dec/));
    expect(alerts()[0]!.textContent).toContain("Pick a day from today on.");
  });

  it("with no days it says so, and the title can be changed", () => {
    const { unmount } = render(<DayPickerSheet inline open onClose={() => undefined} days={[]} onPick={() => undefined} />);
    expect(screen.getByText("No days to pick yet.")).toBeTruthy();
    expect(radios()).toHaveLength(0);
    unmount();
    render(<DayPickerSheet inline open onClose={() => undefined} days={PICKER_DAYS} onPick={() => undefined} title="Which day?" />);
    expect(dialog("Which day?")).toBeTruthy();
  });

  it("closed, it draws nothing; the close button calls onClose", () => {
    const onClose = vi.fn();
    const { unmount } = render(<DayPickerSheet inline open={false} onClose={onClose} days={PICKER_DAYS} onPick={() => undefined} />);
    expect(dialog("Pick a day")).toBeNull();
    unmount();
    render(<DayPickerSheet inline open onClose={onClose} days={PICKER_DAYS} onPick={() => undefined} />);
    fireEvent.click(within(dialog("Pick a day")!).getByRole("button", { name: "Close" }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("a refusal is forgotten when the sheet closes and opens again", () => {
    const days: PickerDay[] = [...PICKER_DAYS];
    const { rerender } = render(<DayPickerSheet inline open onClose={() => undefined} days={days} onPick={() => undefined} />);
    fireEvent.click(radio(/^Thu 3 Dec/));
    expect(alerts()).toHaveLength(1);
    rerender(<DayPickerSheet inline open={false} onClose={() => undefined} days={days} onPick={() => undefined} />);
    rerender(<DayPickerSheet inline open onClose={() => undefined} days={days} onPick={() => undefined} />);
    expect(alerts()).toHaveLength(0);
  });
});

describe("area picker", () => {
  it("offers Near me, then All of the city, then the areas in the order given", () => {
    render(<AreaHost />);
    expect(labels()).toEqual(["Near me", "All of Nairobi", ...PICKER_AREAS.map((a) => a.name)]);
    expect(screen.getByRole("radiogroup", { name: "Where" })).toBeTruthy();
    expect(screen.getByRole("radiogroup", { name: "Areas" })).toBeTruthy();
  });

  it("each choice calls onPick with what was chosen, and the tick follows", () => {
    const onPick = vi.fn();
    render(<AreaHost onPick={onPick} />);
    fireEvent.click(radio(/^Kilimani/));
    expect(onPick).toHaveBeenLastCalledWith({ kind: "area", id: "kilimani" });
    expect(checked()).toEqual(["Kilimani, 11 things on tonight"]);
    fireEvent.click(radio(/^Near me/));
    expect(onPick).toHaveBeenLastCalledWith({ kind: "near" });
    expect(checked()).toEqual(["Near me, Closest to where you are"]);
    fireEvent.click(radio(/^All of Nairobi/));
    expect(onPick).toHaveBeenLastCalledWith({ kind: "city" });
    expect(checked()).toEqual(["All of Nairobi, Everything, wherever it is"]);
    expect(onPick).toHaveBeenCalledTimes(3);
  });

  it("All of the city is always offered: with no areas, with location off, and with no city name", () => {
    const { unmount } = render(<AreaPickerSheet inline open onClose={() => undefined} areas={[]} location="off" onPick={() => undefined} />);
    expect(radio(/^All of the city/)).toBeTruthy();
    expect(screen.getByText(PICKER_COPY.noAreas)).toBeTruthy();
    unmount();
    const onPick = vi.fn();
    render(<AreaHost location="off" areas={[]} city="Nairobi" onPick={onPick} />);
    fireEvent.click(radio(/^All of Nairobi/));
    expect(onPick).toHaveBeenCalledWith({ kind: "city" });
  });

  it("All of the city stays offered while a search finds nothing", () => {
    render(<AreaHost />);
    fireEvent.change(screen.getByRole("searchbox", { name: "Search areas" }), { target: { value: "zzz" } });
    expect(radio(/^All of Nairobi/)).toBeTruthy();
    expect(screen.getByText("No area called “zzz”.")).toBeTruthy();
    expect(radios()).toHaveLength(2);
  });

  describe("location off", () => {
    it("Near me says why and how to turn location on, and is refused", () => {
      const onPick = vi.fn(), onTurnOn = vi.fn();
      render(<AreaHost location="off" start={{ kind: "near" }} onPick={onPick} onTurnOn={onTurnOn} />);
      const near = radio(/^Near me/);
      expect(near.getAttribute("aria-label")).toBe("Near me, Location is off");
      expect(near.getAttribute("aria-disabled")).toBe("true");
      // It is never shown as chosen while location is off.
      expect(checked()).toEqual([]);
      const note = screen.getByText(PICKER_COPY.offTitle).parentElement!;
      expect(note.textContent).toContain(PICKER_COPY.offHow);
      expect(note.closest("[role=alert],.callout")).toBeTruthy();
      fireEvent.click(near);
      expect(onPick).not.toHaveBeenCalled();
      fireEvent.click(screen.getByRole("button", { name: "Turn on" }));
      expect(onTurnOn).toHaveBeenCalledTimes(1);
    });

    it("the screen can word how to turn it on (a phone, a browser)", () => {
      render(<AreaHost location="off" howToTurnOn="Click the lock by the address bar and allow location." />);
      expect(screen.getByText("Click the lock by the address bar and allow location.")).toBeTruthy();
    });

    it("without onTurnOn there is no button, only the words", () => {
      render(<AreaHost location="off" />);
      expect(screen.queryByRole("button", { name: "Turn on" })).toBeNull();
      expect(screen.getByText(PICKER_COPY.offHow)).toBeTruthy();
    });

    it("areas and All of the city still work", () => {
      const onPick = vi.fn();
      render(<AreaHost location="off" onPick={onPick} />);
      fireEvent.click(radio(/^Karen/));
      expect(onPick).toHaveBeenCalledWith({ kind: "area", id: "karen" });
    });
  });

  describe("location on or not asked yet", () => {
    it("on: no notice, Near me works", () => {
      render(<AreaHost location="on" />);
      expect(screen.queryByText(PICKER_COPY.offTitle)).toBeNull();
      expect(screen.queryByRole("button", { name: "Turn on" })).toBeNull();
      expect(radio(/^Near me/).getAttribute("aria-disabled")).toBeNull();
    });

    it("not asked: Near me says Plansy asks first, and a click goes to the screen (it shows the consent card)", () => {
      const onPick = vi.fn();
      render(<AreaHost location="ask" onPick={onPick} />);
      expect(radio("Near me, Plansy asks you first")).toBeTruthy();
      expect(screen.queryByText(PICKER_COPY.offTitle)).toBeNull();
      fireEvent.click(radio(/^Near me/));
      expect(onPick).toHaveBeenCalledWith({ kind: "near" });
    });
  });

  describe("search", () => {
    it(`shows only with more than ${AREA_SEARCH_AFTER} areas`, () => {
      const { unmount } = render(<AreaHost areas={PICKER_AREAS.slice(0, AREA_SEARCH_AFTER)} />);
      expect(screen.queryByRole("searchbox")).toBeNull();
      unmount();
      render(<AreaHost areas={PICKER_AREAS.slice(0, AREA_SEARCH_AFTER + 1)} />);
      expect(screen.getByRole("searchbox", { name: "Search areas" })).toBeTruthy();
    });

    it("keeps the areas whose name has what was typed, in any case, and lists all again when it is cleared", () => {
      render(<AreaHost />);
      const box = screen.getByRole("searchbox", { name: "Search areas" });
      fireEvent.change(box, { target: { value: "  LA " } });
      expect(labels()).toEqual(["Near me", "All of Nairobi", "Westlands", "Lavington", "Parklands", "Lang'ata"]);
      fireEvent.change(box, { target: { value: "" } });
      expect(radios()).toHaveLength(12);
    });

    it("a search is forgotten when the sheet closes", () => {
      const props = { onClose: () => undefined, areas: PICKER_AREAS, location: "on" as const, onPick: () => undefined };
      const { rerender } = render(<AreaPickerSheet inline open {...props} />);
      fireEvent.change(screen.getByRole("searchbox", { name: "Search areas" }), { target: { value: "la" } });
      expect(radios()).toHaveLength(6);
      rerender(<AreaPickerSheet inline open={false} {...props} />);
      rerender(<AreaPickerSheet inline open {...props} />);
      expect(radios()).toHaveLength(12);
    });
  });
});

describe("keyboard", () => {
  it("every row is a real button, so Enter and Space choose it", () => {
    render(<DayHost />);
    for (const r of radios()) {
      expect(r.tagName).toBe("BUTTON");
      expect(r.getAttribute("type")).toBe("button");
    }
    const enter = new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true });
    radio(/^Sat 5 Dec/).dispatchEvent(enter);
    // The list does not swallow Enter or Space (the browser turns them into a click on a button).
    expect(enter.defaultPrevented).toBe(false);
    const space = new KeyboardEvent("keydown", { key: " ", bubbles: true, cancelable: true });
    radio(/^Sat 5 Dec/).dispatchEvent(space);
    expect(space.defaultPrevented).toBe(false);
  });

  it("Tab enters a list once: one stop, on the chosen day, or on the first day that can be chosen", () => {
    const { unmount } = render(<DayHost start="2026-12-12" />);
    expect(stops(screen.getByRole("radiogroup"))).toEqual(["Sat 12 Dec"]);
    unmount();
    render(<DayHost />);
    // Past days come first in the list, but the stop is on the first that can be chosen.
    expect(stops(screen.getByRole("radiogroup"))).toEqual(["Fri 4 Dec, Today"]);
  });

  it("the arrow keys, Home and End move the focus, wrap round, and the stop follows the focus", () => {
    render(<DayHost start="2026-12-04" />);
    const group = screen.getByRole("radiogroup");
    radio(/^Fri 4 Dec/).focus();
    key(radio(/^Fri 4 Dec/), "ArrowDown");
    expect(document.activeElement).toBe(radio(/^Sat 5 Dec/));
    expect(stops(group)).toEqual(["Sat 5 Dec, Tomorrow"]);
    key(document.activeElement!, "ArrowUp");
    key(document.activeElement!, "ArrowUp");
    // Past days can be reached by keyboard too, so their reason can be heard.
    expect(document.activeElement).toBe(radio(/^Thu 3 Dec/));
    key(document.activeElement!, "End");
    expect(document.activeElement).toBe(radio(/^Sun 13 Dec/));
    key(document.activeElement!, "ArrowDown");
    expect(document.activeElement).toBe(radio(/^Wed 2 Dec/));
    key(document.activeElement!, "ArrowUp");
    expect(document.activeElement).toBe(radio(/^Sun 13 Dec/));
    key(document.activeElement!, "Home");
    expect(document.activeElement).toBe(radio(/^Wed 2 Dec/));
    expect(stops(group)).toEqual(["Wed 2 Dec, Already passed"]);
  });

  it("moving the focus does not choose anything, and a click on the focused past day gives the reason", () => {
    const onPick = vi.fn();
    render(<DayHost onPick={onPick} />);
    radio(/^Fri 4 Dec/).focus();
    key(document.activeElement!, "ArrowUp");
    expect(onPick).not.toHaveBeenCalled();
    expect(checked()).toEqual([]);
    fireEvent.click(document.activeElement!);
    expect(alerts()[0]!.textContent).toContain("Thu 3 Dec is over");
    expect(onPick).not.toHaveBeenCalled();
  });

  it("other keys are left alone", () => {
    render(<DayHost />);
    radio(/^Fri 4 Dec/).focus();
    const ev = new KeyboardEvent("keydown", { key: "a", bubbles: true, cancelable: true });
    document.activeElement!.dispatchEvent(ev);
    expect(ev.defaultPrevented).toBe(false);
    expect(document.activeElement).toBe(radio(/^Fri 4 Dec/));
  });

  it("the area picker has a stop in each list, and the arrow keys stay inside their own list", () => {
    render(<AreaHost start={{ kind: "area", id: "karen" }} />);
    const [where, areas] = screen.getAllByRole("radiogroup");
    expect(stops(where!)).toEqual(["Near me, Closest to where you are"]);
    expect(stops(areas!)).toEqual(["Karen, 9 things on tonight"]);
    radio(/^All of Nairobi/).focus();
    key(document.activeElement!, "ArrowDown");
    // The last of the first list wraps to its first row; it does not leave for the areas.
    expect(document.activeElement).toBe(radio(/^Near me/));
    key(document.activeElement!, "End");
    expect(document.activeElement).toBe(radio(/^All of Nairobi/));
    expect(stops(where!)).toEqual(["All of Nairobi, Everything, wherever it is"]);
    radio(/^Westlands/).focus();
    key(document.activeElement!, "ArrowUp");
    expect(document.activeElement).toBe(radio(/^Nairobi CBD/));
  });

  it("with location off the stop starts on All of the city, so Tab does not open on a refused row", () => {
    render(<AreaHost location="off" />);
    expect(stops(screen.getAllByRole("radiogroup")[0]!)).toEqual(["All of Nairobi, Everything, wherever it is"]);
  });

  it("Esc closes the sheet, and focus goes into it when it opens and back to where it was when it closes", () => {
    const onClose = vi.fn();
    function Host() {
      const [open, setOpen] = useState(false);
      return (
        <div>
          <button type="button" onClick={() => setOpen(true)}>Pick a day</button>
          <DayPickerSheet open={open} inline onClose={() => { onClose(); setOpen(false); }} days={PICKER_DAYS} onPick={() => undefined} />
        </div>
      );
    }
    render(<Host />);
    const opener = screen.getByRole("button", { name: "Pick a day" });
    opener.focus();
    fireEvent.click(opener);
    expect(document.activeElement).toBe(dialog("Pick a day"));
    key(document, "Escape");
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(dialog("Pick a day")).toBeNull();
    expect(document.activeElement).toBe(opener);
  });

  it("typing in the search field does not move the focus away or choose an area", () => {
    const onPick = vi.fn();
    render(<AreaHost onPick={onPick} />);
    const box = screen.getByRole("searchbox", { name: "Search areas" });
    box.focus();
    key(box, "ArrowDown");
    key(box, "a");
    expect(document.activeElement).toBe(box);
    expect(onPick).not.toHaveBeenCalled();
  });
});

describe("tap size and colour", () => {
  it("every row is at least 44 high, from the kit's token", () => {
    render(<AreaHost location="off" />);
    for (const r of radios()) expect(r.style.minHeight).toBe("calc(var(--space-cell-min) + 8px)");
    expect(px("var(--space-cell-min)")).toBe(44);
    const plus = 8;
    expect(px("var(--space-cell-min)") + plus).toBeGreaterThanOrEqual(44);
  });

  for (const theme of THEMES) {
    it(`row text, hints, the tick and the notice are readable (${theme})`, () => {
      const c = (fg: string, bg: string) => contrast(role(theme, fg), role(theme, bg));
      expect(c("text", "sheet-row")).toBeGreaterThanOrEqual(4.5);
      expect(c("text-muted", "sheet-row")).toBeGreaterThanOrEqual(4.5);
      expect(c("text-muted", "bg")).toBeGreaterThanOrEqual(4.5);
      expect(c("primary-text", "sheet-row")).toBeGreaterThanOrEqual(4.5);
      expect(c("text-2", "sheet-row")).toBeGreaterThanOrEqual(3);
    });
  }

  it("the chosen row and a greyed past row are told apart by more than colour (tick and the word on the row)", () => {
    render(<DayHost start="2026-12-04" />);
    expect(radio(/^Fri 4 Dec/).querySelectorAll("svg")).toHaveLength(1);
    expect(radio(/^Thu 3 Dec/).textContent).toContain("Already passed");
    expect(radio(/^Thu 3 Dec/).querySelectorAll("svg")).toHaveLength(0);
  });

  it("the colours and sizes it names are variables the kit defines", () => {
    const src = read(pkg, "src/v2/pickers.tsx");
    const tokensCss = read(pkg, "src/v2/tokens.css");
    const used = new Set([...src.matchAll(/var\((--[a-z0-9-]+)\)/g)].map((m) => m[1]!));
    expect(used.size).toBeGreaterThan(5);
    for (const name of used) expect(css.includes(`${name}:`) || tokensCss.includes(`${name}:`), name).toBe(true);
  });
});

describe("parity with the phone kit", () => {
  const webIndex = read(pkg, "src/v2/index.ts");
  const phone = read(native, "src/v2/index.ts");
  const pickersLines = (src: string) => /\/\/ the day picker and the area picker[\s\S]*?from "\.\/pickers";/.exec(src)![0];

  it("both kits export the same names", () => {
    expect(pickersLines(webIndex)).toBe(pickersLines(phone));
    for (const name of ["DayPickerSheet", "AreaPickerSheet", "PICKER_COPY", "AREA_SEARCH_AFTER"]) {
      expect(pickersLines(webIndex)).toContain(name);
      expect(name in v2).toBe(true);
    }
    for (const type of ["AreaChoice", "AreaPickerSheetProps", "DayPickerSheetProps", "LocationPermission", "PickerArea", "PickerDay"]) expect(pickersLines(webIndex)).toContain(`type ${type}`);
  });

  it("the props types list the same prop names", () => {
    for (const [type, names] of [
      ["PickerDay", ["date", "hint", "label", "past"]],
      ["PickerArea", ["hint", "id", "name"]],
      ["DayPickerSheetProps", ["days", "initialRefused", "inline", "onClose", "onPick", "open", "pastReason", "title", "value"]],
      ["AreaPickerSheetProps", ["areas", "city", "howToTurnOn", "initialQuery", "inline", "location", "onClose", "onPick", "onTurnOn", "open", "title", "value"]],
    ] as const) {
      const here = propNames(read(pkg, "src/v2/pickers.tsx"), type);
      expect(here).toEqual([...names]);
      expect(propNames(read(native, "src/v2/pickers.tsx"), type)).toEqual(here);
    }
  });

  it("the words, the types and the stories are the same in both kits", () => {
    const copy = (src: string) => /export const PICKER_COPY[\s\S]*?\} as const;/.exec(src)![0];
    expect(copy(read(pkg, "src/v2/pickers.tsx"))).toBe(copy(read(native, "src/v2/pickers.tsx")));
    const types = (src: string) => [/export type AreaChoice[^\n]*/, /export type LocationPermission[^\n]*/, /export const AREA_SEARCH_AFTER[^\n]*/].map((re) => re.exec(src)![0]);
    expect(types(read(pkg, "src/v2/pickers.tsx"))).toEqual(types(read(native, "src/v2/pickers.tsx")));
    const fixtures = (src: string) => /export const PICKER_DAYS[\s\S]*?\n\];\n\nexport const PICKER_AREAS[\s\S]*?\n\];/.exec(src)![0];
    expect(fixtures(read(pkg, "src/v2/stories.tsx"))).toBe(fixtures(read(native, "src/v2/stories.tsx")));
    const ids = (src: string) => [...src.matchAll(/s\("((?:Day|Area)Picker)", "([\w-]+)"/g)].map((m) => `${m[1]}-${m[2]}`);
    expect(ids(read(pkg, "src/v2/stories.tsx"))).toEqual(ids(read(native, "src/v2/stories.tsx")));
    expect(ids(read(pkg, "src/v2/stories.tsx"))).toEqual(pickerStories.map((s) => s.id));
  });
});

describe("kit tokens only", () => {
  it("no hex colour, raw palette token, px font size or numeric radius in the part file", () => {
    expect(read(pkg, "src/v2/pickers.tsx")).not.toMatch(NOT_TOKENS);
  });

  it("the part adds no class and no rule to v2.css: it uses inline kit variables and the kit's own parts", () => {
    expect(read(pkg, "src/v2/pickers.tsx")).not.toMatch(/className=/);
  });

  it("the fixtures hold no person, phone number or contact", () => {
    const fixtures = JSON.stringify([PICKER_DAYS, PICKER_AREAS]);
    expect(fixtures).not.toMatch(/\+?\d{9,}|@|https?:/);
  });
});
