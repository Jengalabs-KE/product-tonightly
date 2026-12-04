// Tilly on the web (row pui06): a 400-wide side panel that pushes the page on a desktop-width window,
// and the kit's sheet on a phone-width one. Same parts in both: context chip, a tray of up to 3 prompts,
// the answers area and a composer. Nothing is sent without a tap: opening the panel sends nothing.
// Known difference from KIT.md ("grabber, close on the left, Tilly centred, with the mark"): on the phone-width
// sheet the kit Sheet puts its close button on the right and the mark sits in the context row, not the header,
// until the Sheet takes a left close and a header mark. The side panel follows KIT.md.
import { useEffect, useLayoutEffect, useRef, useSyncExternalStore, type CSSProperties, type FormEvent, type ReactNode, type RefObject } from "react";
import { GlassButton, Icon, Text } from "./base";
import { Sheet } from "./structure";

/** Width of the side panel. The stylesheet's `.tl-panel` rule uses the same number. */
export const TILLY_PANEL_WIDTH = 400;
/** From this window width "auto" shows the side panel; under it, the sheet. Same switch as the consumer web layout. */
export const TILLY_PANEL_MIN_WIDTH = 900;
/** The tray never shows more prompts than this. */
export const TILLY_MAX_PROMPTS = 3;

export type TillyState = "idle" | "typing" | "listening" | "offline";
export type TillyLayoutMode = "auto" | "panel" | "sheet";

/* ---------------- the "/" shortcut ---------------- */

const TYPING = 'input, textarea, select, [contenteditable]:not([contenteditable="false"]), [role="textbox"], [role="searchbox"], [role="combobox"]';

/** True when the key press belongs to something the person is typing in. */
export function isTypingTarget(target: EventTarget | null): boolean {
  if (typeof Element === "undefined" || !(target instanceof Element)) return false;
  return target.closest(TYPING) !== null || (target as HTMLElement).isContentEditable === true;
}

const plainSlash = (e: KeyboardEvent) => e.key === "/" && !e.ctrlKey && !e.altKey && !e.metaKey && !e.isComposing;

/**
 * Opens Tilly on "/" from anywhere on the page. It never fires while the person types in an input,
 * a textarea or an editable element, nor with Ctrl, Alt or Meta held. Pass `enabled: false` to switch it off.
 */
export function useTillyShortcut(onOpen: () => void, enabled = true): void {
  const openRef = useRef(onOpen);
  openRef.current = onOpen;
  useEffect(() => {
    if (!enabled) return;
    const onKey = (e: KeyboardEvent) => {
      if (!plainSlash(e) || e.defaultPrevented || e.repeat) return;
      if (isTypingTarget(e.target) || isTypingTarget(document.activeElement)) return;
      // A page modal is open: "/" is not ours.
      if (document.querySelector('[aria-modal="true"]')) return;
      e.preventDefault(); // or the "/" lands in the composer once focus moves there
      openRef.current();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [enabled]);
}

/* ---------------- layout: panel or sheet ---------------- */

const WIDE = `(min-width: ${TILLY_PANEL_MIN_WIDTH}px)`;
const hasMedia = () => typeof window !== "undefined" && typeof window.matchMedia === "function";
const subscribeWide = (onChange: () => void) => {
  if (!hasMedia()) return () => undefined;
  const mq = window.matchMedia(WIDE);
  mq.addEventListener?.("change", onChange);
  return () => mq.removeEventListener?.("change", onChange);
};
const readWide = () => (hasMedia() ? window.matchMedia(WIDE).matches : true);

/** "auto" picks the side panel on a wide window and the sheet on a narrow one; the other two are returned as they are. */
export function useTillyLayout(layout: TillyLayoutMode = "auto"): "panel" | "sheet" {
  const wide = useSyncExternalStore(subscribeWide, readWide, () => true);
  return layout === "auto" ? (wide ? "panel" : "sheet") : layout;
}

export type TillyLayoutProps = {
  /** The page. Its column gets narrower when the panel opens. */
  children: ReactNode;
  /** The `TillyPanel`. */
  panel?: ReactNode;
  /** Height of anything that sticks above the row (a top nav), so the panel sticks under it. */
  top?: number;
  /** Height of the row. Leave out to use the window height (stories and previews pass a number). */
  height?: number;
};

/** Page and panel side by side in one row: the open panel pushes the page, it never covers it. */
export function TillyLayout({ children, panel, top, height }: TillyLayoutProps) {
  const style: Record<string, string> = {};
  if (top !== undefined) style["--tl-top"] = `${top}px`;
  if (height !== undefined) style["--tl-vh"] = `${height}px`;
  return (
    <div className="tl-layout" style={style as CSSProperties}>
      <div className="tl-page">{children}</div>
      {panel}
    </div>
  );
}

/* ---------------- small parts ---------------- */

/** Tilly's mark: the only place the panel uses Jacaranda. */
export function TillyMark({ size = 28 }: { size?: number }) {
  return <span className="tl-mark" aria-hidden style={{ width: size, height: size }}><Icon name="sparkle" size={Math.round(size * 0.58)} fill /></span>;
}

/** One line from Tilly in the answers area: "Tilly is looking", "Tilly couldn't answer. Try again." */
export function TillyLine({ children }: { children: ReactNode }) {
  return <div className="tl-line"><TillyMark /><Text variant="body" color="2" as="p">{children}</Text></div>;
}

/* ---------------- focus: in on open, kept inside, back on close ---------------- */

const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

/** True when another modal dialog (one the page opened) is open besides the panel's own box. */
function otherModalOpen(root: HTMLElement): boolean {
  return [...document.querySelectorAll<HTMLElement>('[aria-modal="true"]')].some((m) => m !== root && !root.contains(m) && !m.contains(root));
}

/** Esc closes the side panel from the panel itself or from the bare page, not from a field or control of the page. */
function escBelongsToPanel(target: EventTarget | null, root: HTMLElement): boolean {
  if (typeof Element === "undefined" || !(target instanceof Element)) return true;
  return root.contains(target) || target === document.body || target === document.documentElement;
}

type FocusOptions = {
  open: boolean;
  mode: "panel" | "sheet";
  bodyRef: RefObject<HTMLElement | null>;
  fieldRef: RefObject<HTMLInputElement | null>;
  onClose: () => void;
  returnFocusRef?: RefObject<HTMLElement | null>;
};

function useTillyFocus({ open, mode, bodyRef, fieldRef, onClose, returnFocusRef }: FocusOptions) {
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  const returnRef = useRef(returnFocusRef);
  returnRef.current = returnFocusRef;
  const openerRef = useRef<HTMLElement | null>(null);

  // Before the sheet takes focus (it does so in an effect), remember what had it.
  useLayoutEffect(() => {
    if (open) openerRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
  }, [open]);

  // On close, focus goes back to the opener. Runs after the sheet's own clean-up, so it wins.
  useEffect(() => {
    if (!open) return;
    return () => {
      (returnRef.current?.current ?? openerRef.current)?.focus?.();
      openerRef.current = null;
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    // The trap's box: the whole panel, or the sheet's dialog (its close button sits outside our body).
    const box = () => bodyRef.current?.closest<HTMLElement>('[role="dialog"], .tl-panel') ?? bodyRef.current;
    // Focus goes to the composer field; offline (field disabled) to the first control, which is the close button.
    const field = fieldRef.current;
    if (field && !field.disabled) field.focus();
    else box()?.querySelector<HTMLElement>(FOCUSABLE)?.focus();

    const onKey = (e: KeyboardEvent) => {
      const root = box();
      if (!root) return;
      // The page stays in use beside the panel: while a page modal is open, Esc, Tab and "/" are the modal's.
      if (otherModalOpen(root)) return;
      // The sheet closes itself on Esc; the side panel does it here, but not for Esc in a page field.
      if (e.key === "Escape" && mode === "panel" && !e.defaultPrevented && !e.isComposing && escBelongsToPanel(e.target, root)) return closeRef.current();
      if (plainSlash(e) && !isTypingTarget(e.target)) {
        const input = fieldRef.current;
        if (input && !input.disabled) {
          e.preventDefault();
          input.focus();
        }
        return;
      }
      if (e.key !== "Tab") return;
      const items = [...root.querySelectorAll<HTMLElement>(FOCUSABLE)];
      const first = items[0];
      const last = items[items.length - 1];
      if (!first || !last) return;
      const active = document.activeElement;
      // The sheet's own box can hold focus (the kit focuses it on open); treat that as "not on a control yet".
      const inside = active !== root && root.contains(active);
      if (e.shiftKey && (!inside || active === first)) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && (!inside || active === last)) {
        e.preventDefault();
        first.focus();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open, mode, bodyRef, fieldRef]);
}

/* ---------------- the panel ---------------- */

export type TillyPanelProps = {
  open: boolean;
  onClose: () => void;
  /** What Tilly already knows the person is looking at: "Lantern House" shows as the chip "About Lantern House". */
  context?: string | null;
  /** The chip's × calls this, so the person can ask about anything instead. */
  onClearContext?: () => void;
  /** Up to 3 questions made for this screen. A tap calls `onPrompt` with the text; nothing else is sent. */
  prompts?: readonly string[];
  onPrompt?: (prompt: string) => void;
  /** The composer's text. The page owns it and clears it after a send. */
  value: string;
  onChange: (value: string) => void;
  /** Called with the trimmed text on the send button or Enter; never on an empty field or offline. */
  onSend: (value: string) => void;
  /** Voice: the mic shows only when this is given (no on-device speech to text, no mic). */
  onMic?: () => void;
  /** The photo button shows only when this is given. */
  onPhoto?: () => void;
  /** "typing" looks like "idle" (send lights up from the text itself); "listening" marks the mic; "offline" disables the composer. */
  state?: TillyState;
  /** The answers area. */
  children?: ReactNode;
  /** "auto" picks by window width; "panel" and "sheet" are for stories and tests. */
  layout?: TillyLayoutMode;
  /** Sheet only: render in the flow instead of fixed over the page (stories, tests). */
  inline?: boolean;
  /** Where focus goes on close, if not the element that had it on open (Safari does not focus a clicked button). */
  returnFocusRef?: RefObject<HTMLElement | null>;
};

export function TillyPanel({
  open, onClose, context, onClearContext, prompts = [], onPrompt, value, onChange, onSend, onMic, onPhoto, state = "idle", children, layout = "auto", inline, returnFocusRef,
}: TillyPanelProps) {
  const mode = useTillyLayout(layout);
  const bodyRef = useRef<HTMLDivElement>(null);
  const fieldRef = useRef<HTMLInputElement>(null);
  useTillyFocus({ open, mode, bodyRef, fieldRef, onClose, returnFocusRef });

  // A focused control that goes away (the chip's ×) or is disabled (send after the page clears the text, any
  // control when the state turns offline) sends focus to the body. Put it back: on the field, or on the first
  // control (the close button) when the field is disabled. A click that left focus on the page is not touched:
  // that control is still there and enabled.
  const lastFocus = useRef<HTMLElement | null>(null);
  useEffect(() => {
    const last = lastFocus.current;
    if (!open || !last) return;
    const gone = !last.isConnected || (last as HTMLButtonElement).disabled === true;
    const active = document.activeElement;
    const lost = !active || active === document.body || active === last;
    if (!gone || !lost) return;
    const field = fieldRef.current;
    const root = bodyRef.current?.closest<HTMLElement>('[role="dialog"], .tl-panel') ?? bodyRef.current;
    const next = field && !field.disabled ? field : root?.querySelector<HTMLElement>(FOCUSABLE);
    lastFocus.current = null;
    next?.focus();
  });
  if (!open) return null;

  const offline = state === "offline";
  const listening = state === "listening";
  const text = value.trim();
  const tray = prompts.filter((p) => p.trim().length > 0).slice(0, TILLY_MAX_PROMPTS);
  const note = offline ? "You're offline" : listening ? "Listening…" : null;
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!offline && text) onSend(text);
  };

  const body = (
    <div ref={bodyRef} className="tl" data-state={state} data-layout={mode} onFocus={(e) => { lastFocus.current = e.target as HTMLElement; }}>
      <div className="tl-top">
        {mode === "sheet" ? <TillyMark /> : null}
        {context ? (
          <span className="tl-chip">
            <Text variant="label" lines={1}>About {context}</Text>
            <button type="button" className="tl-x" aria-label={`Remove ${context}. Ask about anything instead`} onClick={onClearContext}><Icon name="x" size={14} /></button>
          </span>
        ) : (
          <Text variant="body" color="muted">Ask about anything</Text>
        )}
      </div>
      {tray.length ? (
        <div className="tl-tray" role="group" aria-label="Suggested questions">
          {tray.map((p, i) => (
            <button key={`${i}-${p}`} type="button" className="tl-prompt t-body" disabled={offline} onClick={() => onPrompt?.(p)}>{p}</button>
          ))}
        </div>
      ) : null}
      <div className="tl-answers" role="log" aria-label="Tilly's answers">{children}</div>
      <form className="tl-composer" onSubmit={submit}>
        {note ? <p className="tl-note t-footnote" role="status">{note}</p> : null}
        <div className="tl-bar">
          <input ref={fieldRef} type="text" className="tl-field t-body-lg" aria-label="Ask Tilly" placeholder="Ask Tilly" autoComplete="off" enterKeyHint="send"
            value={value} disabled={offline} onChange={(e) => onChange(e.target.value)} />
          {onMic ? (
            <button type="button" className="tl-cb" aria-label="Ask by voice" aria-pressed={listening} disabled={offline} onClick={onMic}><Icon name="microphone" size={20} fill={listening} /></button>
          ) : null}
          {onPhoto ? (
            <button type="button" className="tl-cb" aria-label="Add a photo" disabled={offline} onClick={onPhoto}><Icon name="camera" size={20} /></button>
          ) : null}
          <button type="submit" className="tl-send" aria-label="Send" disabled={offline || !text}><Icon name="arrow-up" size={20} /></button>
        </div>
      </form>
    </div>
  );

  if (mode === "sheet") {
    return <Sheet open title="Tilly" onClose={onClose} detent="medium" inline={inline}>{body}</Sheet>;
  }
  return (
    <aside className="tl-panel" aria-label="Tilly">
      <div className="tl-head">
        <GlassButton icon="x" label="Close" small onClick={onClose} />
        <div className="tl-title"><TillyMark size={24} /><Text variant="headline" as="h2">Tilly</Text></div>
        <span className="tl-sp" aria-hidden />
      </div>
      <div className="tl-scroll">{body}</div>
    </aside>
  );
}
