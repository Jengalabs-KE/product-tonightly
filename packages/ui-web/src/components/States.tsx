import type { ReactNode } from "react";
import { Button } from "./Button";
import { Icon, type IconName } from "./Icon";
import { Text } from "./Text";
import { EMPTY_COPY, ERROR_COPY, type EmptyKind, type ErrorKind } from "../lib/copy";

export type EmptyStateProps = { kind: EmptyKind; onAction?: () => void; title?: string; body?: string; action?: string };

const emptyIcon: Record<EmptyKind, IconName> = { "no-plans": "moon-stars", "quiet-feed": "users-three", "no-results": "magnifying-glass", "blank-huddle": "map-pin" };

/** Empty state: one neutral glyph on a 64 px quiet disc, the brand copy, one button. No illustration (design fix spec rule 8). */
export function EmptyState({ kind, onAction, title, body, action }: EmptyStateProps) {
  const c = EMPTY_COPY[kind];
  return (
    <section className="tn-state" aria-label={title ?? c.title}>
      <span className="tn-state-icon tn-state-disc" aria-hidden><Icon name={emptyIcon[kind]} size={28} /></span>
      <Text variant="title-3" as="h2">{title ?? c.title}</Text>
      <Text variant="body" color="text-2">{body ?? c.body}</Text>
      {onAction ? <div className="tn-state-actions"><Button size="sm" onClick={onAction}>{action ?? c.action}</Button></div> : null}
    </section>
  );
}

/** One grey block in the shape of what is coming. Still on purpose: nothing pulses or shimmers. */
export function Skeleton({ width = "100%", height, radius = 8 }: { width?: number | string; height: number | string; radius?: number | string }) {
  return <span className="tn-skel" aria-hidden style={{ width, height, borderRadius: radius }} />;
}

/** A list row on its way: a picture and two lines. */
export function RowSkeleton() {
  return (
    <div className="tn-row tn-skel-row" aria-hidden>
      <Skeleton width={48} height={48} radius={12} />
      <div className="tn-col tn-grow" style={{ gap: 8 }}><Skeleton width="70%" height={14} /><Skeleton width="45%" height={12} /></div>
    </div>
  );
}

/** A card on its way: a picture, a name and one line. */
export function CardSkeleton({ height = 120 }: { height?: number }) {
  return (
    <div className="tn-card tn-card-flat" aria-hidden>
      <Skeleton height={height} radius={0} />
      <div className="tn-card-body tn-col" style={{ gap: 8 }}><Skeleton width="60%" height={16} /><Skeleton width="80%" height={12} /></div>
    </div>
  );
}

/** A whole page on its way: its title, one card and a few rows. Announced once as loading. */
export function PageSkeleton({ label = "Loading", rows = 3 }: { label?: string; rows?: number }) {
  return (
    <div className="tn-col" role="progressbar" aria-label={label} aria-busy="true" style={{ gap: 20 }}>
      <div className="tn-col" style={{ gap: 10 }} aria-hidden><Skeleton width="50%" height={32} /><Skeleton width="75%" height={16} /></div>
      <CardSkeleton />
      {Array.from({ length: rows }, (_, i) => <RowSkeleton key={i} />)}
    </div>
  );
}

const errorIcon: Record<ErrorKind, IconName> = { network: "wifi-slash", "booking-failed": "calendar-x", "payment-declined": "warning-circle", broke: "warning-circle" };

export type ErrorStateProps = {
  kind: ErrorKind;
  onAction?: (index: number) => void;
  actions?: string[];
  /** What happened, by its name: "We couldn't load Today". */
  title?: string;
  /** What is safe. */
  body?: string;
  /** The way on when it is a link and not a button (a page drawn on the server). */
  children?: ReactNode;
};

/** Error state: calm, plain, one or two actions. Announced to screen readers. */
export function ErrorState({ kind, onAction, actions, title, body, children }: ErrorStateProps) {
  const c = ERROR_COPY[kind];
  const labels = actions ?? [...c.actions];
  return (
    <section className="tn-state" role="alert">
      <span className="tn-state-icon tn-state-icon-error" aria-hidden><Icon name={errorIcon[kind]} size={28} weight="fill" /></span>
      <Text variant="title-3" as="h2">{title ?? c.title}</Text>
      <Text variant="body" color="text-2">{body ?? c.body}</Text>
      {children ? <div className="tn-state-actions">{children}</div> : null}
      {onAction ? (
        <div className="tn-state-actions">
          {labels.map((l, i) => (
            <Button key={l} size="sm" variant={i === 0 ? "primary" : "ghost"} onClick={() => onAction(i)}>{l}</Button>
          ))}
        </div>
      ) : null}
    </section>
  );
}
