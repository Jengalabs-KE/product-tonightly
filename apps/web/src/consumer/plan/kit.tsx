"use client";
// The plan pages' own kit: the one place for parts the v2 web kit (@tonightly/ui-web/v2) does not
// have yet. Plan files draw with the v2 kit and with this file, never with the old kit directly.
// Each stand-in keeps the roles, labels and words the old part had, and is styled in plan.css with
// the v2 variables that .p2 defines. When the v2 kit gains a part, delete its stand-in here.
import Link from "next/link";
import { useEffect, useId, useRef, type CSSProperties, type InputHTMLAttributes, type KeyboardEvent, type ReactNode } from "react";
import { EMPTY_COPY, ERROR_COPY, Icon as OldIcon, Text as OldText, type EmptyKind, type ErrorKind, type IconName } from "@tonightly/ui-web";
import { EmptyState as KitEmptyState, Sheet as KitSheet, Skeleton, ThemeProvider, kitV3, tokens, type SheetProps } from "@tonightly/ui-web/v2";

export type { IconName };
/** The plan's icon. It draws with the shell's icon set and keeps the `p2-icon` class that plan.css
 *  and v2.css use to colour and space icons. `fill` draws the filled weight. */
export function Icon({ name, size = 20, fill }: { name: IconName; size?: number; fill?: boolean }) {
  return <OldIcon name={name} size={size} weight={fill ? "fill" : "regular"} className="p2-icon" />;
}

// Parts with real behaviour inside (drag, arrow keys, a ticking clock): kept from the old kit and
// restyled in plan.css until the v2 kit has its own.
export { Countdown, HuddleVote, RoundVoteButtons, SwipeCard, TimeRangeSlider, type Vote } from "@tonightly/ui-web";
// Home's "Your plans" strip (MyPlansStrip) sits outside the plans layout, where v2.css is not
// loaded. It stays on the old kit until Home is re-skinned.
export { EmptyState as HomeEmptyState, PlanCard as HomePlanCard, Skeleton as HomeSkeleton } from "@tonightly/ui-web";

const cx = (...parts: Array<string | false | null | undefined>) => parts.filter(Boolean).join(" ");

/* ---------- waiting ---------- */

/** A page on its way, drawn as blocks the size of what is coming, so nothing moves when it lands (M9-11). */
export function PageShape({ label, blocks, className }: { label: string; blocks: number[]; className: string }) {
  return (
    <div className={className} role="progressbar" aria-label={label} aria-busy>
      {blocks.map((height, i) => <div key={i} className="plw-pad"><Skeleton height={height} radius={16} /></div>)}
    </div>
  );
}

/* ---------- cards ---------- */

/** A section of a plan page: a titled card. The heading's id names the section (`<id>-h`). */
export function Card({ title, id, children, note }: { title: string; id: string; children: ReactNode; note?: string }) {
  return (
    <section className="plw-card" aria-labelledby={`${id}-h`}>
      <Heading id={`${id}-h`}>{title}</Heading>
      {note ? <p className="t-footnote c-muted plw-card-note">{note}</p> : null}
      <div className="plw-card-body">{children}</div>
    </section>
  );
}

/** The card as it was before the re-skin, on the old kit. Me and Privacy (outside /plans, where
 * the v2 styles are not loaded) take their card from PlanSections; this keeps them as they were. */
export function OldCard({ title, id, children, note }: { title: string; id: string; children: ReactNode; note?: string }) {
  return (
    <section className="c-panel-flat" aria-labelledby={`${id}-h`}>
      <OldText variant="title-3" as="h2" id={`${id}-h`}>{title}</OldText>
      {note ? <OldText variant="caption" color="muted" as="p" style={{ marginTop: 2 }}>{note}</OldText> : null}
      <div style={{ marginTop: "0.875rem" }}>{children}</div>
    </section>
  );
}

/* ---------------- theme ---------------- */

type Role = keyof typeof tokens.theme.light;
const ROLES = Object.keys(tokens.theme.light) as Role[];
/** The kit v3 roles (prototype v3) the brand tokens do not already carry: card, sheet, fills, hairline, glass and the rest. */
type KitRole = keyof typeof kitV3.theme.light;
const KIT_ROLES = (Object.keys(kitV3.theme.light) as KitRole[]).filter((r) => !(r in tokens.theme.light));

/** Both themes' colour roles as --plw-light-* and --plw-dark-*, straight from the kit's tokens.
 * plan.css maps them onto the kit's roles when <html data-theme> is set. */
export function themeVars(): Record<string, string> {
  const out: Record<string, string> = {};
  for (const r of ROLES) {
    out[`--plw-light-${r}`] = tokens.theme.light[r];
    out[`--plw-dark-${r}`] = tokens.theme.dark[r];
  }
  for (const r of KIT_ROLES) {
    out[`--plw-light-${r}`] = kitV3.theme.light[r];
    out[`--plw-dark-${r}`] = kitV3.theme.dark[r];
  }
  return out;
}

/**
 * The v2 look for the plan routes. The kit's ThemeProvider follows the device ("system"); the
 * page's own choice (<html data-theme="light|dark">, set before first paint by the root layout
 * from localStorage "tn.theme") wins over it through plan.css. No script, so no flash.
 */
export function PlanTheme({ children }: { children: ReactNode }) {
  return (
    <div className="plw-theme" style={themeVars() as CSSProperties}>
      <ThemeProvider theme="system" className="plw-root">{children}</ThemeProvider>
    </div>
  );
}

/* ---------------- text ---------------- */

/** A heading with an id (the kit's Text takes no id; sections are named by their heading). */
export function Heading({ id, level = 2, variant = "title-3", className, children }: { id?: string; level?: 1 | 2 | 3; variant?: "large-title" | "display" | "title-1" | "title-2" | "title-3" | "headline"; className?: string; children: ReactNode }) {
  const As = `h${level}` as "h1" | "h2" | "h3";
  return <As id={id} className={cx(`t-${variant}`, className)}>{children}</As>;
}

/* ---------------- buttons ---------------- */

type ButtonLook = { kind?: "filled" | "tinted" | "plain"; size?: "md" | "sm"; icon?: IconName; full?: boolean };
const buttonClass = ({ kind = "filled", size = "md", full }: ButtonLook, extra?: string | false) => cx("btn", kind !== "filled" && kind, size === "sm" && "sm", full && "full", extra);
const buttonInner = (children: ReactNode, { size = "md", icon }: ButtonLook, loading?: boolean) => (
  <>
    {loading ? <span className="spinner plw-btn-spin" aria-hidden /> : icon ? <Icon name={icon} size={size === "sm" ? 17 : 20} /> : null}
    <span className={size === "sm" ? "t-label" : "t-headline"}>{children}</span>
  </>
);

export type ActionButtonProps = ButtonLook & {
  children: ReactNode;
  type?: "button" | "submit";
  /** Shows a spinner, says busy to screen readers and blocks taps. */
  loading?: boolean;
  disabled?: boolean;
  /** Red text on a plain button ("Call the plan off"). */
  danger?: boolean;
  onClick?: () => void;
  "aria-label"?: string;
};

/** The kit's button, for the cases its Button cannot do yet: submit a form, show it is busy. */
export function ActionButton({ children, type = "button", loading, disabled, danger, onClick, "aria-label": ariaLabel, ...look }: ActionButtonProps) {
  return (
    <button type={type} className={buttonClass(look, danger && "plw-danger")} disabled={disabled || loading} aria-busy={loading || undefined} aria-label={ariaLabel} onClick={onClick}>
      {buttonInner(children, look, loading)}
    </button>
  );
}

/** A link that looks like the kit's button. Navigation stays a link (new tab, crawlable). */
export function LinkButton({ href, children, external, "aria-label": ariaLabel, ...look }: ButtonLook & { href: string; children: ReactNode; external?: boolean; "aria-label"?: string }) {
  const cls = buttonClass(look, "plw-linkbtn");
  const inner = (
    <>
      {buttonInner(children, look)}
      {external ? <span className="plw-sr"> (opens in a new tab)</span> : null}
    </>
  );
  if (external) return <a className={cls} href={href} target="_blank" rel="noopener noreferrer" aria-label={ariaLabel}>{inner}</a>;
  return <Link className={cls} href={href} aria-label={ariaLabel}>{inner}</Link>;
}

/* ---------------- chips ---------------- */

/** A choice chip. `selected` is announced as pressed; leave it out for an action chip. */
export function Chip({ children, icon, selected, disabled, onClick, "aria-label": ariaLabel }: { children: ReactNode; icon?: IconName; selected?: boolean; disabled?: boolean; onClick?: () => void; "aria-label"?: string }) {
  return (
    <button type="button" className="plw-chip t-label" aria-label={ariaLabel} aria-pressed={selected === undefined ? undefined : selected} disabled={disabled} onClick={onClick}>
      {icon ? <Icon name={icon} size={17} /> : null}
      {children}
    </button>
  );
}

export function ChipRow({ children, label }: { children: ReactNode; label?: string }) {
  return <div className="plw-chips" role="group" aria-label={label}>{children}</div>;
}

/* ---------------- fields ---------------- */

export type TextFieldProps = Omit<InputHTMLAttributes<HTMLInputElement>, "size" | "className"> & {
  label: string;
  /** Hide the label visually but keep it for screen readers. */
  hideLabel?: boolean;
  error?: ReactNode;
  icon?: IconName;
  className?: string;
};

export function TextField({ label, hideLabel, error, icon, id, className, ...rest }: TextFieldProps) {
  const auto = useId();
  const inputId = id ?? `f${auto}`;
  const errId = error ? `${inputId}-err` : undefined;
  return (
    <div className={cx("plw-tf", className)}>
      <label htmlFor={inputId} className={hideLabel ? "plw-sr" : "plw-label t-overline"}>{label}</label>
      <div className={cx("plw-field", !!error && "plw-invalid")}>
        {icon ? <Icon name={icon} size={20} /> : null}
        <input id={inputId} className="plw-input t-body-lg" aria-invalid={error ? true : undefined} aria-describedby={errId} {...rest} />
      </div>
      {error ? <span id={errId} className="plw-field-error t-footnote"><Icon name="info" size={14} fill />{error}</span> : null}
    </div>
  );
}

export function Toggle({ checked, onChange, label, description, disabled }: { checked: boolean; onChange?: (v: boolean) => void; label: string; description?: string; disabled?: boolean }) {
  return (
    <label className="plw-toggle">
      <span className="plw-grow">
        <span className="t-label plw-block">{label}</span>
        {description ? <span className="t-footnote c-muted">{description}</span> : null}
      </span>
      <button type="button" role="switch" aria-checked={checked} aria-label={label} disabled={disabled} className="plw-switch" onClick={() => onChange?.(!checked)} />
    </label>
  );
}

/** Two or three choices in one track. Tabs: arrow keys, Home and End move and pick. */
export function SegmentedControl({ options, value, onChange, label }: { options: Array<{ value: string; label: string }>; value: string; onChange?: (v: string) => void; label: string }) {
  const refs = useRef<Array<HTMLButtonElement | null>>([]);
  const idx = Math.max(0, options.findIndex((o) => o.value === value));
  const onKeyDown = (e: KeyboardEvent) => {
    const step = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
    const to = e.key === "Home" ? 0 : e.key === "End" ? options.length - 1 : step ? (idx + step + options.length) % options.length : -1;
    if (to < 0) return;
    e.preventDefault();
    onChange?.(options[to]!.value);
    refs.current[to]?.focus();
  };
  return (
    <div className="plw-seg" role="tablist" aria-label={label} onKeyDown={onKeyDown}>
      {options.map((o, i) => (
        <button key={o.value} ref={(el) => { refs.current[i] = el; }} type="button" role="tab" aria-selected={o.value === value} tabIndex={o.value === value ? 0 : -1} className="plw-seg-opt t-label" onClick={() => onChange?.(o.value)}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

/* ---------------- notes and states ---------------- */

export type NoticeTone = "warning" | "success" | "dusk" | "plain" | "error";
const NOTICE_ICON: Record<NoticeTone, IconName> = { warning: "info", success: "seal-check", dusk: "info", plain: "info", error: "info" };

export function Notice({ tone = "plain", children }: { tone?: NoticeTone; children: ReactNode }) {
  return (
    <div className={`plw-notice plw-n-${tone}`} role={tone === "error" || tone === "warning" ? "alert" : "note"}>
      <Icon name={NOTICE_ICON[tone]} size={20} fill={tone !== "plain"} />
      <div className="t-body plw-grow">{children}</div>
    </div>
  );
}

/** A round icon badge. Decoration only: the words next to it carry the meaning. */
export function Disc({ icon, tone = "primary", size = 56 }: { icon: IconName; tone?: "primary" | "success" | "error" | "muted"; size?: number }) {
  return <span className={`plw-disc plw-disc-${tone}`} aria-hidden style={{ width: size, height: size }}><Icon name={icon} size={Math.round(size / 2)} /></span>;
}

/** The kit's empty state with the brand's words for that case. */
export function Empty({ kind, onAction, body }: { kind: EmptyKind; onAction?: () => void; body?: string }) {
  const c = EMPTY_COPY[kind];
  return <KitEmptyState title={c.title} body={body ?? c.body} action={c.action} onAction={onAction} icon={kind === "no-plans" ? "calendar-check" : "map-pin"} />;
}

/** Error state: calm, plain, announced to screen readers. The first action is tinted, so the
 * page's own main button stays the only filled one. */
export function ErrorState({ kind, onAction }: { kind: ErrorKind; onAction?: (index: number) => void }) {
  const c = ERROR_COPY[kind];
  return (
    <section className="plw-state" role="alert">
      <Disc icon="info" tone="error" />
      <h2 className="t-title-3">{c.title}</h2>
      <p className="t-body c-2">{c.body}</p>
      {onAction ? (
        <div className="plw-row plw-center">
          {c.actions.map((l, i) => <ActionButton key={l} kind={i === 0 ? "tinted" : "plain"} onClick={() => onAction(i)}>{l}</ActionButton>)}
        </div>
      ) : null}
    </section>
  );
}

/* ---------------- sheet ---------------- */

const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), select, textarea, [tabindex]:not([tabindex="-1"])';

/** The kit's sheet, plus what the old one did and the kit's does not yet: Tab stays inside it. */
export function Sheet({ children, ...rest }: SheetProps) {
  const box = useRef<HTMLDivElement>(null);
  const { open } = rest;
  useEffect(() => {
    if (!open) return;
    const onKey = (e: globalThis.KeyboardEvent) => {
      const dialog = box.current?.querySelector<HTMLElement>('[role="dialog"]');
      if (e.key !== "Tab" || !dialog) return;
      const items = [...dialog.querySelectorAll<HTMLElement>(FOCUSABLE)];
      if (!items.length) return;
      const first = items[0]!;
      const last = items[items.length - 1]!;
      if (e.shiftKey && (document.activeElement === first || document.activeElement === dialog)) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open]);
  return (
    <div ref={box} className="plw-sheet">
      <KitSheet {...rest}><div className="plw-sheet-body">{children}</div></KitSheet>
    </div>
  );
}

/* ---------------- plan parts ---------------- */

/** Dots for used pitches: "1 pitch left". */
export function PitchCounter({ used, total, note = `Everyone gets ${total}. Make it count.` }: { used: number; total: number; note?: string }) {
  const left = Math.max(0, total - used);
  return (
    <div className="plw-counter">
      <div className="plw-dots" aria-hidden>
        {Array.from({ length: total }, (_, i) => (
          <span key={i} className={i < used ? "plw-dot plw-dot-used" : "plw-dot"}><Icon name={i < used ? "check" : "plus"} size={14} /></span>
        ))}
      </div>
      <div className="plw-grow">
        <div className="t-label">{left === 0 ? "No pitches left" : `${left} pitch${left === 1 ? "" : "es"} left`}</div>
        <div className="t-footnote c-muted">{note}</div>
      </div>
    </div>
  );
}

/** Tilly speaking: her mark (the only Jacaranda on the page) and her line. */
export function TillyBubble({ children }: { children: ReactNode }) {
  return (
    <div className="plw-tilly">
      <span className="pl-tilly" aria-hidden><Icon name="sparkle" size={14} fill /></span>
      <div className="plw-tilly-bub t-body">
        <div className="plw-tilly-who t-overline">Tilly</div>
        {children}
      </div>
    </div>
  );
}

const THUMB_ICON: Record<string, IconName> = { food: "fork-knife", drinks: "moon-stars", nightlife: "moon-stars", music: "music-notes", events: "music-notes" };

/** The small picture slot of a pitch. Pitches carry no photo yet, so it shows the kind of place. */
export function Thumb({ category }: { category: string }) {
  return <span className="plw-thumb" aria-hidden><Icon name={THUMB_ICON[category] ?? "map-pin"} size={26} /></span>;
}
