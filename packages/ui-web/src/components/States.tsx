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

const errorIcon: Record<ErrorKind, IconName> = { network: "wifi-slash", "booking-failed": "calendar-x", "payment-declined": "warning-circle", broke: "warning-circle" };

export type ErrorStateProps = { kind: ErrorKind; onAction?: (index: number) => void; actions?: string[] };

/** Error state: calm, plain, one or two actions. Announced to screen readers. */
export function ErrorState({ kind, onAction, actions }: ErrorStateProps) {
  const c = ERROR_COPY[kind];
  const labels = actions ?? [...c.actions];
  return (
    <section className="tn-state" role="alert">
      <span className="tn-state-icon tn-state-icon-error" aria-hidden><Icon name={errorIcon[kind]} size={28} weight="fill" /></span>
      <Text variant="title-3" as="h2">{c.title}</Text>
      <Text variant="body" color="text-2">{c.body}</Text>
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
