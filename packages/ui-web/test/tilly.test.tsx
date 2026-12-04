// Tilly panel (row pui06): the side panel at desktop width, the kit sheet at phone width.
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { useRef, useState, type ReactNode } from "react";
import {
  TILLY_MAX_PROMPTS, TILLY_PANEL_MIN_WIDTH, TILLY_PANEL_WIDTH, ThemeProvider, TillyLayout, TillyLine, TillyMark, TillyPanel, isTypingTarget, tokens,
  useTillyLayout, useTillyShortcut, type TillyLayoutMode, type TillyPanelProps, type TillyState,
} from "../src/v2";
import { StoryFrame, TILLY_STORY_PROMPTS, stories } from "../src/v2/stories";
import { passesAA } from "../src/a11y/contrast";

const pkg = resolve(import.meta.dirname, "..");
const css = readFileSync(resolve(pkg, "src/v2/v2.css"), "utf8");
const source = readFileSync(resolve(pkg, "src/v2/tilly.tsx"), "utf8");
/** The rules this row added to the kit stylesheet. */
const block = css.slice(css.indexOf("/* ---------- Tilly panel (pui06)"), css.indexOf("/* ---------- end Tilly panel"));
/** Every one-line rule in the block: selector and declarations. */
const rules = block.split("\n").map((l) => /^\s*([^@/}\s][^{]*)\{([^}]*)\}\s*$/.exec(l)).filter((m) => m !== null).map((m) => ({ selector: m[1]!.trim(), body: m[2]!.trim() }));
const rule = (selector: string) => rules.filter((r) => r.selector.split(",").map((x) => x.trim()).includes(selector)).map((r) => r.body).join(" ");
const px = (body: string, prop: string) => Number(new RegExp(`(?:^|[;\\s])${prop}:\\s*(-?\\d+)px`).exec(body)?.[1] ?? NaN);

const LAYOUTS = ["panel", "sheet"] as const;
const PLACE = "Lantern House";
const noop = () => undefined;

function Panel(props: Partial<TillyPanelProps> & { layout: TillyLayoutMode }) {
  return (
    <ThemeProvider theme="light">
      <TillyPanel open onClose={noop} value="" onChange={noop} onSend={noop} inline {...props} />
    </ThemeProvider>
  );
}

/** A page with an opener button, the "/" shortcut and the panel. */
function Host({ layout, withRef, children, ...props }: Partial<TillyPanelProps> & { layout: TillyLayoutMode; withRef?: boolean; children?: ReactNode }) {
  const [open, setOpen] = useState(false);
  const [value, setValue] = useState("");
  const other = useRef<HTMLButtonElement>(null);
  useTillyShortcut(() => setOpen(true));
  return (
    <ThemeProvider theme="light">
      <TillyLayout panel={<TillyPanel open={open} onClose={() => setOpen(false)} value={value} onChange={setValue} onSend={noop} layout={layout} inline returnFocusRef={withRef ? other : undefined} {...props}>{children}</TillyPanel>}>
        <button type="button" onClick={() => setOpen(true)}>Ask Tilly</button>
        <button type="button" ref={other}>Other</button>
      </TillyLayout>
    </ThemeProvider>
  );
}

/** The panel's box: the side panel, or the sheet's dialog. */
const box = (layout: "panel" | "sheet") => (layout === "panel" ? screen.getByRole("complementary", { name: "Tilly" }) : screen.getByRole("dialog", { name: "Tilly" }));
const field = () => screen.getByLabelText("Ask Tilly") as HTMLInputElement;
const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';
const tabStops = (root: HTMLElement) => [...root.querySelectorAll<HTMLElement>(FOCUSABLE)];
const nameOf = (el: Element) => (el.getAttribute("aria-label") ?? el.textContent ?? "").trim();

describe("Tilly panel: exports", () => {
  it("the panel and its parts come from @tonightly/ui-web/v2", () => {
    for (const part of [TillyPanel, TillyLayout, TillyMark, TillyLine, useTillyShortcut, useTillyLayout, isTypingTarget]) expect(typeof part).toBe("function");
    expect(TILLY_PANEL_WIDTH).toBe(400);
    expect(TILLY_MAX_PROMPTS).toBe(3);
    const states: TillyState[] = ["idle", "typing", "listening", "offline"];
    expect(states).toHaveLength(4);
  });
});

describe("Tilly panel: stories", () => {
  const STATES = ["closed", "context", "no-context", "tray", "typing", "listening", "no-voice", "offline"];

  it("has every state as the panel (1440) and as the sheet (390); the snapshot test renders each in light and dark", () => {
    const ids = stories.filter((s) => s.component === "TillyPanel").map((s) => s.id);
    expect(ids).toEqual([1440, 390].flatMap((w) => STATES.map((s) => `TillyPanel-${w}-${s}`)));
  });

  it("1440 stories show the side panel, 390 stories the sheet, closed stories neither", () => {
    for (const story of stories.filter((s) => s.component === "TillyPanel")) {
      const { container, unmount } = render(<StoryFrame story={story} theme="dark" />);
      const closed = story.state.endsWith("-closed");
      expect({ id: story.id, panel: !!container.querySelector("aside.tl-panel") }).toEqual({ id: story.id, panel: !closed && story.state.startsWith("1440-") });
      expect({ id: story.id, sheet: !!container.querySelector('[role="dialog"]') }).toEqual({ id: story.id, sheet: !closed && story.state.startsWith("390-") });
      unmount();
    }
  });
});

describe('Tilly panel: the "/" shortcut', () => {
  function Shortcut({ onOpen, enabled }: { onOpen: () => void; enabled?: boolean }) {
    useTillyShortcut(onOpen, enabled);
    return (
      <div>
        <input aria-label="Search" />
        <textarea aria-label="Note" />
        <div contentEditable suppressContentEditableWarning data-testid="rich"><span data-testid="rich-child">text</span></div>
        <button type="button">A button</button>
      </div>
    );
  }

  it('"/" on the page opens it', () => {
    const onOpen = vi.fn();
    render(<Shortcut onOpen={onOpen} />);
    fireEvent.keyDown(document, { key: "/" });
    expect(onOpen).toHaveBeenCalledTimes(1);
    fireEvent.keyDown(screen.getByRole("button", { name: "A button" }), { key: "/" });
    expect(onOpen).toHaveBeenCalledTimes(2);
  });

  it('"/" is swallowed, so it is not typed into the composer once focus moves there', () => {
    render(<Shortcut onOpen={noop} />);
    expect(fireEvent.keyDown(document, { key: "/" })).toBe(false);
  });

  it('"/" typed in an input does not open it', () => {
    const onOpen = vi.fn();
    render(<Shortcut onOpen={onOpen} />);
    expect(fireEvent.keyDown(screen.getByLabelText("Search"), { key: "/" })).toBe(true);
    expect(onOpen).not.toHaveBeenCalled();
  });

  it('"/" typed in a textarea does not open it', () => {
    const onOpen = vi.fn();
    render(<Shortcut onOpen={onOpen} />);
    fireEvent.keyDown(screen.getByLabelText("Note"), { key: "/" });
    expect(onOpen).not.toHaveBeenCalled();
  });

  it('"/" typed in an editable element, or inside one, does not open it', () => {
    const onOpen = vi.fn();
    render(<Shortcut onOpen={onOpen} />);
    fireEvent.keyDown(screen.getByTestId("rich"), { key: "/" });
    fireEvent.keyDown(screen.getByTestId("rich-child"), { key: "/" });
    expect(onOpen).not.toHaveBeenCalled();
    expect(isTypingTarget(screen.getByTestId("rich-child"))).toBe(true);
    expect(isTypingTarget(screen.getByRole("button", { name: "A button" }))).toBe(false);
  });

  it('"/" from the page does not open it while focus is in a field', () => {
    const onOpen = vi.fn();
    render(<Shortcut onOpen={onOpen} />);
    screen.getByLabelText("Search").focus();
    fireEvent.keyDown(document, { key: "/" });
    expect(onOpen).not.toHaveBeenCalled();
  });

  for (const mod of ["ctrlKey", "altKey", "metaKey"] as const) {
    it(`"/" with ${mod} held does not open it`, () => {
      const onOpen = vi.fn();
      render(<Shortcut onOpen={onOpen} />);
      expect(fireEvent.keyDown(document, { key: "/", [mod]: true })).toBe(true);
      expect(onOpen).not.toHaveBeenCalled();
    });
  }

  it("other keys do nothing, and it can be switched off", () => {
    const onOpen = vi.fn();
    const { rerender } = render(<Shortcut onOpen={onOpen} />);
    fireEvent.keyDown(document, { key: "a" });
    fireEvent.keyDown(document, { key: "?" });
    rerender(<Shortcut onOpen={onOpen} enabled={false} />);
    fireEvent.keyDown(document, { key: "/" });
    expect(onOpen).not.toHaveBeenCalled();
  });

  it('"/" opens the panel through the hook, and while open "/" on a button moves focus to the composer', () => {
    render(<Host layout="panel" context={PLACE} />);
    expect(screen.queryByRole("complementary")).toBeNull();
    fireEvent.keyDown(document, { key: "/" });
    const panel = box("panel");
    expect(document.activeElement).toBe(field());
    const close = within(panel).getByRole("button", { name: "Close" });
    close.focus();
    expect(fireEvent.keyDown(close, { key: "/" })).toBe(false);
    expect(document.activeElement).toBe(field());
  });
});

describe("Tilly panel: focus and keys", () => {
  for (const layout of LAYOUTS) {
    it(`${layout}: opening moves focus to the composer field`, () => {
      render(<Host layout={layout} context={PLACE} prompts={TILLY_STORY_PROMPTS} />);
      const opener = screen.getByRole("button", { name: "Ask Tilly" });
      opener.focus();
      fireEvent.click(opener);
      expect(box(layout).contains(field())).toBe(true);
      expect(document.activeElement).toBe(field());
    });

    it(`${layout}: Esc closes it and focus goes back to the element that opened it`, () => {
      render(<Host layout={layout} context={PLACE} />);
      const opener = screen.getByRole("button", { name: "Ask Tilly" });
      opener.focus();
      fireEvent.click(opener);
      expect(document.activeElement).toBe(field());
      fireEvent.keyDown(document, { key: "Escape" });
      expect(screen.queryByLabelText("Ask Tilly")).toBeNull();
      expect(document.activeElement).toBe(opener);
    });

    it(`${layout}: Esc and the close button each call onClose once`, () => {
      const onClose = vi.fn();
      render(<Panel layout={layout} onClose={onClose} />);
      fireEvent.keyDown(document, { key: "Escape" });
      expect(onClose).toHaveBeenCalledTimes(1);
      fireEvent.click(within(box(layout)).getByRole("button", { name: "Close" }));
      expect(onClose).toHaveBeenCalledTimes(2);
    });

    it(`${layout}: the close button gives focus back too, or to returnFocusRef when the page passes one`, () => {
      const first = render(<Host layout={layout} />);
      const opener = screen.getByRole("button", { name: "Ask Tilly" });
      opener.focus();
      fireEvent.click(opener);
      fireEvent.click(within(box(layout)).getByRole("button", { name: "Close" }));
      expect(document.activeElement).toBe(opener);
      first.unmount();
      render(<Host layout={layout} withRef />);
      fireEvent.click(screen.getByRole("button", { name: "Ask Tilly" }));
      fireEvent.keyDown(document, { key: "Escape" });
      expect(document.activeElement).toBe(screen.getByRole("button", { name: "Other" }));
    });

    it(`${layout}: Tab order is close, context ×, prompts, field, mic, photo, send`, () => {
      render(<Panel layout={layout} context={PLACE} onClearContext={noop} prompts={TILLY_STORY_PROMPTS} onPrompt={noop} value="Hello" onMic={noop} onPhoto={noop} />);
      const stops = tabStops(box(layout));
      expect(stops.map(nameOf)).toEqual(["Close", `Remove ${PLACE}. Ask about anything instead`, ...TILLY_STORY_PROMPTS, "Ask Tilly", "Ask by voice", "Add a photo", "Send"]);
      // Nothing jumps the queue with a positive tabindex.
      expect(stops.every((el) => el.tabIndex === 0)).toBe(true);
    });

    it(`${layout}: Tab from the last control goes to the first, Shift+Tab from the first to the last; in between it is left alone`, () => {
      render(<Panel layout={layout} context={PLACE} onClearContext={noop} prompts={TILLY_STORY_PROMPTS} value="Hello" onMic={noop} onPhoto={noop} />);
      const stops = tabStops(box(layout));
      const first = stops[0]!;
      const last = stops[stops.length - 1]!;
      expect(nameOf(first)).toBe("Close");
      expect(nameOf(last)).toBe("Send");
      last.focus();
      expect(fireEvent.keyDown(last, { key: "Tab" })).toBe(false);
      expect(document.activeElement).toBe(first);
      expect(fireEvent.keyDown(first, { key: "Tab", shiftKey: true })).toBe(false);
      expect(document.activeElement).toBe(last);
      field().focus();
      expect(fireEvent.keyDown(field(), { key: "Tab" })).toBe(true);
      expect(fireEvent.keyDown(field(), { key: "Tab", shiftKey: true })).toBe(true);
      expect(document.activeElement).toBe(field());
    });

    it(`${layout}: Tab pressed outside the open panel comes back into it`, () => {
      render(<Host layout={layout} context={PLACE} />);
      const opener = screen.getByRole("button", { name: "Ask Tilly" });
      fireEvent.click(opener);
      const stops = tabStops(box(layout));
      opener.focus();
      fireEvent.keyDown(opener, { key: "Tab" });
      expect(document.activeElement).toBe(stops[0]);
      opener.focus();
      fireEvent.keyDown(opener, { key: "Tab", shiftKey: true });
      expect(document.activeElement).toBe(stops[stops.length - 1]);
    });

    it(`${layout}: typing keeps focus in the field when the page re-renders`, () => {
      render(<Host layout={layout} />);
      fireEvent.click(screen.getByRole("button", { name: "Ask Tilly" }));
      fireEvent.change(field(), { target: { value: "a" } });
      fireEvent.change(field(), { target: { value: "ab" } });
      expect(field().value).toBe("ab");
      expect(document.activeElement).toBe(field());
    });

    it(`${layout}: offline, focus goes to the close button, not to the disabled field, and still comes back on close`, () => {
      render(<Host layout={layout} state="offline" />);
      const opener = screen.getByRole("button", { name: "Ask Tilly" });
      opener.focus();
      fireEvent.click(opener);
      expect(document.activeElement).toBe(within(box(layout)).getByRole("button", { name: "Close" }));
      fireEvent.keyDown(document, { key: "Escape" });
      expect(document.activeElement).toBe(opener);
    });

    it(`${layout}: renders nothing when closed`, () => {
      const { container } = render(<Panel layout={layout} open={false} />);
      expect(container.querySelector(".p2")!.innerHTML).toBe("");
    });
  }
});

describe("Tilly panel: beside a page that stays in use (panel mode)", () => {
  /** The panel plus a page search field and a page modal that can be opened over it. */
  function Beside({ onClose, withModal }: { onClose: () => void; withModal?: boolean }) {
    return (
      <ThemeProvider theme="light">
        <input aria-label="Page search" />
        {withModal ? (
          <div role="dialog" aria-modal="true" aria-label="Page dialog"><button type="button">Page button</button></div>
        ) : null}
        <TillyPanel open onClose={onClose} value="" onChange={noop} onSend={noop} layout="panel" />
      </ThemeProvider>
    );
  }

  it("Esc in a page field does not close it; Esc in the panel or on the page body does", () => {
    const onClose = vi.fn();
    render(<Beside onClose={onClose} />);
    fireEvent.keyDown(screen.getByLabelText("Page search"), { key: "Escape" });
    expect(onClose).not.toHaveBeenCalled();
    fireEvent.keyDown(document.body, { key: "Escape" });
    expect(onClose).toHaveBeenCalledTimes(1);
    fireEvent.keyDown(field(), { key: "Escape" });
    expect(onClose).toHaveBeenCalledTimes(2);
  });

  it("while a page modal is open, Esc, Tab and / are left to it", () => {
    const onClose = vi.fn();
    render(<Beside onClose={onClose} withModal />);
    const inModal = screen.getByRole("button", { name: "Page button" });
    inModal.focus();
    fireEvent.keyDown(inModal, { key: "Escape" });
    expect(onClose).not.toHaveBeenCalled();
    const tab = new KeyboardEvent("keydown", { key: "Tab", bubbles: true, cancelable: true });
    inModal.dispatchEvent(tab);
    expect(tab.defaultPrevented).toBe(false);
    expect(document.activeElement).toBe(inModal);
    field().blur();
    const slash = new KeyboardEvent("keydown", { key: "/", bubbles: true, cancelable: true });
    inModal.dispatchEvent(slash);
    expect(slash.defaultPrevented).toBe(false);
    expect(document.activeElement).not.toBe(field());
  });

  it("the / shortcut does not open Tilly while a page modal is open", () => {
    function S({ onOpen }: { onOpen: () => void }) {
      useTillyShortcut(onOpen);
      return <div role="dialog" aria-modal="true" aria-label="Page dialog"><button type="button">Page button</button></div>;
    }
    const onOpen = vi.fn();
    render(<S onOpen={onOpen} />);
    fireEvent.keyDown(screen.getByRole("button", { name: "Page button" }), { key: "/" });
    expect(onOpen).not.toHaveBeenCalled();
  });
});

describe("Tilly panel: focus stays when a focused control goes away or is disabled", () => {
  function Live({ layout, ...props }: Partial<TillyPanelProps> & { layout: TillyLayoutMode }) {
    const [value, setValue] = useState("");
    const [context, setContext] = useState<string | null>("Friday dinner");
    return (
      <ThemeProvider theme="light">
        <TillyPanel open onClose={noop} layout={layout} inline value={value} onChange={setValue} context={context}
          onClearContext={() => setContext(null)} onSend={() => setValue("")} {...props} />
      </ThemeProvider>
    );
  }

  for (const layout of LAYOUTS) {
    it(`${layout}: after the chip's × removes the chip, focus is in the field`, () => {
      render(<Live layout={layout} />);
      const x = screen.getByRole("button", { name: /^Remove Friday dinner/ });
      x.focus();
      fireEvent.click(x);
      expect(screen.queryByText("About Friday dinner")).toBeNull();
      expect(document.activeElement).toBe(field());
    });

    it(`${layout}: after send clears the text and send is disabled, focus is in the field`, () => {
      render(<Live layout={layout} />);
      fireEvent.change(field(), { target: { value: "a table for four" } });
      const send = screen.getByRole("button", { name: "Send" });
      send.focus();
      fireEvent.click(send);
      expect((send as HTMLButtonElement).disabled).toBe(true);
      expect(document.activeElement).toBe(field());
    });

    it(`${layout}: going offline while a control has focus moves focus to the close button`, () => {
      const { rerender } = render(<Live layout={layout} state="idle" />);
      field().focus();
      rerender(<Live layout={layout} state="offline" />);
      expect(document.activeElement).toBe(within(box(layout)).getByRole("button", { name: "Close" }));
    });

    it(`${layout}: a click outside that leaves focus on the page is left alone`, () => {
      render(<><button type="button">Elsewhere</button><Live layout={layout} /></>);
      field().focus();
      screen.getByRole("button", { name: "Elsewhere" }).focus();
      fireEvent.change(field(), { target: { value: "x" } });
      expect(document.activeElement).toBe(screen.getByRole("button", { name: "Elsewhere" }));
    });
  }
});

describe("Tilly panel: layout", () => {
  it("at desktop width the page and the panel sit in one row, the panel is 400 wide and nothing covers the page", () => {
    const { container } = render(<ThemeProvider theme="light"><TillyLayout panel={<TillyPanel open layout="panel" onClose={noop} value="" onChange={noop} onSend={noop} />}><p>Page</p></TillyLayout></ThemeProvider>);
    const row = container.querySelector(".tl-layout")!;
    expect([...row.children].map((c) => c.className)).toEqual(["tl-page", "tl-panel"]);
    expect(row.children[0]!.textContent).toBe("Page");
    // No scrim, no modal: the page stays in use beside the panel.
    expect(container.querySelector(".scrim-btn, .sheet-wrap, [aria-modal], [role=dialog]")).toBeNull();
    const panel = screen.getByRole("complementary", { name: "Tilly" });
    expect(panel.tagName).toBe("ASIDE");
    expect(within(panel).getByRole("heading", { name: "Tilly" })).toBeTruthy();

    expect(rule(".p2 .tl-layout")).toMatch(/display: flex/);
    expect(rule(".p2 .tl-page")).toMatch(/flex: 1 1 0/);
    expect(rule(".p2 .tl-page")).toMatch(/min-width: 0/);
    const panelRule = rule(".p2 .tl-panel");
    expect(px(panelRule, "width")).toBe(TILLY_PANEL_WIDTH);
    expect(panelRule).toMatch(/flex: none/);
    expect(panelRule).toMatch(/position: sticky/);
    // In the flow, not laid over the content.
    expect(block).not.toMatch(/position:\s*fixed/);
    // The only absolute boxes are the invisible tap-area pads inside two small buttons.
    expect(rules.filter((r) => /position:\s*absolute/.test(r.body)).map((r) => r.selector)).toEqual([".p2 .tl-x::after", ".p2 .sheet .sheet-h .gb.sm::after, .p2 .tl-head .gb.sm::after"]);
    expect(block).not.toMatch(/var\(--dim\)/);
  });

  it("the layout takes the height of a top nav and of a preview box", () => {
    const { container } = render(<TillyLayout top={64} height={720}><p>Page</p></TillyLayout>);
    const row = container.querySelector<HTMLElement>(".tl-layout")!;
    expect(row.style.getPropertyValue("--tl-top")).toBe("64px");
    expect(row.style.getPropertyValue("--tl-vh")).toBe("720px");
    expect(rule(".p2 .tl-panel")).toMatch(/top: var\(--tl-top, 0px\)/);
  });

  it("at phone width it is the kit's sheet: a modal dialog named Tilly, medium height, with the same parts", () => {
    const { container } = render(<Panel layout="sheet" context={PLACE} prompts={TILLY_STORY_PROMPTS} onMic={noop} onPhoto={noop} />);
    const dialog = screen.getByRole("dialog", { name: "Tilly" });
    expect(dialog.getAttribute("aria-modal")).toBe("true");
    expect(dialog.className).toBe("sheet medium");
    expect(dialog.querySelector(".grab")).toBeTruthy();
    expect(within(dialog).getByRole("heading", { name: "Tilly" })).toBeTruthy();
    expect(within(dialog).getByRole("button", { name: "Close" })).toBeTruthy();
    expect(within(dialog).getByText(`About ${PLACE}`)).toBeTruthy();
    expect(within(dialog).getAllByRole("button").map(nameOf)).toEqual(["Close", `Remove ${PLACE}. Ask about anything instead`, ...TILLY_STORY_PROMPTS, "Ask by voice", "Add a photo", "Send"]);
    expect(container.querySelector("aside")).toBeNull();
    expect(container.querySelector(".sheet-wrap")).toBeTruthy();
  });

  describe('"auto" picks by window width', () => {
    const real = window.matchMedia;
    afterEach(() => {
      window.matchMedia = real;
    });
    const media = (wide: boolean) => {
      window.matchMedia = ((query: string) => ({ matches: wide && query === `(min-width: ${TILLY_PANEL_MIN_WIDTH}px)`, media: query, addEventListener: noop, removeEventListener: noop })) as unknown as typeof window.matchMedia;
    };

    it("a wide window gets the side panel", () => {
      media(true);
      render(<Panel layout="auto" />);
      expect(screen.getByRole("complementary", { name: "Tilly" })).toBeTruthy();
      expect(screen.queryByRole("dialog")).toBeNull();
    });

    it("a narrow window gets the sheet", () => {
      media(false);
      render(<Panel layout="auto" />);
      expect(screen.getByRole("dialog", { name: "Tilly" })).toBeTruthy();
      expect(screen.queryByRole("complementary")).toBeNull();
    });

    it("the switch is at the consumer layout's 900", () => {
      expect(TILLY_PANEL_MIN_WIDTH).toBe(900);
    });
  });
});

describe("Tilly panel: context chip", () => {
  for (const layout of LAYOUTS) {
    it(`${layout}: reads "About <label>" and its × calls onClearContext`, () => {
      const onClearContext = vi.fn();
      const onSend = vi.fn();
      render(<Panel layout={layout} context="Friday dinner" onClearContext={onClearContext} onSend={onSend} />);
      expect(screen.getByText("About Friday dinner")).toBeTruthy();
      fireEvent.click(screen.getByRole("button", { name: "Remove Friday dinner. Ask about anything instead" }));
      expect(onClearContext).toHaveBeenCalledTimes(1);
      expect(onSend).not.toHaveBeenCalled();
    });

    it(`${layout}: with no context no chip shows`, () => {
      for (const context of [undefined, null, ""]) {
        const { container, unmount } = render(<Panel layout={layout} context={context} />);
        expect(container.querySelector(".tl-chip")).toBeNull();
        expect(screen.queryByText(/^About /)).toBeNull();
        expect(screen.queryByRole("button", { name: /^Remove / })).toBeNull();
        expect(screen.getByText("Ask about anything")).toBeTruthy();
        unmount();
      }
    });
  }
});

describe("Tilly panel: prompts", () => {
  for (const layout of LAYOUTS) {
    it(`${layout}: shows at most 3; a tap calls onPrompt with that text and sends nothing else`, () => {
      const onPrompt = vi.fn(), onSend = vi.fn(), onChange = vi.fn(), onClose = vi.fn();
      render(<Panel layout={layout} prompts={[...TILLY_STORY_PROMPTS, "A fourth prompt", "A fifth prompt"]} onPrompt={onPrompt} onSend={onSend} onChange={onChange} onClose={onClose} />);
      const tray = screen.getByRole("group", { name: "Suggested questions" });
      expect(within(tray).getAllByRole("button").map(nameOf)).toEqual(TILLY_STORY_PROMPTS);
      expect(screen.queryByText("A fourth prompt")).toBeNull();
      fireEvent.click(within(tray).getByRole("button", { name: "What's near it for after?" }));
      expect(onPrompt).toHaveBeenCalledTimes(1);
      expect(onPrompt).toHaveBeenCalledWith("What's near it for after?");
      expect(onSend).not.toHaveBeenCalled();
      expect(onChange).not.toHaveBeenCalled();
      expect(onClose).not.toHaveBeenCalled();
    });

    it(`${layout}: with no prompts there is no tray; opening the panel sends nothing`, () => {
      const onPrompt = vi.fn(), onSend = vi.fn();
      render(<Panel layout={layout} prompts={[]} onPrompt={onPrompt} onSend={onSend} />);
      expect(screen.queryByRole("group", { name: "Suggested questions" })).toBeNull();
      expect(onPrompt).not.toHaveBeenCalled();
      expect(onSend).not.toHaveBeenCalled();
    });
  }
});

describe("Tilly panel: composer", () => {
  function Typing({ layout, onSend, ...props }: Partial<TillyPanelProps> & { layout: TillyLayoutMode }) {
    const [value, setValue] = useState("");
    return <Panel layout={layout} value={value} onChange={setValue} onSend={onSend} {...props} />;
  }

  for (const layout of LAYOUTS) {
    it(`${layout}: no onMic, no mic button; no onPhoto, no photo button`, () => {
      render(<Panel layout={layout} />);
      expect(screen.queryByRole("button", { name: "Ask by voice" })).toBeNull();
      expect(screen.queryByRole("button", { name: "Add a photo" })).toBeNull();
      expect(within(box(layout)).getAllByRole("button").map(nameOf)).toEqual(["Close", "Send"]);
    });

    it(`${layout}: with onMic and onPhoto each button has a label and calls its handler, and nothing is sent`, () => {
      const onMic = vi.fn(), onPhoto = vi.fn(), onSend = vi.fn();
      render(<Panel layout={layout} onMic={onMic} onPhoto={onPhoto} onSend={onSend} />);
      fireEvent.click(screen.getByRole("button", { name: "Ask by voice" }));
      fireEvent.click(screen.getByRole("button", { name: "Add a photo" }));
      expect(onMic).toHaveBeenCalledTimes(1);
      expect(onPhoto).toHaveBeenCalledTimes(1);
      expect(onSend).not.toHaveBeenCalled();
    });

    it(`${layout}: only one of the two shows when only one handler is given`, () => {
      const { unmount } = render(<Panel layout={layout} onPhoto={noop} />);
      expect(screen.queryByRole("button", { name: "Ask by voice" })).toBeNull();
      expect(screen.getByRole("button", { name: "Add a photo" })).toBeTruthy();
      unmount();
      render(<Panel layout={layout} onMic={noop} />);
      expect(screen.getByRole("button", { name: "Ask by voice" })).toBeTruthy();
      expect(screen.queryByRole("button", { name: "Add a photo" })).toBeNull();
    });

    it(`${layout}: the field has a label; send is disabled on an empty field and on spaces only`, () => {
      const onSend = vi.fn();
      render(<Typing layout={layout} onSend={onSend} />);
      const send = screen.getByRole("button", { name: "Send" }) as HTMLButtonElement;
      expect(field().tagName).toBe("INPUT");
      expect(send.disabled).toBe(true);
      fireEvent.change(field(), { target: { value: "   " } });
      expect(send.disabled).toBe(true);
      fireEvent.submit(field().closest("form")!);
      expect(onSend).not.toHaveBeenCalled();
    });

    it(`${layout}: send and Enter call onSend with the trimmed text`, () => {
      const onSend = vi.fn();
      render(<Typing layout={layout} onSend={onSend} />);
      fireEvent.change(field(), { target: { value: "  Is it good for six?  " } });
      const send = screen.getByRole("button", { name: "Send" }) as HTMLButtonElement;
      expect(send.disabled).toBe(false);
      expect(send.type).toBe("submit");
      fireEvent.click(send);
      fireEvent.submit(field().closest("form")!);
      expect(onSend.mock.calls).toEqual([["Is it good for six?"], ["Is it good for six?"]]);
    });

    it(`${layout}: a pasted link stays in the field as text: no fetch, no preview, nothing sent`, () => {
      const onSend = vi.fn(), onPhoto = vi.fn();
      const fetchSpy = vi.fn();
      vi.stubGlobal("fetch", fetchSpy);
      render(<Typing layout={layout} onSend={onSend} onPhoto={onPhoto} />);
      const link = "https://example.com/places/lantern-house?ref=share";
      // The paste is left to the browser (not cancelled), which puts the text in the field.
      expect(fireEvent.paste(field(), { clipboardData: { getData: () => link } })).toBe(true);
      fireEvent.change(field(), { target: { value: link } });
      expect(field().value).toBe(link);
      expect(box(layout).querySelector("a, img, iframe")).toBeNull();
      expect(fetchSpy).not.toHaveBeenCalled();
      expect(onSend).not.toHaveBeenCalled();
      expect(onPhoto).not.toHaveBeenCalled();
      expect((screen.getByRole("button", { name: "Send" }) as HTMLButtonElement).disabled).toBe(false);
      vi.unstubAllGlobals();
    });

    it(`${layout}: offline, the field, send, mic, photo and prompts are disabled and it says "You're offline"`, () => {
      const onSend = vi.fn(), onPrompt = vi.fn();
      render(<Panel layout={layout} state="offline" value="Book for Friday" onSend={onSend} onMic={noop} onPhoto={noop} prompts={TILLY_STORY_PROMPTS} onPrompt={onPrompt} context={PLACE} onClearContext={noop} />);
      expect(field().disabled).toBe(true);
      for (const name of ["Send", "Ask by voice", "Add a photo", ...TILLY_STORY_PROMPTS]) {
        expect({ name, disabled: (screen.getByRole("button", { name }) as HTMLButtonElement).disabled }).toEqual({ name, disabled: true });
      }
      expect(screen.getByRole("status").textContent).toBe("You're offline");
      fireEvent.submit(field().closest("form")!);
      fireEvent.click(screen.getByRole("button", { name: TILLY_STORY_PROMPTS[0]! }));
      expect(onSend).not.toHaveBeenCalled();
      expect(onPrompt).not.toHaveBeenCalled();
      // Closing and clearing the context still work.
      expect(tabStops(box(layout)).map(nameOf)).toEqual(["Close", `Remove ${PLACE}. Ask about anything instead`]);
    });

    it(`${layout}: listening marks the mic as pressed and says so; idle and typing do not`, () => {
      const { rerender } = render(<Panel layout={layout} state="listening" onMic={noop} />);
      expect(screen.getByRole("button", { name: "Ask by voice" }).getAttribute("aria-pressed")).toBe("true");
      expect(screen.getByRole("status").textContent).toBe("Listening…");
      for (const state of ["idle", "typing"] as const) {
        rerender(<Panel layout={layout} state={state} onMic={noop} />);
        expect(screen.getByRole("button", { name: "Ask by voice" }).getAttribute("aria-pressed")).toBe("false");
        expect(screen.queryByRole("status")).toBeNull();
      }
    });

    it(`${layout}: answers show in the answers area`, () => {
      render(<Panel layout={layout}><TillyLine>Tilly is looking</TillyLine></Panel>);
      expect(within(screen.getByRole("log", { name: "Tilly's answers" })).getByText("Tilly is looking")).toBeTruthy();
    });
  }
});

describe("Tilly panel: kit tokens only", () => {
  it("the rules were found", () => {
    expect(block.length).toBeGreaterThan(1000);
    expect(rules.length).toBeGreaterThan(30);
    expect(rules.every((r) => r.selector.split(",").every((sel) => sel.trim().startsWith(".p2 ")))).toBe(true);
  });

  it("no hex colour, raw palette token, px font size or px radius in tilly.tsx or in the rules added to v2.css", () => {
    for (const [name, text] of [["v2.css", block], ["tilly.tsx", source]] as const) {
      expect({ name, hex: text.match(/#[0-9a-fA-F]{3,8}(?![0-9a-zA-Z])/g) ?? [] }).toEqual({ name, hex: [] });
      expect({ name, palette: text.match(/--color-[a-z0-9-]+/g) ?? [] }).toEqual({ name, palette: [] });
      expect({ name, colour: text.match(/\b(?:rgba?|hsla?)\(/g) ?? [] }).toEqual({ name, colour: [] });
      expect({ name, fontPx: text.match(/font(?:-size)?\s*:[^;}]*\d+px/g) ?? [] }).toEqual({ name, fontPx: [] });
      expect({ name, radiusPx: text.match(/border[a-z-]*-radius\s*:[^;}]*\d+px/g) ?? [] }).toEqual({ name, radiusPx: [] });
    }
    expect(source).not.toMatch(/fontSize|borderRadius|lineHeight/);
    // Text sizes come from the kit's type classes; corners from the radius variables or a circle.
    expect(rules.filter((r) => /(?:^|[;\s])font(?:-size)?:/.test(r.body))).toEqual([]);
    const radii = rules.flatMap((r) => [...r.body.matchAll(/border-radius:\s*([^;]+)/g)].map((m) => m[1]!.trim()));
    expect([...new Set(radii)].sort()).toEqual(["50%", "var(--radius-pill)"]);
  });

  it("uses kit parts for its text, icons, close button and sheet", () => {
    expect(source).toMatch(/import \{ GlassButton, Icon, Text \} from "\.\/base"/);
    expect(source).toMatch(/import \{ Sheet \} from "\.\/structure"/);
    for (const story of stories.filter((s) => s.component === "TillyPanel" && !s.state.endsWith("-closed"))) {
      const { container, unmount } = render(<StoryFrame story={story} theme="light" />);
      const root = container.querySelector<HTMLElement>('.tl-panel, [role="dialog"]')!;
      for (const el of root.querySelectorAll(".tl-field, .tl-prompt")) expect(el.className).toMatch(/\bt-(body|body-lg)\b/);
      expect(root.querySelector("[style*='font'], [style*='radius'], [style*='color']")).toBeNull();
      unmount();
    }
  });

  it("Jacaranda is on Tilly's mark only", () => {
    expect(rules.filter((r) => /accent/.test(r.body)).map((r) => r.selector)).toEqual([".p2 .tl-mark"]);
    expect(rule(".p2 .tl-mark")).toMatch(/background: var\(--accent\); color: var\(--on-accent\)/);
    expect(source).not.toMatch(/accent|kind="tilly"/);
    for (const story of stories.filter((s) => s.component === "TillyPanel" && !s.state.endsWith("-closed"))) {
      const { container, unmount } = render(<StoryFrame story={story} theme="light" />);
      expect(container.querySelectorAll(".tl-mark").length).toBeGreaterThan(0);
      expect(container.querySelector(".tag.tilly, .pl-tilly, .pl-dstreak, .pl-reward")).toBeNull();
      unmount();
    }
  });

  it("one filled button: send, and only when there is text to send", () => {
    const filled = (root: ParentNode) => root.querySelectorAll(".tl-send:not([disabled]), .btn:not(.tinted):not(.plain):not([disabled])");
    expect(rule(".p2 .tl-send")).toMatch(/background: var\(--primary\); color: var\(--on-primary\)/);
    expect(rule(".p2 .tl-send[disabled]")).toMatch(/background: var\(--fill-2\)/);
    for (const story of stories.filter((s) => s.component === "TillyPanel")) {
      const { container, unmount } = render(<StoryFrame story={story} theme="light" />);
      expect({ id: story.id, filled: filled(container).length }).toEqual({ id: story.id, filled: story.state.endsWith("-typing") ? 1 : 0 });
      if (story.state.endsWith("-typing")) expect(filled(container)[0]!.getAttribute("aria-label")).toBe("Send");
      unmount();
    }
  });
});

describe("Tilly panel: contrast (AA) in light and dark", () => {
  // The kit's derived roles this panel draws on, as v2.css defines them.
  it("the derived roles are still the ones these pairs assume", () => {
    expect(css).toContain("--fill: color-mix(in srgb, var(--text) 6%, transparent);");
    expect(css).toContain("--fill-2: color-mix(in srgb, var(--text) 10%, transparent);");
    expect(css).toContain("--glass: color-mix(in srgb, var(--surface) 72%, transparent);");
    expect(css).toMatch(/\.p2 \{[^}]*--sheet: var\(--surface\);/);
    expect(css).toMatch(/\.p2\.p2-dark \{[^}]*--sheet: var\(--color-neutral-grey-900\);/);
    expect(rule(".p2 .tl-field")).toContain("box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--text) 50%, transparent)");
  });

  const alpha = (pct: number) => Math.round((pct / 100) * 255).toString(16).padStart(2, "0");
  for (const theme of ["light", "dark"] as const) {
    const t = tokens.theme[theme];
    const sheet = theme === "light" ? t.surface : tokens.color.neutral["grey-900"];
    const fill = `${t.text}${alpha(6)}`;
    const fill2 = `${t.text}${alpha(10)}`;
    const edge = `${t.text}${alpha(50)}`;
    // [what, selector, the declaration that sets it, foreground, background, what is under the background, level]
    const pairs: Array<[string, string, string, string, string, string, "text" | "ui"]> = [
      ["panel title and answers on the panel", ".p2 .tl-panel", "background: var(--sheet)", t.text, sheet, sheet, "text"],
      ["Tilly's line on the panel", ".p2 .tl-panel", "background: var(--sheet)", t["text-2"], sheet, sheet, "text"],
      ['"Ask about anything" on the panel', ".p2 .tl-panel", "background: var(--sheet)", t["text-muted"], sheet, sheet, "text"],
      ['"You\'re offline" and "Listening" on the composer', ".p2 .tl-note", "color: var(--text-muted)", t["text-muted"], sheet, sheet, "text"],
      ["composer background is the panel's", ".p2 .tl-composer", "background: var(--sheet)", t.text, sheet, sheet, "text"],
      ["Tilly's mark glyph", ".p2 .tl-mark", "color: var(--on-accent)", t["on-accent"], t.accent, sheet, "ui"],
      ["Tilly's mark on the panel", ".p2 .tl-mark", "background: var(--accent)", t.accent, sheet, sheet, "ui"],
      ["context chip label", ".p2 .tl-chip", "background: var(--fill); color: var(--text)", t.text, fill, sheet, "text"],
      ["context chip ×", ".p2 .tl-x", "color: var(--text-2)", t["text-2"], fill, sheet, "ui"],
      ["context chip × on hover", ".p2 .tl-x:hover", "background: var(--fill-2)", t["text-2"], fill2, sheet, "ui"],
      ["prompt label", ".p2 .tl-prompt", "background: var(--fill); color: var(--text)", t.text, fill, sheet, "text"],
      ["prompt label on hover", ".p2 .tl-prompt:hover:not([disabled])", "background: var(--fill-2)", t.text, fill2, sheet, "text"],
      ["field text", ".p2 .tl-field", "background: var(--fill); color: var(--text)", t.text, fill, sheet, "text"],
      ["field placeholder", ".p2 .tl-field::placeholder", "color: var(--text-muted); opacity: 1", t["text-muted"], fill, sheet, "text"],
      ["mic and photo glyph", ".p2 .tl-cb", "background: var(--fill); color: var(--text)", t.text, fill, sheet, "ui"],
      ["mic and photo glyph on hover", ".p2 .tl-cb:hover:not([disabled])", "background: var(--fill-2)", t.text, fill2, sheet, "ui"],
      ["mic while listening", '.p2 .tl-cb[aria-pressed="true"]', "background: var(--primary-soft); color: var(--primary-text)", t["primary-text"], t["primary-soft"], sheet, "ui"],
      ["send glyph", ".p2 .tl-send", "color: var(--on-primary)", t["on-primary"], t.primary, sheet, "ui"],
      ["send button on the panel", ".p2 .tl-send", "background: var(--primary)", t.primary, sheet, sheet, "ui"],
      ["close glyph on its grey body (the kit's small glass button)", ".p2 .tl-panel", "background: var(--sheet)", t.text, fill, sheet, "ui"],
      ["focus ring on the panel", ".p2 .tl-panel", "background: var(--sheet)", t.primary, sheet, sheet, "ui"],
    ];
    for (const [what, selector, declaration, fg, bg, under, level] of pairs) {
      it(`${theme}: ${what}`, () => {
        expect(rule(selector)).toContain(declaration);
        expect(passesAA(fg, bg, level, under)).toBe(true);
      });
    }

    it(`${theme}: the field's edge is at least 3:1 on the panel`, () => {
      // The edge is drawn over the field's own fill, which sits on the panel.
      const lay = (top: string, base: string) => {
        const a = parseInt(top.slice(7, 9), 16) / 255;
        const ch = (i: number) => Math.round(parseInt(top.slice(i, i + 2), 16) * a + parseInt(base.slice(i, i + 2), 16) * (1 - a)).toString(16).padStart(2, "0");
        return `#${ch(1)}${ch(3)}${ch(5)}`;
      };
      expect(passesAA(lay(edge, lay(fill, sheet)), sheet, "ui")).toBe(true);
    });
  }
});

describe("Tilly panel: tap targets and names", () => {
  it("every control's rule is at least 44 by 44", () => {
    const both = rule(".p2 .tl-cb");
    expect([px(both, "width"), px(both, "height")]).toEqual([44, 44]);
    expect(rule(".p2 .tl-send")).toContain(both.split(";")[0]!);
    expect(px(rule(".p2 .tl-prompt"), "min-height")).toBe(44);
    expect(px(rule(".p2 .tl-field"), "height")).toBe(44);
    expect(px(rule(".p2 .tl-top"), "min-height")).toBe(44);
    // The chip's × is drawn 28 wide and padded out by 8 on each side.
    const x = rule(".p2 .tl-x");
    const pad = px(rule(".p2 .tl-x::after"), "inset");
    expect(x).toMatch(/position: relative/);
    expect([px(x, "width") - 2 * pad, px(x, "height") - 2 * pad]).toEqual([44, 44]);
    // Kit part: the small close button (sheet header and panel header) is drawn 36 and padded out by 4 on each side.
    const small = /\.p2 \.gb\.sm \{([^}]*)\}/.exec(css)![1]!;
    expect(small).toContain("background: var(--fill)");
    for (const head of [".p2 .sheet .sheet-h", ".p2 .tl-head"]) {
      const smallPad = px(rule(`${head} .gb.sm::after`), "inset");
      expect(rule(`${head} .gb.sm`)).toMatch(/position: relative/);
      expect([px(small, "width") - 2 * smallPad, px(small, "height") - 2 * smallPad]).toEqual([44, 44]);
    }
  });

  it("every button in every story is one of those controls and has an accessible name", () => {
    const SIZED = ["gb sm", "tl-x", "tl-prompt t-body", "tl-cb", "tl-send"];
    for (const story of stories.filter((s) => s.component === "TillyPanel" && !s.state.endsWith("-closed"))) {
      const { container, unmount } = render(<StoryFrame story={story} theme="light" />);
      const root = container.querySelector<HTMLElement>('.tl-panel, [role="dialog"]')!;
      const buttons = [...root.querySelectorAll("button")];
      expect(buttons.length).toBeGreaterThanOrEqual(2);
      for (const b of buttons) {
        expect({ id: story.id, sized: SIZED.includes(b.className), cls: b.className }).toMatchObject({ sized: true });
        expect({ id: story.id, named: nameOf(b).length > 0, cls: b.className }).toMatchObject({ named: true });
      }
      // Icon buttons carry their name in aria-label; their icons are hidden from screen readers.
      for (const b of buttons.filter((el) => el.querySelector("svg"))) {
        expect((b.getAttribute("aria-label") ?? "").length).toBeGreaterThan(0);
        expect(b.querySelector("svg")!.getAttribute("aria-hidden")).toBe("true");
      }
      expect(root.querySelector("input")!.getAttribute("aria-label")).toBe("Ask Tilly");
      unmount();
    }
  });
});
