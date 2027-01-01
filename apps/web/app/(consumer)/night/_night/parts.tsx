// Small pieces shared by the night page and Square up: the four page states and a card.
import type { ReactNode } from "react";
import { Button, CrewArt, Icon, Skeleton, Text } from "@tonightly/ui-web";
import { ButtonLink } from "@/src/consumer/components/links";

export function Section({ id, title, note, children }: { id: string; title: string; note?: string; children: ReactNode }) {
  return (
    <section className="c-panel-flat" aria-labelledby={`${id}-h`}>
      <Text variant="title-3" as="h2" id={`${id}-h`}>{title}</Text>
      {note ? <Text variant="caption" color="muted" as="p" style={{ marginTop: 2 }}>{note}</Text> : null}
      <div style={{ marginTop: "0.875rem" }}>{children}</div>
    </section>
  );
}

/** Waiting for the first answer: the page's own shape (its heading and two columns), so nothing moves
 *  when it lands. The words are for screen readers. */
export function LoadingState({ label }: { label: string }) {
  return (
    <div className="c-wrap nt-page c-stack" role="status" aria-busy="true" data-state="loading">
      <span className="tn-sr">{label}</span>
      <div className="nt-head"><Skeleton width="60%" height={32} /><Skeleton width="40%" height={20} /></div>
      <div className="nt-grid">
        <div className="nt-col"><Skeleton height={220} radius={16} /><Skeleton height={200} radius={16} /></div>
        <div className="nt-col"><Skeleton height={260} radius={16} /></div>
      </div>
    </div>
  );
}

/** Nothing to show yet, and why. */
export function EmptyBlock({ title, body, action }: { title: string; body: string; action?: ReactNode }) {
  return (
    <section className="c-wrap c-narrow nt-state" data-state="empty" aria-label={title}>
      <CrewArt width={150} />
      <Text variant="title-2" as="h2">{title}</Text>
      <Text variant="body" color="text-2" as="p">{body}</Text>
      {action}
    </section>
  );
}

/** Not in this plan, or no such plan. Says nothing about the plan itself. */
export function NoAccess() {
  return (
    <EmptyBlock
      title="We can't find that plan"
      body="Plans are private to the people in them. If a friend sent you here, ask them to add you, or sign in with the number they used."
      action={<ButtonLink href="/plans" variant="secondary">Your plans</ButtonLink>}
    />
  );
}

const SAFE = "Your votes and plans are safe.";
/** What load.ts says when it knows no more than that it failed: the title says that already. */
const GENERAL = "That didn't work on our side. Try again in a moment.";

/** The call failed: what happened, and what is safe. `offline` means no connection. One button tries again. */
export function ProblemBlock({ offline, message, onRetry, title }: { offline: boolean; message: string; onRetry: () => void; title?: string }) {
  return (
    <section className="c-wrap c-narrow nt-state" role="alert" data-state={offline ? "offline" : "error"}>
      <span className="tn-state-icon tn-state-icon-error" aria-hidden><Icon name={offline ? "wifi-slash" : "warning-circle"} size={28} weight="fill" /></span>
      <Text variant="title-2" as="h2">{title ?? (offline ? "You're offline" : "We couldn't load this plan")}</Text>
      <Text variant="body" color="text-2" as="p">{offline ? message : message === GENERAL ? SAFE : `${message} ${SAFE}`}</Text>
      <Button size="sm" onClick={onRetry}>Try again</Button>
    </section>
  );
}
