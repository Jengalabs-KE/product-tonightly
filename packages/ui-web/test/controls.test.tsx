// Kit controls and states for the web (UI plan row pui29). jsdom does no layout, so sizes and colours are read
// from the kit stylesheet's rules for each class, and roles from the tokens.
import { describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import * as v2 from "../src/v2";
import { Chip, ErrorState, Field, Notice, OfflineBar, PLAN_STEPS_FULL, Segmented, StepBar, Stepper, Switch, Tag, Toast, controlsStories, passesAA } from "../src/v2";
import { StoryFrame, type Story } from "../src/v2/stories";
import { ERROR_COPY } from "../src/lib/copy";
import { THEMES, css, native, parseRules, pkg, px, read, role, roleOf } from "./pui04Helpers";

const typed: Story[] = controlsStories;
const PARTS = ["Chip", "ChipRow", "Segmented", "Field", "Switch", "Stepper", "Notice", "ErrorState", "OfflineBar", "Toast", "StepBar", "Tag"];

/** This row's block of v2.css: from its heading to the next section heading. */
const MARK = "/* ---------- kit controls and states (UI plan row pui29)";
const start = css.indexOf(MARK);
const block = css.slice(start, css.indexOf("\n/* ----------", start + MARK.length));
const rules = parseRules(block);
function d(selector: string): Record<string, string> {
  const found = rules.filter((r) => r.selectors.includes(selector));
  if (!found.length) throw new Error(`no rule for ${selector}`);
  return Object.assign({}, ...found.map((r) => r.decl));
}

/** The soft status fills and the segment track, as v2.css mixes them (color-mix in srgb). */
function mixRole(theme: "light" | "dark", name: string): string {
  const m = { "success-soft": ["success", 0.14], "warning-soft": ["warning", 0.14], "error-soft": ["error", 0.12] } as const;
  const spec = m[name as keyof typeof m];
  if (!spec) return role(theme, name);
  const fg = role(theme, spec[0]);
  const bg = role(theme, "surface");
  const ch = (h: string, i: number) => parseInt(h.slice(1 + i * 2, 3 + i * 2), 16);
  return `#${[0, 1, 2].map((i) => Math.round(ch(fg, i) * spec[1] + ch(bg, i) * (1 - spec[1])).toString(16).padStart(2, "0")).join("")}`;
}

/** No hex colour, raw palette token, px font size or px radius. (rem font sizes follow the browser's text size, as the kit's own rules do.) */
const NOT_TOKENS = /#[0-9a-fA-F]{3,8}\b|--color-(?:neutral|status|brand|vote)|tokens\.color|font-size:\s*[\d.]+px|fontSize|font:\s*\d+\s+[\d.]+px|border-radius:\s*[\d.]+px|borderRadius:\s*[\d.]/;

describe("stories", () => {
  it("every part has stories, the same ones as the phone kit", () => {
    expect([...new Set(typed.map((s) => s.component))]).toEqual(PARTS);
    const phone = read(native, "src/v2/controlsStories.tsx");
    expect(typed.map((s) => s.id).every((id) => phone.includes(`s("${id.slice(0, id.indexOf("-"))}", "${id.slice(id.indexOf("-") + 1)}"`))).toBe(true);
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

describe("exports and tokens", () => {
  it("the same names as the phone kit, and passesAA from v2", () => {
    for (const n of ["Callout", "Chip", "ChipRow", "ErrorState", "Field", "Notice", "OfflineBar", "PLAN_STEPS", "PLAN_STEPS_FULL", "Segmented", "StepBar", "Stepper", "Switch", "TAP", "Toast", "passesAA", "contrast"]) {
      expect(n in v2, n).toBe(true);
    }
  });
  it("no hex colour, raw palette token, px font size or px radius in the part files or the style block", () => {
    expect(block.length).toBeGreaterThan(1000);
    for (const f of ["src/v2/controls.tsx", "src/v2/controlsStories.tsx"]) expect(read(pkg, f)).not.toMatch(NOT_TOKENS);
    expect(block.replace(/\/\*[\s\S]*?\*\//g, "")).not.toMatch(NOT_TOKENS);
  });
  it("the block sits before the Explore card block, which stays last", () => {
    expect(start).toBeGreaterThan(0);
    expect(css.indexOf("/* ---------- Explore card (row pui03)")).toBeGreaterThan(start);
  });
});

describe("chip", () => {
  it("chosen is ink fill with light text; a reaction is soft Cobalt; Tilly is Jacaranda soft", () => {
    expect([roleOf(d(".chip.on").background), roleOf(d(".chip.on").color)]).toEqual(["text", "bg"]);
    expect(roleOf(d(".chip.react.on").background)).toBe("primary-soft");
    expect(roleOf(d(".chip.tilly").background)).toBe("accent-soft");
    for (const t of THEMES) expect(passesAA(role(t, "bg"), role(t, "text"))).toBe(true);
  });
  it("md is 34 and sm 30 to look at, and both take taps on 44", () => {
    expect(px(d(".chip").height)).toBe(34);
    expect(px(d(".chip.sm").height)).toBe(30);
    expect(px(d(".chip::after").height)).toBe(44);
  });
  it("is a toggle button with its state, a tick when chosen in a multi-select, a count after the label", () => {
    const onPress = vi.fn();
    render(<><Chip selected check onPress={onPress}>Halal</Chip><Chip check>Vegan</Chip><Chip count={2}>Filters</Chip><Chip disabled onPress={onPress}>Sold out</Chip></>);
    const halal = screen.getByRole("button", { name: "Halal" });
    expect(halal.getAttribute("aria-pressed")).toBe("true");
    expect(halal.className).toBe("chip on");
    expect(halal.querySelectorAll("svg")).toHaveLength(1);
    expect(screen.getByRole("button", { name: "Vegan" }).querySelectorAll("svg")).toHaveLength(0);
    expect(screen.getByRole("button", { name: "Filters, 2" }).querySelector("b")!.textContent).toBe("2");
    fireEvent.click(halal);
    fireEvent.click(screen.getByRole("button", { name: "Sold out" }));
    expect(onPress).toHaveBeenCalledTimes(1);
  });
});

describe("segmented control", () => {
  function Host({ onChange }: { onChange: (v: string) => void }) {
    const [v, setV] = useState<"a" | "b" | "c">("a");
    return <Segmented label="Show" value={v} onChange={(x) => { onChange(x); setV(x); }} options={[{ value: "a", label: "Plans" }, { value: "b", label: "Crews" }, { value: "c", label: "Past" }]} />;
  }
  it("a click or the arrow keys change the tab; only the chosen tab is in the tab order", () => {
    const onChange = vi.fn();
    render(<Host onChange={onChange} />);
    const tab = (n: string) => screen.getByRole("tab", { name: n });
    expect(tab("Plans").getAttribute("aria-selected")).toBe("true");
    expect([tab("Plans").tabIndex, tab("Crews").tabIndex]).toEqual([0, -1]);
    fireEvent.click(tab("Crews"));
    expect(onChange).toHaveBeenLastCalledWith("b");
    fireEvent.keyDown(screen.getByRole("tablist", { name: "Show" }), { key: "ArrowRight" });
    expect(onChange).toHaveBeenLastCalledWith("c");
    fireEvent.keyDown(screen.getByRole("tablist", { name: "Show" }), { key: "ArrowRight" });
    expect(onChange).toHaveBeenLastCalledWith("a");
    fireEvent.keyDown(screen.getByRole("tablist", { name: "Show" }), { key: "ArrowLeft" });
    expect(onChange).toHaveBeenLastCalledWith("c");
  });
  it("the focus moves with the choice (roving tab index), Home and End jump to the ends", () => {
    render(<Host onChange={() => undefined} />);
    const list = screen.getByRole("tablist", { name: "Show" });
    const tab = (n: string) => screen.getByRole("tab", { name: n });
    tab("Plans").focus();
    fireEvent.keyDown(list, { key: "ArrowRight" });
    expect(document.activeElement).toBe(tab("Crews"));
    expect(tab("Crews").getAttribute("aria-selected")).toBe("true");
    expect(tab("Crews").tabIndex).toBe(0);
    fireEvent.keyDown(list, { key: "End" });
    expect(document.activeElement).toBe(tab("Past"));
    fireEvent.keyDown(list, { key: "Home" });
    expect(document.activeElement).toBe(tab("Plans"));
    expect(tab("Plans").getAttribute("aria-selected")).toBe("true");
  });
  it("the thumb is its own role; the segments take taps on 44", () => {
    expect(roleOf(d(".seg > button.on").background)).toBe("seg-thumb");
    expect(px(d(".seg > button::after").height)).toBe(44);
    for (const t of THEMES) expect(passesAA(role(t, "text"), role(t, "seg-thumb"))).toBe(true);
  });
});

describe("field", () => {
  it("the label names the input; the hint describes it; an error is announced, describes it and marks it invalid", () => {
    const { rerender } = render(<Field label="Plan name" hint="Your crew sees this" />);
    const input = screen.getByLabelText("Plan name");
    expect(input.getAttribute("aria-describedby")).toBe(screen.getByText("Your crew sees this").parentElement!.id);
    rerender(<Field label="Plan name" hint="Your crew sees this" error="Give it a name." />);
    expect(screen.getByRole("alert").textContent).toBe("Give it a name.");
    expect(screen.getByLabelText("Plan name").getAttribute("aria-invalid")).toBe("true");
    expect(screen.queryByText("Your crew sees this")).toBeNull();
  });
  it("a hidden label is still the spoken name; multiline is a text area; disabled is disabled", () => {
    render(<><Field label="Search" hideLabel /><Field label="Note" multiline /><Field label="Venue" disabled /></>);
    expect(screen.getByText("Search").className).toContain("sr");
    expect(screen.getByLabelText("Note").tagName).toBe("TEXTAREA");
    expect((screen.getByLabelText("Venue") as HTMLInputElement).disabled).toBe(true);
  });
  it("52 high, a focus ring, and error text that reads on its soft fill", () => {
    expect(px(d(".field").height)).toBe(52);
    expect(d(".field:focus-within")["box-shadow"]).toContain("var(--focus)");
    // Focus wins over the error ring: the rule is more specific than both and comes after the error rule.
    expect(d(".field.err:focus-within")["box-shadow"]).toContain("var(--focus)");
    expect(block.indexOf(".p2 .field.err:focus-within")).toBeGreaterThan(block.indexOf(".p2 .field.err {"));
    expect(roleOf(d(".field.err").background)).toBe("error-soft");
    for (const t of THEMES) {
      expect(passesAA(role(t, "error-text"), mixRole(t, "error-soft"))).toBe(true);
      expect(passesAA(role(t, "text"), mixRole(t, "error-soft"))).toBe(true);
    }
  });
});

describe("switch and stepper", () => {
  it("the switch is a switch with its state; a click flips it; disabled does nothing", () => {
    const onChange = vi.fn();
    const { rerender } = render(<Switch label="Weekend ideas" checked={false} onChange={onChange} />);
    fireEvent.click(screen.getByRole("switch", { name: "Weekend ideas" }));
    expect(onChange).toHaveBeenCalledWith(true);
    rerender(<Switch label="Weekend ideas" checked onChange={onChange} disabled />);
    expect(screen.getByRole("switch", { name: "Weekend ideas" }).getAttribute("aria-checked")).toBe("true");
    fireEvent.click(screen.getByRole("switch", { name: "Weekend ideas" }));
    expect(onChange).toHaveBeenCalledTimes(1);
  });
  it("the switch's description is its accessible description", () => {
    render(<Switch label="Weekend ideas" description="One note a week" checked={false} />);
    const sw = screen.getByRole("switch", { name: "Weekend ideas" });
    expect(document.getElementById(sw.getAttribute("aria-describedby")!)!.textContent).toBe("One note a week");
  });
  it("the switch is 51 by 31, the row 44; off has a 3:1 edge, on is the switch green", () => {
    expect([px(d(".sw").width), px(d(".sw").height), px(d(".sw-row")["min-height"])]).toEqual([51, 31, 44]);
    expect(d(".sw")["box-shadow"]).toContain("var(--control-edge)");
    expect(roleOf(d(".sw.on").background)).toBe("switch-on");
    for (const t of THEMES) expect(passesAA(role(t, "control-edge"), role(t, "surface"), "ui")).toBe(true);
  });
  it("the stepper steps by one and stops at its limits; its buttons take taps on 44", () => {
    function Host() {
      const [v, setV] = useState(3);
      return <Stepper label="Group size" value={v} min={2} max={4} onChange={setV} format={(n) => `${n} people`} />;
    }
    render(<Host />);
    fireEvent.click(screen.getByRole("button", { name: "One more" }));
    expect(screen.getByRole("status").textContent).toBe("4 people");
    expect((screen.getByRole("button", { name: "One more" }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(screen.getByRole("button", { name: "One fewer" }));
    fireEvent.click(screen.getByRole("button", { name: "One fewer" }));
    expect((screen.getByRole("button", { name: "One fewer" }) as HTMLButtonElement).disabled).toBe(true);
    expect(px(d(".stp .b").width) + 2 * 6).toBe(44);
  });
});

describe("notice, error state, offline bar, toast", () => {
  it("every notice tone reads: text on its fill at 4.5:1, its icon at 3:1", () => {
    const tones: Array<[string, string, string]> = [["info", "primary-soft", "primary-text"], ["success", "success-soft", "success-text"], ["warning", "warning-soft", "warning-text"], ["error", "error-soft", "error-text"], ["tilly", "accent-soft", "accent-text"]];
    for (const [tone, bg, ic] of tones) {
      expect(roleOf(d(`.callout.${tone}`).background)).toBe(bg);
      expect(roleOf(d(`.callout.${tone} > svg`).color)).toBe(ic);
      for (const t of THEMES) {
        expect(passesAA(role(t, "text-2"), mixRole(t, bg)), `${tone} ${t}`).toBe(true);
        expect(passesAA(role(t, ic), mixRole(t, bg), "ui"), `${tone} icon ${t}`).toBe(true);
      }
    }
  });
  it("warnings and errors are announced; a notice action is a button", () => {
    const onAction = vi.fn();
    render(<><Notice>Only your crew sees this.</Notice><Notice tone="error" title="Couldn't send" action="Try again" onAction={onAction}>The line didn't answer.</Notice></>);
    expect(screen.getAllByRole("alert")).toHaveLength(1);
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(onAction).toHaveBeenCalledTimes(1);
  });
  it("the error state says the brand copy for a kind and reports which action was tapped", () => {
    const onAction = vi.fn();
    render(<ErrorState kind="booking-failed" onAction={onAction} />);
    expect(screen.getByRole("alert").textContent).toContain(ERROR_COPY["booking-failed"].title);
    expect(screen.getByRole("heading", { level: 3 }).textContent).toBe(ERROR_COPY["booking-failed"].title);
    fireEvent.click(screen.getByRole("button", { name: "Find another" }));
    expect(onAction).toHaveBeenCalledWith(1);
  });
  it("the error state has the amber disc; the offline bar has a 44 Retry", () => {
    expect([roleOf(d(".empty.err .disc").background), roleOf(d(".empty.err .disc").color)]).toEqual(["warning-soft", "warning-text"]);
    const onRetry = vi.fn();
    render(<OfflineBar text="You're offline. Showing what was saved at 6:12pm." onRetry={onRetry} />);
    expect(screen.getByRole("status").textContent).toContain("6:12pm");
    fireEvent.click(screen.getByRole("button", { name: "Retry" }));
    expect(onRetry).toHaveBeenCalledTimes(1);
    expect(px(d(".offline .retry")["min-height"])).toBe(44);
  });
  it("the toast is a polite status, the same dark pill in both themes, readable, with a 44 action", () => {
    const onAction = vi.fn();
    render(<Toast inline action="Undo" onAction={onAction}>Hidden from your suggestions</Toast>);
    expect(screen.getByRole("status").getAttribute("aria-live")).toBe("polite");
    fireEvent.click(screen.getByRole("button", { name: "Undo" }));
    expect(onAction).toHaveBeenCalledTimes(1);
    expect(px(d(".toast .ta")["min-height"])).toBe(44);
    // Dark mode has no shadows, so the dark pill must stand off the dark surfaces (prototype: grey 700).
    for (const s of ["bg", "surface", "surface-2"]) expect(role("dark", "toast")).not.toBe(role("dark", s));
    for (const t of THEMES) {
      expect(passesAA(role(t, "on-toast"), role(t, "toast"))).toBe(true);
      expect(passesAA(role(t, "toast-action"), role(t, "toast"))).toBe(true);
    }
  });
  it("the toast goes after its time; 0 keeps it", () => {
    vi.useFakeTimers();
    try {
      const gone = vi.fn();
      const stays = vi.fn();
      render(<><Toast inline onDismiss={gone} duration={3000}>Saved</Toast><Toast inline onDismiss={stays} duration={0}>Kept</Toast></>);
      act(() => { vi.advanceTimersByTime(3000); });
      expect(gone).toHaveBeenCalledTimes(1);
      act(() => { vi.advanceTimersByTime(60_000); });
      expect(stays).not.toHaveBeenCalled();
    } finally {
      vi.useRealTimers();
    }
  });
  it("a toast with an action stays at least 8 seconds, and a re-rendering parent does not restart the timer", () => {
    vi.useFakeTimers();
    try {
      const gone = vi.fn();
      const { rerender } = render(<Toast inline action="Undo" onDismiss={() => gone()} duration={3000}>Hidden</Toast>);
      for (let i = 0; i < 7; i += 1) {
        act(() => { vi.advanceTimersByTime(1000); });
        rerender(<Toast inline action="Undo" onDismiss={() => gone()} duration={3000}>Hidden</Toast>);
      }
      act(() => { vi.advanceTimersByTime(999); });
      expect(gone).not.toHaveBeenCalled();
      act(() => { vi.advanceTimersByTime(1); });
      expect(gone).toHaveBeenCalledTimes(1);
    } finally {
      vi.useRealTimers();
    }
  });
});

describe("step bar and tags", () => {
  it("each step says its number, name and state; now is marked the current step", () => {
    render(<StepBar current={2} steps={PLAN_STEPS_FULL} locked={[4]} />);
    const items = screen.getAllByRole("listitem");
    expect(items.map((li) => li.getAttribute("aria-label"))).toEqual([
      "Step 1 of 5: Time, done", "Step 2 of 5: Suggest, done", "Step 3 of 5: Vote, current step", "Step 4 of 5: Decided, to come", "Step 5 of 5: Book, locked",
    ]);
    expect(items[2]!.getAttribute("aria-current")).toBe("step");
  });
  it("the now dot is Cobalt in both themes; done is green with a readable tick", () => {
    expect(roleOf(d(".steps .s.now .d").background)).toBe("primary-fill");
    expect(role("light", "primary-fill")).toBe(role("dark", "primary-fill"));
    for (const t of THEMES) expect(passesAA(role(t, "on-status"), role(t, "success"), "ui")).toBe(true);
  });
  it("pri is Cobalt soft and warning is amber text on its soft fill, both readable", () => {
    render(<><Tag kind="pri">New</Tag><Tag kind="warning">Unconfirmed</Tag></>);
    expect(screen.getByText("New").className).toBe("tag pri");
    expect(screen.getByText("Unconfirmed").className).toBe("tag warning");
    expect([roleOf(d(".tag.warning").background), roleOf(d(".tag.warning").color)]).toEqual(["warning-soft", "warning-text"]);
    for (const t of THEMES) {
      expect(passesAA(role(t, "primary-text"), role(t, "primary-soft"))).toBe(true);
      expect(passesAA(role(t, "warning-text"), mixRole(t, "warning-soft"))).toBe(true);
    }
  });
});
