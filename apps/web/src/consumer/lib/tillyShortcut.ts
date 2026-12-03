// The "/" key asks for Tilly from any consumer page. This file only decides when the key counts and
// tells the caller; what opens is up to whoever listens for TILLY_OPEN_EVENT.

/** Fired on window when the user asks for Tilly with the "/" key. */
export const TILLY_OPEN_EVENT = "plansy:tilly-open";

/** The parts of a keydown event the shortcut reads (a browser KeyboardEvent fits). */
export type ShortcutKeyEvent = {
  key: string;
  ctrlKey?: boolean;
  metaKey?: boolean;
  altKey?: boolean;
  repeat?: boolean;
  isComposing?: boolean;
  defaultPrevented?: boolean;
  target?: unknown;
  /** The elements the event passed through, innermost first. It sees into open web components; `target` does not. */
  composedPath?: () => unknown[];
  preventDefault?: () => void;
};

const TYPING_TAGS = new Set(["INPUT", "TEXTAREA", "SELECT"]);

/** True when the element takes typed text or keys of its own: a form field or an editable element. */
function isTypingTarget(target: unknown): boolean {
  if (!target || typeof target !== "object") return false;
  const el = target as { tagName?: unknown; isContentEditable?: unknown; getAttribute?: unknown; closest?: unknown };
  if (typeof el.tagName === "string" && TYPING_TAGS.has(el.tagName.toUpperCase())) return true;
  if (el.isContentEditable === true) return true;
  if (typeof el.closest === "function") {
    return Boolean((el.closest as (selector: string) => unknown).call(el, '[contenteditable=""], [contenteditable="true"], [contenteditable="plaintext-only"], [role="textbox"]'));
  }
  if (typeof el.getAttribute === "function") {
    const editable = (el.getAttribute as (name: string) => string | null).call(el, "contenteditable");
    return editable !== null && editable !== "false";
  }
  return false;
}

/** True only for a plain "/" press: no Ctrl, Meta or Alt, not a repeat, and not while typing in a field. */
export function isTillyShortcut(event: ShortcutKeyEvent): boolean {
  if (event.key !== "/") return false;
  if (event.ctrlKey || event.metaKey || event.altKey) return false;
  if (event.repeat || event.isComposing || event.defaultPrevented) return false;
  return !isTypingTarget(typedInto(event));
}

/**
 * The element the key was pressed in. For a field inside a web component, a listener on window is told
 * the component is the target; the first entry of the composed path is the field itself.
 */
function typedInto(event: ShortcutKeyEvent): unknown {
  return event.composedPath?.()[0] ?? event.target;
}

type KeyTarget = Pick<EventTarget, "addEventListener" | "removeEventListener">;

/** Listens for "/" on the target. Calls onOpen and stops the key's default. Returns a function that stops listening. */
export function bindTillyShortcut(target: KeyTarget, onOpen: () => void): () => void {
  const onKeyDown = (event: Event) => {
    const key = event as Event & ShortcutKeyEvent;
    if (!isTillyShortcut(key)) return;
    key.preventDefault();
    onOpen();
  };
  target.addEventListener("keydown", onKeyDown);
  return () => target.removeEventListener("keydown", onKeyDown);
}
