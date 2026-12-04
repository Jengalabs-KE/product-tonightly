import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { useState } from "react";
import * as v2 from "../src/v2";
import {
  AREA_SEARCH_AFTER, AreaPickerSheet, DayPickerSheet, PICKER_COPY, ThemeProvider,
  type AreaChoice, type AreaPickerSheetProps, type DayPickerSheetProps, type LocationPermission, type PickerDay,
} from "../src/v2";
import { PICKER_AREAS, PICKER_DAYS, StoryFrame, pickerStories } from "../src/v2/stories";
import { contrast } from "../src/a11y/contrast";
import { NOT_TOKENS, THEMES, colors, pkg, propNames, px, read, sameColour, web } from "./pui04Helpers";

const radios = () => screen.queryAllByRole("radio");
const radio = (name: string | RegExp) => screen.getByRole("radio", { name });
const checked = () => radios().filter((r) => r.getAttribute("aria-checked") === "true").map((r) => r.getAttribute("aria-label"));
const dialog = (name: string) => screen.queryByRole("dialog", { name });
const alerts = () => screen.queryAllByRole("alert");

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
    expect(radio("Near me, Location is off")).toBeTruthy();
    expect(screen.getByText(PICKER_COPY.offTitle)).toBeTruthy();
    r.unmount();
    r = show("AreaPicker-location-ask");
    expect(radio(/^Near me/).getAttribute("aria-label")).toBe("Near me, Plansy asks you first");
    r.unmount();
    r = show("AreaPicker-search");
    expect((screen.getByRole("textbox", { name: "Search areas" }) as HTMLInputElement).value).toBe("la");
  });
});

describe("day picker", () => {
  it("lists every day it is given, in order, past days included", () => {
    render(<DayHost />);
    expect(radios().map((r) => r.getAttribute("aria-label")!.split(",")[0])).toEqual(PICKER_DAYS.map((d) => d.label));
    expect(radio(/^Wed 2 Dec/).getAttribute("aria-label")).toBe("Wed 2 Dec, Already passed");
    expect(radio(/^Thu 3 Dec/).getAttribute("aria-label")).toBe("Thu 3 Dec, Already passed");
  });

  it("the row group is named, and each row says its hint (Today, Tomorrow)", () => {
    render(<DayHost />);
    expect(screen.getByRole("radiogroup", { name: "Pick a day" })).toBeTruthy();
    expect(radio("Fri 4 Dec, Today")).toBeTruthy();
    expect(radio("Sat 5 Dec, Tomorrow")).toBeTruthy();
  });

  it("a tap on a day that has not passed calls onPick with its date, once, and it shows the tick", () => {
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
    // The choice made before is kept.
    expect(checked()).toEqual(["Fri 4 Dec, Today"]);
    const alert = alerts()[0]!;
    expect(alert.textContent).toContain("Thu 3 Dec is over");
    expect(alert.textContent).toContain(PICKER_COPY.pastReason);
    expect(radios()).toHaveLength(12);
    // A good tap afterwards takes the notice away.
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
    expect(radios().map((r) => r.getAttribute("aria-label")!.split(",")[0])).toEqual(["Near me", "All of Nairobi", ...PICKER_AREAS.map((a) => a.name)]);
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
    fireEvent.change(screen.getByRole("textbox", { name: "Search areas" }), { target: { value: "zzz" } });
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
      // It is never shown as chosen while location is off.
      expect(checked()).toEqual([]);
      const note = screen.getByText(PICKER_COPY.offTitle).closest("[role=alert],div")!.parentElement!;
      expect(note.textContent).toContain(PICKER_COPY.offHow);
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
      expect(radio("Near me, Closest to where you are")).toBeTruthy();
    });

    it("not asked: Near me says Plansy asks first, and a tap goes to the screen (it shows the consent card)", () => {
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
      const few = PICKER_AREAS.slice(0, AREA_SEARCH_AFTER);
      const { unmount } = render(<AreaHost areas={few} />);
      expect(screen.queryByRole("textbox")).toBeNull();
      unmount();
      render(<AreaHost areas={PICKER_AREAS.slice(0, AREA_SEARCH_AFTER + 1)} />);
      expect(screen.getByRole("textbox", { name: "Search areas" })).toBeTruthy();
    });

    it("keeps the areas whose name has what was typed, in any case, and lists all again when it is cleared", () => {
      render(<AreaHost />);
      const box = screen.getByRole("textbox", { name: "Search areas" });
      fireEvent.change(box, { target: { value: "  LA " } });
      expect(radios().map((r) => r.getAttribute("aria-label")!.split(",")[0])).toEqual(["Near me", "All of Nairobi", "Westlands", "Lavington", "Parklands", "Lang'ata"]);
      fireEvent.change(box, { target: { value: "" } });
      expect(radios()).toHaveLength(12);
    });

    it("a search is forgotten when the sheet closes", () => {
      const props = { onClose: () => undefined, areas: PICKER_AREAS, location: "on" as const, onPick: () => undefined };
      const { rerender } = render(<AreaPickerSheet inline open {...props} />);
      fireEvent.change(screen.getByRole("textbox", { name: "Search areas" }), { target: { value: "la" } });
      expect(radios()).toHaveLength(6);
      rerender(<AreaPickerSheet inline open={false} {...props} />);
      rerender(<AreaPickerSheet inline open {...props} />);
      expect(radios()).toHaveLength(12);
    });
  });
});

describe("tap size", () => {
  it("every row is at least 44 high", () => {
    render(<AreaHost location="off" />);
    for (const r of radios()) expect(px(r.style.minHeight)).toBeGreaterThanOrEqual(44);
    expect(radios().length).toBeGreaterThan(0);
    for (const b of screen.getAllByRole("button")) {
      if (b.getAttribute("aria-label") === "Close") continue;
      expect(px(b.style.minHeight)).toBeGreaterThanOrEqual(44);
    }
  });

  it("the day rows are at least 44 high too", () => {
    render(<DayHost />);
    for (const r of radios()) expect(px(r.style.minHeight)).toBeGreaterThanOrEqual(44);
  });
});

describe("contrast", () => {
  for (const theme of THEMES) {
    it(`row text, hints, the tick and the notice are readable (${theme})`, () => {
      const c = colors[theme];
      // The grouped sheet puts rows (sheet-row) on the page colour.
      expect(contrast(c.text, c["sheet-row"])).toBeGreaterThanOrEqual(4.5);
      // Hints, and the greyed past days, are muted text on the row.
      expect(contrast(c["text-muted"], c["sheet-row"])).toBeGreaterThanOrEqual(4.5);
      expect(contrast(c["text-muted"], c.bg)).toBeGreaterThanOrEqual(4.5);
      // The chosen tick and the chosen title.
      expect(contrast(c["primary-text"], c["sheet-row"])).toBeGreaterThanOrEqual(4.5);
      expect(contrast(c["text-2"], c["sheet-row"])).toBeGreaterThanOrEqual(3);
    });
  }

  it("the chosen row and a greyed past row are told apart by more than colour (tick and the word on the row)", () => {
    render(<DayHost start="2026-12-04" />);
    expect(radio(/^Fri 4 Dec/).querySelectorAll("svg")).toHaveLength(1);
    expect(radio(/^Thu 3 Dec/).textContent).toContain("Already passed");
    expect(radio(/^Thu 3 Dec/).querySelectorAll("svg")).toHaveLength(0);
  });

  for (const theme of THEMES) {
    it(`the sheet draws with the kit's row colour (${theme})`, () => {
      render(<ThemeProvider theme={theme}><DayHost /></ThemeProvider>);
      expect(sameColour(screen.getByRole("radiogroup").style.backgroundColor, colors[theme]["sheet-row"])).toBe(true);
      // Hints are muted text, today's title is the ink colour, and a past day's title is muted too.
      const title = (name: RegExp) => radio(name).querySelector("div[dir=auto]") as HTMLElement;
      expect(sameColour(title(/^Fri 4 Dec/).style.color, colors[theme].text)).toBe(true);
      expect(sameColour(title(/^Thu 3 Dec/).style.color, colors[theme]["text-muted"])).toBe(true);
    });
  }
});

describe("parity with the web kit", () => {
  const phone = read(pkg, "src/v2/index.ts");
  const webIndex = read(web, "src/v2/index.ts");
  const pickersLines = (src: string) => /\/\/ the day picker and the area picker[\s\S]*?from "\.\/pickers";/.exec(src)![0];

  it("both kits export the same names", () => {
    expect(pickersLines(phone)).toBe(pickersLines(webIndex));
    for (const name of ["DayPickerSheet", "AreaPickerSheet", "PICKER_COPY", "AREA_SEARCH_AFTER"]) {
      expect(pickersLines(phone)).toContain(name);
      expect(name in v2).toBe(true);
    }
    for (const type of ["AreaChoice", "AreaPickerSheetProps", "DayPickerSheetProps", "LocationPermission", "PickerArea", "PickerDay"]) expect(pickersLines(phone)).toContain(`type ${type}`);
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
      expect(propNames(read(web, "src/v2/pickers.tsx"), type)).toEqual(here);
    }
  });

  it("the words, the types and the stories are the same in both kits", () => {
    const copy = (src: string) => /export const PICKER_COPY[\s\S]*?\} as const;/.exec(src)![0];
    expect(copy(read(pkg, "src/v2/pickers.tsx"))).toBe(copy(read(web, "src/v2/pickers.tsx")));
    const types = (src: string) => [/export type AreaChoice[^\n]*/, /export type LocationPermission[^\n]*/, /export const AREA_SEARCH_AFTER[^\n]*/].map((re) => re.exec(src)![0]);
    expect(types(read(pkg, "src/v2/pickers.tsx"))).toEqual(types(read(web, "src/v2/pickers.tsx")));
    const fixtures = (src: string) => /export const PICKER_DAYS[\s\S]*?\n\];\n\nexport const PICKER_AREAS[\s\S]*?\n\];/.exec(src)![0];
    expect(fixtures(read(pkg, "src/v2/stories.tsx"))).toBe(fixtures(read(web, "src/v2/stories.tsx")));
    const ids = (src: string) => [...src.matchAll(/s\("((?:Day|Area)Picker)", "([\w-]+)"/g)].map((m) => `${m[1]}-${m[2]}`);
    expect(ids(read(pkg, "src/v2/stories.tsx"))).toEqual(ids(read(web, "src/v2/stories.tsx")));
    expect(ids(read(pkg, "src/v2/stories.tsx"))).toEqual(pickerStories.map((s) => s.id));
  });
});

describe("kit tokens only", () => {
  it("no hex colour, raw palette token, px font size or numeric radius in the part file", () => {
    expect(read(pkg, "src/v2/pickers.tsx")).not.toMatch(NOT_TOKENS);
  });

  it("the part uses only what a phone supports: no aria-pressed, no web-only props", () => {
    expect(read(pkg, "src/v2/pickers.tsx")).not.toMatch(/aria-pressed|aria-haspopup|aria-invalid|className=|onClick=/);
  });

  it("refused rows are marked disabled for a screen reader on the phone (react-native-web does not print it without `disabled`, which would also block the tap that explains why)", () => {
    expect(read(pkg, "src/v2/pickers.tsx")).toMatch(/aria-disabled=\{off \|\| undefined\}/);
  });

  it("the fixtures hold no person, phone number or contact", () => {
    const fixtures = JSON.stringify([PICKER_DAYS, PICKER_AREAS]);
    expect(fixtures).not.toMatch(/\+?\d{9,}|@|https?:/);
  });
});
