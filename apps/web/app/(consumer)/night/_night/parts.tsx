// Small pieces shared by the night page and Square up: the four page states and a card.
import type { ReactNode } from "react";
import { Button, CrewArt, Icon, Text } from "@tonightly/ui-web";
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

/** Waiting for the first answer. */
export function LoadingState({ label }: { label: string }) {
  return (
    <div className="c-wrap c-narrow nt-state" role="status" aria-busy="true" data-state="loading">
      <span className="tn-spinner tn-spinner-primary" aria-hidden />
      <Text variant="body" color="muted" as="p">{label}</Text>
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

/** The call failed. `offline` means no connection. One button tries again. */
export function ProblemBlock({ offline, message, onRetry }: { offline: boolean; message: string; onRetry: () => void }) {
  return (
    <section className="c-wrap c-narrow nt-state" role="alert" data-state={offline ? "offline" : "error"}>
      <span className="tn-state-icon tn-state-icon-error" aria-hidden><Icon name={offline ? "wifi-slash" : "warning-circle"} size={28} weight="fill" /></span>
      <Text variant="title-2" as="h2">{offline ? "You're offline" : "Something went wrong"}</Text>
      <Text variant="body" color="text-2" as="p">{message}</Text>
      <Button size="sm" onClick={onRetry}>Try again</Button>
    </section>
  );
}
