import { useEffect, useId, useRef, type InputHTMLAttributes, type ReactNode, type TextareaHTMLAttributes } from "react";
import { ERROR_COPY, type ErrorKind } from "../lib/copy";
import { Button, Icon, type IconName } from "./base";

/*
 * Kit v2 controls and states for the web (UI plan row pui29), from prototype v2's kit (design/prototype-v2/KIT.md
 * "Selection controls", "Fields", "Tags and status", "Progress, steps and time", "States"). The same names and props
 * as the phone kit (a test checks it); `onPress` is the phone's word, so the web takes it too. Styles are in v2.css
 * (classes .chip, .seg, .tf, .sw, .stp, .callout, .empty.err, .offline, .toast, .steps); every tap target is 44.
 */

const cx = (...c: Array<string | false | null | undefined>) => c.filter(Boolean).join(" ");

/** The smallest tap target in CSS pixels (Apple HIG, WCAG 2.5.5). */
export const TAP = 44;

/* ---------------- chip and chip row ---------------- */

export type ChipProps = {
  children: string;
  onPress?: () => void;
  icon?: IconName;
  /** Chosen: ink fill with light text (the kit's one chip-selected look). */
  selected?: boolean;
  /** Multi-select: a tick shows when chosen. */
  check?: boolean;
  /** A count after the label, e.g. "Filters 2". */
  count?: number;
  /** Tilly's suggestion chip (Jacaranda soft). Tilly only. */
  tilly?: boolean;
  /** A reaction you made: soft Cobalt when chosen (the one exception to the ink look). */
  react?: boolean;
  size?: "md" | "sm";
  disabled?: boolean;
  testID?: string;
};

export function Chip({ children, onPress, icon, selected, check, count, tilly, react, size = "md", disabled, testID }: ChipProps) {
  const lead = selected && check ? "check" : icon;
  return (
    <button type="button" className={cx("chip", selected && "on", tilly && "tilly", react && "react", size === "sm" && "sm")}
      aria-label={count === undefined ? undefined : `${children}, ${count}`} aria-pressed={selected ?? false} disabled={disabled} data-testid={testID} onClick={onPress}>
      {lead ? <Icon name={lead} size={size === "sm" ? 14 : 16} fill={selected && !check} /> : null}
      <span>{children}</span>
      {count === undefined ? null : <b>{count}</b>}
    </button>
  );
}

/** Chips in a wrapping group, or one scrolling row that runs edge to edge. */
export function ChipRow({ children, scroll, label }: { children: ReactNode; scroll?: boolean; label?: string }) {
  return <div role="group" aria-label={label} className={cx("chips", !scroll && "wrap")}>{children}</div>;
}

/* ---------------- segmented control ---------------- */

export type SegmentedProps<T extends string> = {
  value: T;
  onChange: (v: T) => void;
  options: ReadonlyArray<{ value: T; label: string; icon?: IconName }>;
  /** Spoken name of the whole control. */
  label: string;
  size?: "md" | "sm";
};

/** A grey track with a white thumb (dark: a lighter grey thumb). Arrow keys move the choice, as a tab list does. */
export function Segmented<T extends string>({ value, onChange, options, label, size = "md" }: SegmentedProps<T>) {
  const refs = useRef<Array<HTMLButtonElement | null>>([]);
  // Roving focus: the key moves the choice and the focus together.
  const go = (i: number) => {
    const next = options[i];
    if (!next) return;
    refs.current[i]?.focus();
    if (next.value !== value) onChange(next.value);
  };
  const move = (d: number) => go((options.findIndex((o) => o.value === value) + d + options.length) % options.length);
  return (
    <div role="tablist" aria-label={label} className={cx("seg", size === "sm" && "sm")}
      onKeyDown={(e) => {
        if (e.key === "ArrowRight") { e.preventDefault(); move(1); }
        if (e.key === "ArrowLeft") { e.preventDefault(); move(-1); }
        if (e.key === "Home") { e.preventDefault(); go(0); }
        if (e.key === "End") { e.preventDefault(); go(options.length - 1); }
      }}>
      {options.map((o, i) => {
        const on = o.value === value;
        return (
          <button key={o.value} ref={(el) => { refs.current[i] = el; }} type="button" role="tab" aria-selected={on} tabIndex={on ? 0 : -1} className={on ? "on" : undefined} onClick={() => { if (!on) onChange(o.value); }}>
            {o.icon ? <Icon name={o.icon} size={14} /> : null}
            <span>{o.label}</span>
          </button>
        );
      })}
    </div>
  );
}

/* ---------------- field ---------------- */

type FieldOwn = {
  label: string;
  /** The label is still spoken, only not shown (search-like fields). */
  hideLabel?: boolean;
  hint?: string;
  error?: string;
  icon?: IconName;
  trailing?: ReactNode;
  disabled?: boolean;
  multiline?: boolean;
};
export type FieldProps = FieldOwn & Omit<InputHTMLAttributes<HTMLInputElement> & TextareaHTMLAttributes<HTMLTextAreaElement>, keyof FieldOwn | "className" | "style">;

/** Label above (13 semibold), a 52-high field, the hint or the error under it. Focus is a 2-pixel ring. */
export function Field({ label, hideLabel, hint, error, icon, trailing, disabled, multiline, id, ...rest }: FieldProps) {
  const auto = useId();
  const fid = id ?? `f${auto}`;
  const helpId = `${fid}-help`;
  const help = error ?? hint;
  const shared = { id: fid, disabled, "aria-invalid": error ? true : undefined, "aria-describedby": help ? helpId : undefined };
  return (
    <div className={cx("tf", error && "err", disabled && "dis")}>
      <label htmlFor={fid} className={cx("tf-l", hideLabel && "sr")}>{label}</label>
      <div className={cx("field", multiline && "area", error && "err")}>
        {icon ? <Icon name={icon} size={20} /> : null}
        {multiline
          ? <textarea {...(rest as TextareaHTMLAttributes<HTMLTextAreaElement>)} {...shared} />
          : <input {...(rest as InputHTMLAttributes<HTMLInputElement>)} {...shared} />}
        {trailing}
      </div>
      {help ? (
        <div id={helpId} className="tf-h" role={error ? "alert" : undefined}>
          {error ? <Icon name="warning-circle" size={14} fill /> : null}
          <span>{help}</span>
        </div>
      ) : null}
    </div>
  );
}

/* ---------------- switch ---------------- */

export type SwitchProps = { checked: boolean; onChange?: (v: boolean) => void; label: string; description?: string; disabled?: boolean; testID?: string };

/** A settings row: label (and a second line) on the left, the 51 by 31 switch on the right. Off has a 3:1 edge. */
export function Switch({ checked, onChange, label, description, disabled, testID }: SwitchProps) {
  const descId = `sw${useId()}`;
  return (
    <button type="button" role="switch" aria-checked={checked} aria-label={label} aria-describedby={description ? descId : undefined} disabled={disabled} data-testid={testID} className="sw-row" onClick={() => onChange?.(!checked)}>
      <span className="sw-t">
        <span className="t-body-lg">{label}</span>
        {description ? <span id={descId} className="t-footnote c-muted">{description}</span> : null}
      </span>
      <span aria-hidden className={cx("sw", checked && "on", disabled && "dis")} />
    </button>
  );
}

/* ---------------- stepper ---------------- */

export type StepperProps = { value: number; onChange: (v: number) => void; min?: number; max?: number; /** Spoken name, e.g. "Group size". */ label: string; /** Spoken value, e.g. (n) => `${n} people`. */ format?: (v: number) => string };

/** A 36 pill with 32 buttons (44 to tap) and a tabular value. A button greys out at its limit. */
export function Stepper({ value, onChange, min = 0, max = 99, label, format = String }: StepperProps) {
  const step = (d: number) => { const v = Math.min(max, Math.max(min, value + d)); if (v !== value) onChange(v); };
  return (
    <div role="group" aria-label={label} className="stp">
      <button type="button" className="b" aria-label="One fewer" disabled={value <= min} onClick={() => step(-1)}><Icon name="minus" size={16} /></button>
      <span className="v" aria-hidden>{value}</span>
      <span className="sr" role="status">{format(value)}</span>
      <button type="button" className="b" aria-label="One more" disabled={value >= max} onClick={() => step(1)}><Icon name="plus" size={16} /></button>
    </div>
  );
}

/* ---------------- callout (notice) ---------------- */

export type NoticeTone = "plain" | "info" | "success" | "warning" | "error" | "tilly";
const NOTICE_ICON: Record<NoticeTone, IconName> = { plain: "info", info: "info", success: "check-circle", warning: "warning", error: "warning-circle", tilly: "sparkle" };

export type NoticeProps = { tone?: NoticeTone; icon?: IconName; title?: string; children?: ReactNode; action?: string; onAction?: () => void };

/** The tinted card: notes, privacy locks, Tilly's why. Radius 12. Warnings and errors are announced. */
export function Notice({ tone = "plain", icon, title, children, action, onAction }: NoticeProps) {
  return (
    <div className={cx("callout", tone !== "plain" && tone)} role={tone === "error" || tone === "warning" ? "alert" : undefined}>
      <Icon name={icon ?? NOTICE_ICON[tone]} size={20} fill={tone !== "plain"} />
      <div className="cbody">
        {title ? <div className="ct">{title}</div> : null}
        {children ? <div className="cb">{children}</div> : null}
        {action && onAction ? <Button kind="plain" size="sm" onClick={onAction}>{action}</Button> : null}
      </div>
    </div>
  );
}

/** The prototype's name for the same part. */
export const Callout = Notice;

/* ---------------- error state ---------------- */

export type ErrorStateProps = {
  /** Brand copy by kind (brand/BRAND.md); `title` and `body` override it. */
  kind?: ErrorKind;
  title?: string;
  body?: string;
  /** Action labels; the first is tinted. Default: the kind's actions, or "Try again". */
  actions?: string[];
  onAction?: (index: number) => void;
  icon?: IconName;
};

/** Centred like the empty state, with an amber disc. Only the message is one announced element. */
export function ErrorState({ kind, title, body, actions, onAction, icon }: ErrorStateProps) {
  const copy = kind ? ERROR_COPY[kind] : undefined;
  const t = title ?? copy?.title ?? "Couldn't load this";
  const b = body ?? copy?.body ?? "Check your connection and try again.";
  const labels = actions ?? (copy ? [...copy.actions] : ["Try again"]);
  return (
    <div className="empty err">
      <span className="disc" aria-hidden><Icon name={icon ?? (kind === "network" ? "wifi-slash" : "warning-circle")} size={32} /></span>
      <div role="alert" className="err-msg">
        <h3 className="t-title-3">{t}</h3>
        <p className="t-body c-2">{b}</p>
      </div>
      {onAction ? (
        <div className="err-acts">
          {labels.map((l, i) => <Button key={l} kind={i === 0 ? "tinted" : "plain"} size={i === 0 ? "md" : "sm"} onClick={() => onAction(i)}>{l}</Button>)}
        </div>
      ) : null}
    </div>
  );
}

/* ---------------- offline bar ---------------- */

export type OfflineBarProps = { /** e.g. "You're offline. Showing what was saved at 6:12pm." */ text?: string; onRetry?: () => void };

export function OfflineBar({ text = "You're offline. Showing what was saved.", onRetry }: OfflineBarProps) {
  return (
    <div className="offline" role="status">
      <Icon name="wifi-slash" size={16} />
      <span className="grow">{text}</span>
      {onRetry ? <button type="button" className="retry" onClick={onRetry}>Retry</button> : null}
    </div>
  );
}

/* ---------------- toast ---------------- */

export type ToastProps = {
  children: string;
  icon?: IconName | null;
  action?: string;
  onAction?: () => void;
  /** Called when the time runs out. */
  onDismiss?: () => void;
  /** Milliseconds on screen; 0 keeps it. Default 4 seconds; with an action at least 8. */
  duration?: number;
  /** Under the nav bar instead of above the tab bar. */
  top?: boolean;
  /** Distance from the bottom edge in pixels (the tab bar's height plus the inset). Default 108. */
  bottomOffset?: number;
  /** In the page flow (stories, tests) rather than floating. */
  inline?: boolean;
};

/** The shortest time a toast with an action stays (WCAG 2.2.1). */
export const ACTION_TOAST_MS = 8000;

/** The dark pill in both themes: "Saved to Want to go · Undo". Spoken politely, never steals focus. */
export function Toast({ children, icon = "check-circle", action, onAction, onDismiss, duration = 4000, top, bottomOffset, inline }: ToastProps) {
  // The latest onDismiss, so a parent that re-renders does not restart the timer.
  const dismiss = useRef(onDismiss);
  dismiss.current = onDismiss;
  // With an action (Undo), give time to reach it: at least 8 seconds (WCAG 2.2.1).
  const ms = action && duration ? Math.max(duration, ACTION_TOAST_MS) : duration;
  useEffect(() => {
    if (!ms) return;
    const id = setTimeout(() => dismiss.current?.(), ms);
    return () => clearTimeout(id);
  }, [ms]);
  return (
    <div className={cx("toast", top && "top", inline && "inline")} role="status" aria-live="polite" style={!inline && !top && bottomOffset !== undefined ? { bottom: bottomOffset } : undefined}>
      {icon ? <span className="ok-i"><Icon name={icon} size={18} fill /></span> : null}
      <span className="tt">{children}</span>
      {action ? <button type="button" className="ta" onClick={onAction}>{action}</button> : null}
    </div>
  );
}

/* ---------------- step bar ---------------- */

export type Step = string | readonly [label: string, sub: string];
/** Simple mode (the default plan): Picks, It's on, Booked. */
export const PLAN_STEPS: readonly Step[] = ["Picks", "It's on", "Booked"];
/** The full Huddle. */
export const PLAN_STEPS_FULL: readonly Step[] = ["Time", "Suggest", "Vote", "Decided", "Book"];

export type StepBarProps = { /** Index of the step now; steps before it are done. */ current: number; steps?: readonly Step[]; /** Steps shown with a lock (the level ladder). */ locked?: number[]; label?: string };

/** The one step bar, for organiser screens. Done steps are green with a tick, now is Cobalt with a halo. */
export function StepBar({ current, steps = PLAN_STEPS, locked = [], label = "Steps" }: StepBarProps) {
  const total = steps.length;
  return (
    <ol className="steps" aria-label={label}>
      {steps.map((s, i) => {
        const [t, sub] = typeof s === "string" ? [s, undefined] : s;
        const done = i < current;
        const now = i === current;
        const lock = locked.includes(i);
        const state = done ? "done" : now ? "current step" : lock ? "locked" : "to come";
        return (
          <li key={`${t}-${i}`} className={cx("s", done && "done", now && "now", lock && "locked")} aria-current={now ? "step" : undefined}
            aria-label={`Step ${i + 1} of ${total}: ${t}${sub ? `, ${sub}` : ""}, ${state}`}>
            <span className="d" aria-hidden>{done ? <Icon name="check" size={12} /> : lock ? <Icon name="lock-simple" size={12} fill /> : null}</span>
            <span aria-hidden>{t}</span>
            {sub ? <span className="sub" aria-hidden>{sub}</span> : null}
          </li>
        );
      })}
    </ol>
  );
}
