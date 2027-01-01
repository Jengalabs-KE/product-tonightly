// Kit controls and states (UI plan row pui29). The phone kit renders through react-native-web in jsdom,
// so the tests read the styles each element was given (jsdom does no layout).
import { describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { AccessibilityInfo, Dimensions } from "react-native";
import { useState } from "react";
import * as v2 from "../src/v2";
import {
  Chip, ErrorState, Field, Notice, OfflineBar, PLAN_STEPS_FULL, Segmented, StepBar, Stepper, Switch, Tag, ThemeProvider, Toast, controlsStories, passesAA,
} from "../src/v2";
import { StoryFrame, type Story } from "../src/v2/stories";
import { ERROR_COPY } from "../src/lib/copy";
import { NOT_TOKENS, THEMES, colors, pkg, read, sameColour, web } from "./pui04Helpers";

const typed: Story[] = controlsStories;
const PARTS = ["Chip", "ChipRow", "Segmented", "Field", "Switch", "Stepper", "Notice", "ErrorState", "OfflineBar", "Toast", "StepBar", "Tag"];
const NAMES = ["Callout", "Chip", "ChipRow", "ErrorState", "Field", "Notice", "OfflineBar", "PLAN_STEPS", "PLAN_STEPS_FULL", "Segmented", "StepBar", "Stepper", "Switch", "TAP", "Toast", "contrast", "passesAA"];

const minH = (el: HTMLElement) => parseFloat(el.style.minHeight || el.style.height);

describe("stories", () => {
  it("every part has stories, and every story has a unique id", () => {
    expect([...new Set(typed.map((s) => s.component))]).toEqual(PARTS);
    expect(new Set(typed.map((s) => s.id)).size).toBe(typed.length);
  });
  for (const story of typed) {
    for (const theme of THEMES) {
      it(`${story.id} (${theme})`, () => {
        const { container } = render(<StoryFrame story={story} theme={theme} />);
        expect(container.innerHTML).toMatchSnapshot();
      });
    }
  }
});

describe("both kits export the same names", () => {
  it("from v2, in the phone kit and the web kit", () => {
    for (const n of NAMES) expect(n in v2, n).toBe(true);
    const webIndex = read(web, "src/v2/index.ts");
    const line = (src: string) => /\(UI plan row pui29\)[^\n]*\nexport \{([\s\S]*?)\} from "\.\/controls";/.exec(src)?.[1]?.replace(/\s+/g, " ").trim();
    expect(line(webIndex)).toContain("Chip, ChipRow, ErrorState");
    expect(line(webIndex)).toBe(line(read(pkg, "src/v2/index.ts")));
    expect(webIndex).toContain('export { contrast, passesAA, type Level } from "../a11y/contrast";');
  });
});

describe("kit tokens only", () => {
  it("no hex colour, raw palette token, px font size or px radius in the part files", () => {
    for (const f of ["src/v2/controls.tsx", "src/v2/controlsStories.tsx"]) expect(read(pkg, f)).not.toMatch(NOT_TOKENS);
  });
});

describe("chip", () => {
  for (const theme of THEMES) {
    it(`chosen is ink fill with light text, a reaction is soft Cobalt, off is the fill (${theme})`, () => {
      const c = colors[theme];
      render(
        <ThemeProvider theme={theme}>
          <Chip selected>On</Chip><Chip>Off</Chip><Chip react selected>Cheers</Chip><Chip tilly>Ask</Chip>
        </ThemeProvider>,
      );
      const pill = (name: string) => screen.getByRole("button", { name }).firstElementChild as HTMLElement;
      expect(sameColour(pill("On").style.backgroundColor, c.text)).toBe(true);
      expect(sameColour(screen.getByText("On").style.color, c.bg)).toBe(true);
      expect(sameColour(screen.getByText("Off").style.color, c.text)).toBe(true);
      expect(sameColour(pill("Off").style.backgroundColor, c.fill)).toBe(true);
      expect(sameColour(pill("Cheers").style.backgroundColor, c["primary-soft"])).toBe(true);
      expect(sameColour(pill("Ask").style.backgroundColor, c["accent-soft"])).toBe(true);
      expect(screen.getByRole("button", { name: "On" }).getAttribute("aria-pressed")).toBe("true");
      expect(screen.getByRole("button", { name: "Off" }).getAttribute("aria-pressed")).toBe("false");
      // Light text on ink, readable.
      expect(passesAA(c.bg, c.text)).toBe(true);
    });
  }

  it("a tick shows only on a chosen multi-select chip, and a count is spoken", () => {
    render(<><Chip selected check>Halal</Chip><Chip check>Vegan</Chip><Chip count={2}>Filters</Chip></>);
    expect(screen.getByRole("button", { name: "Halal" }).querySelectorAll("svg")).toHaveLength(1);
    expect(screen.getByRole("button", { name: "Vegan" }).querySelectorAll("svg")).toHaveLength(0);
    expect(screen.getByRole("button", { name: "Filters, 2" }).textContent).toBe("Filters2");
  });

  it("a tap calls onPress; a disabled chip does not", () => {
    const a = vi.fn();
    const b = vi.fn();
    render(<><Chip onPress={a}>Places</Chip><Chip onPress={b} disabled>Sold out</Chip></>);
    fireEvent.click(screen.getByRole("button", { name: "Places" }));
    fireEvent.click(screen.getByRole("button", { name: "Sold out" }));
    expect(a).toHaveBeenCalledTimes(1);
    expect(b).not.toHaveBeenCalled();
  });
});

describe("segmented control", () => {
  function Host({ onChange }: { onChange: (v: string) => void }) {
    const [v, setV] = useState<"a" | "b">("a");
    return <Segmented label="Show" value={v} onChange={(x) => { onChange(x); setV(x); }} options={[{ value: "a", label: "Plans" }, { value: "b", label: "Crews" }]} />;
  }
  it("one tab is chosen; a tap on another changes it; a tap on the chosen one does nothing", () => {
    const onChange = vi.fn();
    render(<Host onChange={onChange} />);
    expect(screen.getByRole("tablist", { name: "Show" })).toBeTruthy();
    expect(screen.getByRole("tab", { name: "Plans" }).getAttribute("aria-selected")).toBe("true");
    fireEvent.click(screen.getByRole("tab", { name: "Plans" }));
    expect(onChange).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("tab", { name: "Crews" }));
    expect(onChange).toHaveBeenCalledWith("b");
    expect(screen.getByRole("tab", { name: "Crews" }).getAttribute("aria-selected")).toBe("true");
  });
  it("a long label shrinks or wraps at large text, and the control grows with it", () => {
    render(<Segmented label="Most" value="a" onChange={() => undefined} options={[{ value: "a", label: "Under 1,000" }, { value: "b", label: "2,000" }]} />);
    const text = screen.getByText("Under 1,000");
    expect(getComputedStyle(text.parentElement!).height).not.toBe("30px");
    expect(getComputedStyle(text.parentElement!).minHeight).toBe("30px");
    expect(getComputedStyle(text).flexShrink).toBe("1");
  });
  for (const theme of THEMES) {
    it(`the chosen thumb stands apart from the track (${theme})`, () => {
      const c = colors[theme];
      render(<ThemeProvider theme={theme}><Host onChange={() => undefined} /></ThemeProvider>);
      const thumb = screen.getByRole("tab", { name: "Plans" }).firstElementChild as HTMLElement;
      expect(sameColour(thumb.style.backgroundColor, c["seg-thumb"])).toBe(true);
      const track = screen.getByRole("tablist", { name: "Show" });
      expect(sameColour(track.style.backgroundColor, c["seg-track"])).toBe(true);
      expect(c["seg-thumb"]).not.toBe(c["seg-track"]);
      expect((screen.getByRole("tab", { name: "Crews" }).firstElementChild as HTMLElement).style.backgroundColor).toBe("");
      expect(passesAA(c.text, c["seg-thumb"])).toBe(true);
    });
  }
});

describe("field", () => {
  it("has a label, a hint, and an error that is announced and replaces the hint", () => {
    const { rerender } = render(<Field label="Plan name" hint="Your crew sees this" />);
    expect(screen.getByLabelText("Plan name")).toBeTruthy();
    expect(screen.getByText("Your crew sees this")).toBeTruthy();
    rerender(<Field label="Plan name" hint="Your crew sees this" error="Give it a name." />);
    expect(screen.getByRole("alert").textContent).toBe("Give it a name.");
    expect(screen.queryByText("Your crew sees this")).toBeNull();
  });
  it("a hidden label is still the field's spoken name; a disabled field cannot be typed in", () => {
    render(<Field label="Search" hideLabel disabled />);
    expect(screen.queryByText("Search")).toBeNull();
    const input = screen.getByLabelText("Search") as HTMLInputElement;
    expect(input.readOnly || input.disabled).toBe(true);
  });
  for (const theme of THEMES) {
    it(`focus shows the focus ring; the error text reads on its soft fill (${theme})`, () => {
      const c = colors[theme];
      render(<ThemeProvider theme={theme}><Field label="Name" /></ThemeProvider>);
      const input = screen.getByLabelText("Name");
      fireEvent.focus(input);
      expect(sameColour((input.parentElement as HTMLElement).style.borderTopColor, c.focus)).toBe(true);
      expect(passesAA(c["error-text"], c["error-soft"])).toBe(true);
    });
    it(`focus wins over the error ring, so the keyboard user sees where they are (${theme})`, () => {
      const c = colors[theme];
      render(<ThemeProvider theme={theme}><Field label="Your number" error="Too short." /></ThemeProvider>);
      const input = screen.getByLabelText("Your number");
      const box = input.parentElement as HTMLElement;
      expect(sameColour(box.style.borderTopColor, c.error)).toBe(true);
      fireEvent.focus(input);
      expect(sameColour(box.style.borderTopColor, c.focus)).toBe(true);
      expect(passesAA(c.text, c["error-soft"])).toBe(true);
    });
  }
});

describe("switch", () => {
  it("is a switch with its state; a tap flips it; disabled does nothing", () => {
    const onChange = vi.fn();
    const { rerender } = render(<Switch label="Weekend ideas" checked={false} onChange={onChange} />);
    const sw = screen.getByRole("switch", { name: "Weekend ideas" });
    expect(sw.getAttribute("aria-checked")).toBe("false");
    fireEvent.click(sw);
    expect(onChange).toHaveBeenCalledWith(true);
    rerender(<Switch label="Weekend ideas" checked onChange={onChange} disabled />);
    fireEvent.click(screen.getByRole("switch", { name: "Weekend ideas" }));
    expect(onChange).toHaveBeenCalledTimes(1);
  });
  for (const theme of THEMES) {
    it(`off has an edge of at least 3:1, on is the switch green (${theme})`, () => {
      const c = colors[theme];
      expect(passesAA(c["control-edge"], c.surface, "ui")).toBe(true);
      expect(passesAA(c["control-edge"], c.bg, "ui")).toBe(true);
      render(<ThemeProvider theme={theme}><Switch label="On" checked /></ThemeProvider>);
      const track = screen.getByRole("switch", { name: "On" }).lastElementChild as HTMLElement;
      expect(sameColour(track.style.backgroundColor, c["switch-on"])).toBe(true);
    });
  }
});

describe("stepper", () => {
  function Host({ start, onChange }: { start: number; onChange: (v: number) => void }) {
    const [v, setV] = useState(start);
    return <Stepper label="Group size" value={v} min={2} max={4} onChange={(x) => { onChange(x); setV(x); }} format={(n) => `${n} people`} />;
  }
  it("steps by one, stops at the limits, and says the value", () => {
    const onChange = vi.fn();
    render(<Host start={3} onChange={onChange} />);
    expect(screen.getByRole("group", { name: "Group size" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "One more" }));
    expect(onChange).toHaveBeenLastCalledWith(4);
    expect(screen.getByLabelText("4 people")).toBeTruthy();
    expect(screen.getByRole("button", { name: "One more" }).getAttribute("aria-disabled")).toBe("true");
    fireEvent.click(screen.getByRole("button", { name: "One fewer" }));
    fireEvent.click(screen.getByRole("button", { name: "One fewer" }));
    expect(onChange).toHaveBeenLastCalledWith(2);
    expect(screen.getByRole("button", { name: "One fewer" }).getAttribute("aria-disabled")).toBe("true");
    expect(onChange).toHaveBeenCalledTimes(3);
  });
});

describe("notice, error state, offline bar", () => {
  for (const theme of THEMES) {
    it(`every notice tone reads: text on its fill at 4.5:1, its icon at 3:1 (${theme})`, () => {
      const c = colors[theme];
      const tones: Array<[string, string]> = [["fill", "text-2"], ["primary-soft", "primary-text"], ["success-soft", "success-text"], ["warning-soft", "warning-text"], ["error-soft", "error-text"], ["accent-soft", "accent-text"]];
      for (const [bg, ic] of tones) {
        const fill = c[bg as keyof typeof c];
        const base = bg === "fill" ? c.bg : undefined;
        expect(passesAA(c.text, fill, "text", base), `${bg} text`).toBe(true);
        expect(passesAA(c["text-2"], fill, "text", base), `${bg} text-2`).toBe(true);
        expect(passesAA(c[ic as keyof typeof c], fill, "ui", base), `${bg} icon`).toBe(true);
      }
    });
  }
  it("warnings and errors are announced; plain notes are not", () => {
    render(<><Notice>Only your crew sees this.</Notice><Notice tone="warning" title="Hours may be out of date">Checked 9 days ago.</Notice></>);
    expect(screen.getAllByRole("alert")).toHaveLength(1);
    expect(screen.getByRole("alert").textContent).toContain("Hours may be out of date");
  });
  it("a notice action is a button that calls back", () => {
    const onAction = vi.fn();
    render(<Notice tone="error" action="Try again" onAction={onAction}>Couldn't send.</Notice>);
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(onAction).toHaveBeenCalledTimes(1);
  });
  it("the error state says the brand copy for a kind, and reports which action was tapped", () => {
    const onAction = vi.fn();
    render(<ErrorState kind="booking-failed" onAction={onAction} />);
    expect(screen.getByRole("alert").textContent).toContain(ERROR_COPY["booking-failed"].title);
    fireEvent.click(screen.getByRole("button", { name: "Find another" }));
    expect(onAction).toHaveBeenCalledWith(1);
  });
  it("the error state defaults to the prototype's words and one Try again", () => {
    render(<ErrorState onAction={() => undefined} />);
    expect(screen.getByRole("alert").textContent).toContain("We couldn't load this");
    expect(screen.getAllByRole("button").map((b) => b.textContent)).toEqual(["Try again"]);
  });
  it("the offline bar is a status with a 44-point Retry", () => {
    const onRetry = vi.fn();
    render(<OfflineBar text="You're offline. Showing what was saved at 6:12pm." onRetry={onRetry} />);
    expect(screen.getByRole("status").textContent).toContain("6:12pm");
    const retry = screen.getByRole("button", { name: "Retry" });
    expect(minH(retry)).toBeGreaterThanOrEqual(44);
    fireEvent.click(retry);
    expect(onRetry).toHaveBeenCalledTimes(1);
  });
});

describe("toast", () => {
  it("is a polite status; its action is a 44-point button", () => {
    const onAction = vi.fn();
    render(<Toast inline action="Undo" onAction={onAction}>Hidden from your suggestions</Toast>);
    expect(screen.getByRole("status").getAttribute("aria-live")).toBe("polite");
    const undo = screen.getByRole("button", { name: "Undo" });
    expect(minH(undo)).toBeGreaterThanOrEqual(44);
    fireEvent.click(undo);
    expect(onAction).toHaveBeenCalledTimes(1);
  });
  it("goes after its time; 0 keeps it", () => {
    vi.useFakeTimers();
    try {
      const gone = vi.fn();
      const stays = vi.fn();
      render(<><Toast inline onDismiss={gone} duration={3000}>Saved</Toast><Toast inline onDismiss={stays} duration={0}>Kept</Toast></>);
      act(() => { vi.advanceTimersByTime(2999); });
      expect(gone).not.toHaveBeenCalled();
      act(() => { vi.advanceTimersByTime(1); });
      expect(gone).toHaveBeenCalledTimes(1);
      act(() => { vi.advanceTimersByTime(60_000); });
      expect(stays).not.toHaveBeenCalled();
    } finally {
      vi.useRealTimers();
    }
  });
  for (const theme of THEMES) {
    it(`the dark pill reads in both themes (${theme})`, () => {
      const c = colors[theme];
      // Dark mode has no shadows, so the dark pill must stand off the dark surfaces (prototype: grey 700).
      if (theme === "dark") for (const s of [c.bg, c.surface, c.sheet, c.card]) expect(c.toast).not.toBe(s);
      expect(passesAA(c["on-toast"], c.toast)).toBe(true);
      expect(passesAA(c["toast-action"], c.toast)).toBe(true);
      expect(passesAA(c["toast-icon"], c.toast, "ui")).toBe(true);
    });
  }
});

describe("screen readers on iOS (announcements)", () => {
  it("a toast, a new field error and a new stepper value are announced", () => {
    const say = vi.spyOn(AccessibilityInfo, "announceForAccessibility").mockImplementation(() => undefined);
    try {
      render(<Toast inline action="Undo">Hidden from your suggestions</Toast>);
      expect(say).toHaveBeenLastCalledWith("Hidden from your suggestions. Undo is available.");
      const { rerender } = render(<Field label="Name" />);
      rerender(<Field label="Name" error="Give it a name." />);
      expect(say).toHaveBeenLastCalledWith("Give it a name.");
      function Host() {
        const [v, setV] = useState(3);
        return <Stepper label="Group size" value={v} onChange={setV} format={(n) => `${n} people`} />;
      }
      render(<Host />);
      const before = say.mock.calls.length;
      fireEvent.click(screen.getByRole("button", { name: "One more" }));
      expect(say).toHaveBeenLastCalledWith("4 people");
      expect(say.mock.calls.length).toBe(before + 1);
    } finally {
      say.mockRestore();
    }
  });
  for (const [reader, min] of [[false, 8000], [true, 30000]] as const) {
    it(`a toast with an action stays at least ${min / 1000} seconds ${reader ? "with" : "without"} a screen reader, then goes`, async () => {
      vi.useFakeTimers();
      const sr = vi.spyOn(AccessibilityInfo, "isScreenReaderEnabled").mockResolvedValue(reader);
      try {
        const gone = vi.fn();
        render(<Toast inline action="Undo" onDismiss={gone} duration={3000}>Hidden</Toast>);
        await act(async () => {});
        act(() => { vi.advanceTimersByTime(min - 1); });
        expect(gone).not.toHaveBeenCalled();
        act(() => { vi.advanceTimersByTime(1); });
        expect(gone).toHaveBeenCalledTimes(1);
      } finally {
        sr.mockRestore();
        vi.useRealTimers();
      }
    });
  }
  it("a toast with an action and duration 0 is kept", async () => {
    vi.useFakeTimers();
    const sr = vi.spyOn(AccessibilityInfo, "isScreenReaderEnabled").mockResolvedValue(false);
    try {
      const gone = vi.fn();
      render(<Toast inline action="Undo" onDismiss={gone} duration={0}>Hidden</Toast>);
      await act(async () => {});
      act(() => { vi.advanceTimersByTime(120000); });
      expect(gone).not.toHaveBeenCalled();
    } finally {
      sr.mockRestore();
      vi.useRealTimers();
    }
  });
  it("a field that opens with an error does not announce it; a new error does", () => {
    const say = vi.spyOn(AccessibilityInfo, "announceForAccessibility").mockImplementation(() => undefined);
    try {
      const { rerender } = render(<Field label="Name" error="Give it a name." />);
      expect(say).not.toHaveBeenCalled();
      rerender(<Field label="Name" error="Too long." />);
      expect(say).toHaveBeenLastCalledWith("Too long.");
    } finally {
      say.mockRestore();
    }
  });
  it("a parent that re-renders does not restart the toast's timer", () => {
    vi.useFakeTimers();
    try {
      const gone = vi.fn();
      const { rerender } = render(<Toast inline onDismiss={() => gone()} duration={3000}>Saved</Toast>);
      for (let i = 0; i < 5; i += 1) {
        act(() => { vi.advanceTimersByTime(500); });
        rerender(<Toast inline onDismiss={() => gone()} duration={3000}>Saved</Toast>);
      }
      act(() => { vi.advanceTimersByTime(500); });
      expect(gone).toHaveBeenCalledTimes(1);
    } finally {
      vi.useRealTimers();
    }
  });
  it("the switch shows its description (spoken as the hint on iOS and Android, which the web preview drops)", () => {
    render(<Switch label="Weekend ideas" description="One note a week" checked={false} />);
    expect(screen.getByRole("switch", { name: "Weekend ideas" }).outerHTML).toContain("One note a week");
  });
});

describe("the phone shell's icon names exist in the kit", () => {
  it("every icon the plskin screens pass to these parts", () => {
    for (const n of ["bell", "bookmark-simple", "buildings", "car-simple", "check-circle", "clock", "compass", "eyes", "fork-knife", "heart", "magnifying-glass", "map-pin", "moon-stars", "music-notes", "pencil-simple-line", "seal-check", "sparkle", "star", "storefront", "sun-horizon", "thumbs-up", "ticket", "timer", "user-circle", "users", "users-three", "warning", "warning-circle"]) {
      expect(n in v2.ICONS, n).toBe(true);
    }
  });
});

describe("step bar", () => {
  it("each step says its number, name and state", () => {
    render(<StepBar current={2} steps={PLAN_STEPS_FULL} locked={[4]} />);
    expect(screen.getAllByRole("listitem").map((li) => li.getAttribute("aria-label"))).toEqual([
      "Step 1 of 5: Time, done", "Step 2 of 5: Suggest, done", "Step 3 of 5: Vote, current step", "Step 4 of 5: Decided, to come", "Step 5 of 5: Book, locked",
    ]);
  });
  it("defaults to the Simple mode steps", () => {
    render(<StepBar current={0} />);
    expect(screen.getAllByRole("listitem").map((li) => li.textContent)).toEqual(["Picks", "It's on", "Booked"]);
  });
  for (const theme of THEMES) {
    it(`the now dot is Cobalt in both themes, done is green with a readable tick (${theme})`, () => {
      const c = colors[theme];
      expect(c["primary-fill"]).toBe(colors.light["primary-fill"]);
      expect(passesAA(c["on-status"], c.success, "ui")).toBe(true);
      expect(passesAA(c["control-edge"], c.card, "ui")).toBe(true);
    });
  }
});

describe("tags: pri and warning", () => {
  for (const theme of THEMES) {
    it(`pri is Cobalt soft, warning is amber text on its soft fill, both readable (${theme})`, () => {
      const c = colors[theme];
      render(<ThemeProvider theme={theme}><Tag kind="pri">New</Tag><Tag kind="warning">Unconfirmed</Tag></ThemeProvider>);
      const box = (t: string) => screen.getByText(t).parentElement as HTMLElement;
      expect(sameColour(box("New").style.backgroundColor, c["primary-soft"])).toBe(true);
      expect(sameColour(box("Unconfirmed").style.backgroundColor, c["warning-soft"])).toBe(true);
      expect(passesAA(c["primary-text"], c["primary-soft"])).toBe(true);
      expect(passesAA(c["warning-text"], c["warning-soft"])).toBe(true);
    });
  }
});

describe("44-point taps", () => {
  it("every chip, tab, switch, stepper button and action in the stories is at least 44 tall", () => {
    for (const story of typed) {
      const { container, unmount } = render(<StoryFrame story={story} theme="light" />);
      for (const el of container.querySelectorAll<HTMLElement>('[role="button"], [role="tab"], [role="switch"]')) {
        const h = minH(el) || parseFloat(el.style.height);
        expect(h, `${story.id}: ${el.getAttribute("aria-label")}`).toBeGreaterThanOrEqual(44);
      }
      unmount();
    }
  });
});

describe("Segmented with large letters", () => {
  const draw = (fontScale: number, labels: string[]) => {
    const spy = vi.spyOn(Dimensions, "get").mockReturnValue({ width: 393, height: 800, scale: 2, fontScale });
    render(<ThemeProvider theme="light"><Segmented label="Parts" value={labels[0]!} onChange={() => undefined} options={labels.map((l) => ({ value: l, label: l }))} /></ThemeProvider>);
    spy.mockRestore();
    return { list: screen.getByRole("tablist"), tab: screen.getAllByRole("tab")[0]! };
  };
  it("four stand two by two, so their words never touch; at normal size, and for two, one row stays", () => {
    const big = draw(2, ["Overview", "Menu", "Takes", "Events"]);
    expect(big.list.style.flexWrap).toBe("wrap");
    expect(big.tab.style.minWidth).toBe("45%");
    document.body.innerHTML = "";
    expect(draw(1, ["Overview", "Menu", "Takes", "Events"]).list.style.flexWrap).toBe("");
    document.body.innerHTML = "";
    expect(draw(2, ["Plans", "Crews"]).list.style.flexWrap).toBe("");
  });
});
