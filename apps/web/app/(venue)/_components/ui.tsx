"use client";
/**
 * Small layout pieces built from kit components. Where the kit has no control (select, text area,
 * checkbox, file picker) the native element is styled with kit tokens in venue.css (request to B10).
 */
import Link from "next/link";
import { useId, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from "react";
import { Icon, Notice, RowSkeleton, Skeleton, Text, type ButtonVariant, type IconName } from "@tonightly/ui-web";
import { NOT_OPEN, opensSoonLine } from "../_lib/errors";

export function Section({ id, title, aside, intro, children, tone }: { id?: string; title: string; aside?: ReactNode; intro?: ReactNode; children: ReactNode; tone?: "warn" }) {
  const h = useId();
  return (
    <section id={id} className={`v-card${tone === "warn" ? " v-card-warn" : ""}`} aria-labelledby={h}>
      <div className="v-card-head">
        <Text variant="title-3" as="h2" id={h}>{title}</Text>
        {aside ? <div className="v-card-aside">{aside}</div> : null}
      </div>
      {intro ? <Text variant="caption" color="muted" as="p" className="v-card-intro">{intro}</Text> : null}
      {children}
    </section>
  );
}

/** Something on its way, in the shape of what is coming: a form, or a list. Still, and the words are for screen readers. */
export function Loading({ label = "Loading", shape = "form" }: { label?: string; shape?: "form" | "rows" }) {
  return (
    <div className="v-loading" role="status" aria-live="polite">
      <span className="tn-sr">{label}…</span>
      {shape === "rows" ? <SkeletonRows /> : (
        <>
          <Skeleton width="45%" height={24} />
          {[0, 1, 2].map((i) => (
            <div key={i} className="v-skel-field" aria-hidden>
              <Skeleton width="30%" height={14} />
              <Skeleton height={52} radius={16} />
            </div>
          ))}
          <Skeleton width="40%" height={48} radius={999} />
        </>
      )}
    </div>
  );
}

export function SkeletonRows() {
  return <>{[0, 1, 2].map((i) => <RowSkeleton key={i} />)}</>;
}

export function OpensSoon({ what }: { what: string }) {
  return (
    <Notice tone="dusk" icon="clock">
      <b>{opensSoonLine(what)}</b> {NOT_OPEN.replace("This part of the venue page opens soon. ", "")}
    </Notice>
  );
}

export function FieldError({ id, children }: { id?: string; children: ReactNode }) {
  return (
    <span id={id} className="tn-field-error" role="alert">
      <Icon name="warning-circle" size={14} weight="fill" />
      {children}
    </span>
  );
}

/** A labelled native select in the kit's field style. */
export function Select({ label, hint, error, children, ...rest }: SelectHTMLAttributes<HTMLSelectElement> & { label: string; hint?: string; error?: string }) {
  const id = useId();
  return (
    <div className="tn-field">
      <label htmlFor={id} className="tn-field-label">{label}</label>
      <select id={id} className="v-select" aria-invalid={error ? true : undefined} aria-describedby={error ? `${id}-e` : hint ? `${id}-h` : undefined} {...rest}>
        {children}
      </select>
      {error ? <FieldError id={`${id}-e`}>{error}</FieldError> : hint ? <span id={`${id}-h`} className="tn-field-hint">{hint}</span> : null}
    </div>
  );
}

/** A labelled text area in the kit's field style, with a character count. */
export function TextArea({ label, hint, error, max, value, ...rest }: TextareaHTMLAttributes<HTMLTextAreaElement> & { label: string; hint?: string; error?: string; max?: number; value: string }) {
  const id = useId();
  const over = max !== undefined && value.length > max;
  return (
    <div className="tn-field">
      <label htmlFor={id} className="tn-field-label">{label}</label>
      <textarea id={id} className={`v-textarea${error || over ? " v-invalid" : ""}`} value={value} aria-invalid={error || over ? true : undefined}
        aria-describedby={`${id}-h`} {...rest} />
      <span id={`${id}-h`} className="v-textarea-foot">
        {error ? <FieldError>{error}</FieldError> : <span className="tn-field-hint">{hint ?? ""}</span>}
        {max !== undefined ? <span className={`tn-t-caption ${over ? "tn-c-error" : "tn-c-muted"}`}>{value.length}/{max}</span> : null}
      </span>
    </div>
  );
}

export function Check({ checked, onChange, children, disabled }: { checked: boolean; onChange: (v: boolean) => void; children: ReactNode; disabled?: boolean }) {
  return (
    <label className={`v-check${disabled ? " v-check-off" : ""}`}>
      <input type="checkbox" checked={checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} />
      <span className="tn-t-body">{children}</span>
    </label>
  );
}

/** A small "where this came from" line under a field. */
export function SourceNote({ source }: { source?: { kind: string; label: string; at: string | null } }) {
  if (!source) return null;
  return (
    <span className={`v-src ${source.kind === "venue" ? "v-src-venue" : ""}`}>
      <Icon name={source.kind === "venue" ? "seal-check" : "link"} size={13} weight={source.kind === "venue" ? "fill" : "regular"} />
      {source.kind === "venue" ? "Set by you" : `From ${source.label}`}
    </span>
  );
}

/** A saved/failed line that screen readers hear. */
export function Status({ state }: { state: { kind: "idle" } | { kind: "saved"; text: string } | { kind: "error"; text: string } }) {
  return (
    <p className={`v-status tn-t-caption ${state.kind === "error" ? "tn-c-error" : "tn-c-success"}`} role={state.kind === "error" ? "alert" : "status"}>
      {state.kind === "idle" ? "" : state.text}
    </p>
  );
}

/** A link that looks like the kit's Button (navigation must stay a link). Same classes as B18's. */
export function ButtonLink({ href, children, icon, variant = "primary", size = "lg", full, external, className }: { href: string; children: ReactNode; icon?: IconName; variant?: ButtonVariant; size?: "lg" | "sm" | "xs"; full?: boolean; external?: boolean; className?: string }) {
  const cls = ["tn-btn", variant !== "primary" && `tn-btn-${variant}`, size !== "lg" && `tn-btn-${size}`, full && "tn-btn-full", className].filter(Boolean).join(" ");
  const inner = (
    <>
      {icon ? <Icon name={icon} weight="fill" size={size === "xs" ? 16 : 20} /> : null}
      <span>{children}</span>
      {external ? <span className="tn-sr"> (opens in a new tab)</span> : null}
    </>
  );
  if (external) return <a className={cls} href={href} target="_blank" rel="noopener noreferrer">{inner}</a>;
  return <Link className={cls} href={href}>{inner}</Link>;
}
