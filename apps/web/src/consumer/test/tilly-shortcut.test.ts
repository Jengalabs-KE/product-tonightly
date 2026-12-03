import { describe, expect, it, vi } from "vitest";
import { bindTillyShortcut, isTillyShortcut, TILLY_OPEN_EVENT, type ShortcutKeyEvent } from "../lib/tillyShortcut";

/** A fake keydown event on Node's own Event, with the key fields a browser adds. */
function keydown(fields: Partial<ShortcutKeyEvent> = {}): Event & ShortcutKeyEvent {
  const event = new Event("keydown", { cancelable: true, bubbles: true });
  const { target, ...rest } = { key: "/", ...fields };
  Object.assign(event, rest);
  // Node sets `target` to what dispatched the event; a focused element is faked by shadowing it.
  if (target !== undefined) Object.defineProperty(event, "target", { value: target });
  return event as Event & ShortcutKeyEvent;
}

const el = (tagName: string, extra: Record<string, unknown> = {}) => ({ tagName, isContentEditable: false, closest: () => null, ...extra });

describe("the plain / key press", () => {
  it("counts when nothing else is held and the focus is on the page", () => {
    expect(isTillyShortcut({ key: "/" })).toBe(true);
    expect(isTillyShortcut({ key: "/", target: el("BODY") })).toBe(true);
    expect(isTillyShortcut({ key: "/", target: el("A") })).toBe(true);
    expect(isTillyShortcut({ key: "/", target: el("BUTTON") })).toBe(true);
  });
  it("counts with Shift, which some keyboards need to type /", () => {
    expect(isTillyShortcut({ key: "/", shiftKey: true } as ShortcutKeyEvent)).toBe(true);
  });
  it("is no other key", () => {
    for (const key of ["?", "\\", "a", "Enter", "Slash", ""]) expect(isTillyShortcut({ key })).toBe(false);
  });
  it("does nothing with Ctrl held", () => expect(isTillyShortcut({ key: "/", ctrlKey: true })).toBe(false));
  it("does nothing with Meta held", () => expect(isTillyShortcut({ key: "/", metaKey: true })).toBe(false));
  it("does nothing with Alt held", () => expect(isTillyShortcut({ key: "/", altKey: true })).toBe(false));
  it("does nothing on a key repeat", () => expect(isTillyShortcut({ key: "/", repeat: true })).toBe(false));
  it("does nothing while an input method is composing", () => expect(isTillyShortcut({ key: "/", isComposing: true })).toBe(false));
  it("does nothing when another handler already took the key", () => expect(isTillyShortcut({ key: "/", defaultPrevented: true })).toBe(false));
});

describe("/ while typing", () => {
  it("does nothing in an input", () => expect(isTillyShortcut({ key: "/", target: el("INPUT") })).toBe(false));
  it("does nothing in a textarea", () => expect(isTillyShortcut({ key: "/", target: el("TEXTAREA") })).toBe(false));
  it("does nothing in a select", () => expect(isTillyShortcut({ key: "/", target: el("SELECT") })).toBe(false));
  it("reads tag names in any case", () => expect(isTillyShortcut({ key: "/", target: el("input") })).toBe(false));
  it("does nothing in an editable element", () => {
    expect(isTillyShortcut({ key: "/", target: el("DIV", { isContentEditable: true }) })).toBe(false);
  });
  it("does nothing inside an editable element or a text box widget", () => {
    const asked: string[] = [];
    const inside = el("SPAN", { closest: (selector: string) => { asked.push(selector); return {}; } });
    expect(isTillyShortcut({ key: "/", target: inside })).toBe(false);
    expect(asked[0]).toContain("[contenteditable");
    expect(asked[0]).toContain('[role="textbox"]');
  });
  it("reads the contenteditable attribute when the element has nothing else to ask", () => {
    const attr = (value: string | null) => ({ tagName: "DIV", getAttribute: (name: string) => (name === "contenteditable" ? value : null) });
    expect(isTillyShortcut({ key: "/", target: attr("true") })).toBe(false);
    expect(isTillyShortcut({ key: "/", target: attr("") })).toBe(false);
    expect(isTillyShortcut({ key: "/", target: attr("false") })).toBe(true);
    expect(isTillyShortcut({ key: "/", target: attr(null) })).toBe(true);
  });
});

describe("bindTillyShortcut", () => {
  it("calls onOpen once for a plain / and stops the key's default", () => {
    const target = new EventTarget();
    const onOpen = vi.fn();
    bindTillyShortcut(target, onOpen);
    const event = keydown();
    target.dispatchEvent(event);
    expect(onOpen).toHaveBeenCalledTimes(1);
    expect(event.defaultPrevented).toBe(true);
  });
  it("leaves every other key press alone", () => {
    const target = new EventTarget();
    const onOpen = vi.fn();
    bindTillyShortcut(target, onOpen);
    const cases = [
      keydown({ key: "a" }), keydown({ ctrlKey: true }), keydown({ metaKey: true }), keydown({ altKey: true }), keydown({ repeat: true }),
      keydown({ target: el("INPUT") }), keydown({ target: el("TEXTAREA") }), keydown({ target: el("SELECT") }), keydown({ target: el("DIV", { isContentEditable: true }) }),
    ];
    for (const event of cases) {
      target.dispatchEvent(event);
      expect(event.defaultPrevented).toBe(false);
    }
    expect(onOpen).not.toHaveBeenCalled();
  });
  it("listens for keydown only", () => {
    const target = new EventTarget();
    const onOpen = vi.fn();
    bindTillyShortcut(target, onOpen);
    for (const type of ["keyup", "keypress"]) target.dispatchEvent(Object.assign(new Event(type, { cancelable: true }), { key: "/" }));
    expect(onOpen).not.toHaveBeenCalled();
  });
  it("stops listening when the returned function runs", () => {
    const target = new EventTarget();
    const onOpen = vi.fn();
    const unbind = bindTillyShortcut(target, onOpen);
    target.dispatchEvent(keydown());
    unbind();
    const after = keydown();
    target.dispatchEvent(after);
    expect(onOpen).toHaveBeenCalledTimes(1);
    expect(after.defaultPrevented).toBe(false);
  });
  it("fires once for each press", () => {
    const target = new EventTarget();
    const onOpen = vi.fn();
    bindTillyShortcut(target, onOpen);
    target.dispatchEvent(keydown());
    target.dispatchEvent(keydown());
    expect(onOpen).toHaveBeenCalledTimes(2);
  });
});

describe("the hook's event", () => {
  it("has the name later rows listen for", () => expect(TILLY_OPEN_EVENT).toBe("plansy:tilly-open"));
  it("is all the layout's shortcut does: one event on window, nothing opened", async () => {
    const { readFileSync } = await import("node:fs");
    const src = readFileSync(new URL("../components/TillyShortcut.tsx", import.meta.url), "utf8");
    expect(src).toContain("bindTillyShortcut(window");
    expect(src).toContain("window.dispatchEvent(new CustomEvent(TILLY_OPEN_EVENT))");
    expect(src).toContain("return null;");
    expect(src).not.toMatch(/router|location|href|setState|useState/);
  });
});
