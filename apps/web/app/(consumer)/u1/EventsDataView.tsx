// pu1b (U1 `events`, `events-empty`, `events-stale`, `events-source-off`, `events-error`, `event`, and
// the undrawn events offline state): events on the full data, by Nairobi day, from now to 14 days ahead.
// The rules (window, chips, paused ticket seller, stale run, saved lists) are buildEventsList's.
import Link from "next/link";
import { Badge, EmptyState, Illustration, Notice, Text } from "@tonightly/ui-web";
import { EVENT_CHIPS, buildEventView, buildEventsList, type EventChip } from "@tonightly/contracts";
import { ButtonLink, ChipLink } from "@/src/consumer/components/links";
import { ReportProblem } from "@/src/consumer/components/PlaceActions";
import { LinkWait } from "@/src/consumer/lib/LinkWait";
import "../explore/motion.css";
import type { U1Data } from "../_lib/u1/load";
import { eventHref, placeHref } from "./PlaceDataView";
import { CardGrow } from "../explore/CardGrow";

const LIST = { listStyle: "none", padding: 0, margin: 0 } as const;

export const eventChipOf = (v: unknown): EventChip => (typeof v === "string" && Object.hasOwn(EVENT_CHIPS, v) ? (v as EventChip) : "next14");
export const eventsHref = (chip: EventChip) => (chip === "next14" ? "/u1/events" : `/u1/events?chip=${chip}`);

export function EventsView({ data, chip, now }: { data: U1Data; chip: EventChip; now: Date }) {
  return (
    <div className="c-wrap" data-testid="events-page">
      <div className="c-toolbar">
        <Link href="/">Back to Today</Link>
        <Text variant="title-1" as="h1">What&apos;s on</Text>
        <nav className="tn-chips" aria-label="Places or events">
          <ChipLink href="/trending" size="sm">Places</ChipLink>
          <ChipLink href="/u1/events" selected size="sm">Events</ChipLink>
        </nav>
        <nav className="tn-chips tn-chips-scroll" aria-label="Which events">
          {(Object.keys(EVENT_CHIPS) as EventChip[]).map((c) => <ChipLink key={c} href={eventsHref(c)} selected={c === chip} size="sm">{EVENT_CHIPS[c]}</ChipLink>)}
        </nav>
      </div>
      <div style={{ marginTop: "1rem" }}><Body data={data} chip={chip} now={now} /></div>
      <CardGrow />
    </div>
  );
}

function Body({ data, chip, now }: { data: U1Data; chip: EventChip; now: Date }) {
  if (data.status !== "ready") {
    return (
      <section role="alert" data-state="events-error">
        <Text variant="title-3" as="h2">Events didn&apos;t load. Check your connection, then try again.</Text>
        <div style={{ marginTop: "0.75rem" }}><ButtonLink href={eventsHref(chip)} size="sm">Try again</ButtonLink></div>
      </section>
    );
  }
  const l = buildEventsList({ events: data.events, registry: data.registry, runFinishedAt: data.runFinishedAt, now, chip, savedAt: data.savedAt });
  if (l.state === "empty") {
    return (
      <section data-state="events-empty">
        <EmptyState kind="no-results" title={l.title} body={l.body} />
        {l.action ? <div style={{ marginTop: "0.75rem" }}><ButtonLink href={eventsHref(l.action)} size="sm">See the next 14 days</ButtonLink></div> : null}
      </section>
    );
  }
  const state = l.state === "source-off" ? "events-source-off" : data.savedAt ? "events-offline" : l.staleLine ? "events-stale" : "events";
  return (
    <section data-state={state} aria-label="Events">
      {l.state === "source-off" ? <Notice tone="dusk">{l.body} <Link href="/sources">Sources</Link></Notice> : null}
      {l.state === "ready" && l.pausedNote ? <Notice tone="dusk">{l.pausedNote} <Link href="/sources">Sources</Link></Notice> : null}
      {l.staleLine ? <Notice tone="warning" icon="clock">{l.staleLine}</Notice> : null}
      <Text variant="caption" color={l.staleLine ? "warning" : "muted"} as="p" style={{ margin: "0.5rem 0" }}>{l.headLine}</Text>
      {l.days.map((d) => (
        <section key={d.key} aria-label={d.label} style={{ marginTop: "1rem" }}>
          <Text variant="title-3" as="h2">{d.label}</Text>
          <ul style={LIST} className="tn-card">
            {d.rows.map((r) => (
              <li key={r.id}>
                <Link href={eventHref(r.id)} className="c-rowlink">
                  <Text variant="label" as="span" style={{ minWidth: "4.5rem" }}>{r.time}</Text>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <Text variant="label" as="span">{r.name}</Text>
                    <Text variant="caption" color="muted" as="p">{r.venueName} · {r.price} · {r.source}</Text>
                  </div>
                  {r.tag ? <Badge tone="warning">{r.tag}</Badge> : null}
                  <LinkWait />
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </section>
  );
}

export function EventPageView({ data, eventId, now }: { data: U1Data; eventId: string; now: Date }) {
  const e = data.status === "ready" ? data.events.find((x) => x.id === eventId) : undefined;
  const v = e && data.status === "ready" ? buildEventView(e, data.registry, now, "start", data.runFinishedAt) : null;
  if (!v) {
    return (
      <div className="c-wrap" data-testid="event-page" data-state="event-missing">
        <Link href="/u1/events">Back to What&apos;s on</Link>
        <section role="alert" style={{ marginTop: "1rem" }}>
          <Text variant="title-3" as="h2">{data.status === "ready" ? "This event isn't listed now." : "This event didn't load."}</Text>
          <Text variant="body" color="text-2" as="p">{data.status === "ready" ? "It may have started, or its source is paused." : "Check your connection, then try again."}</Text>
          <div style={{ marginTop: "0.75rem" }}><ButtonLink href="/u1/events" size="sm">See what&apos;s on</ButtonLink></div>
        </section>
      </div>
    );
  }
  return (
    <div className="c-wrap" data-testid="event-page" data-state="event">
      <Link href="/u1/events">Back to What&apos;s on</Link>
      <div style={{ marginTop: "0.75rem" }}><Illustration kind="music" /></div>
      <Text variant="title-1" as="h1" className="c-grow-to" style={{ marginTop: "0.75rem" }}>{v.name}</Text>
      <Text variant="body" color="text-2" as="p">{v.when}</Text>
      {v.staleLine ? <div style={{ marginTop: "0.5rem" }}><Notice tone="warning" icon="clock">{v.staleLine}</Notice></div> : null}
      <div className="c-row" style={{ gap: "0.5rem", marginTop: "0.4rem" }}>
        {v.tag ? <Badge tone="warning">{v.tag}</Badge> : null}
        <Badge tone="success">{v.checked}</Badge>
      </div>
      <div className="c-row" style={{ gap: "0.5rem", marginTop: "1rem" }}>
        <ButtonLink href="/plans/new" size="sm">Add to plan</ButtonLink>
        {v.ticketUrl ? <ButtonLink href={v.ticketUrl} size="sm" variant="secondary" icon="ticket" external>Get tickets</ButtonLink> : null}
      </div>
      <ul style={{ ...LIST, marginTop: "1rem" }} className="tn-card">
        <li className="c-row-between" style={{ padding: "0.6rem 1rem" }}><Text variant="label" as="span">Price</Text><Text as="span">{v.price}</Text></li>
        {v.placeId ? (
          <li>
            <Link href={placeHref(v.placeId)} className="c-rowlink" style={{ padding: "0.6rem 1rem", justifyContent: "space-between" }}>
              <Text variant="label" as="span">Venue</Text>
              <span style={{ color: "var(--primary-text)", textDecoration: "underline" }}>{v.venueName}</span>
              <LinkWait />
            </Link>
          </li>
        ) : (
          <li className="c-row-between" style={{ padding: "0.6rem 1rem" }}><Text variant="label" as="span">Venue</Text><Text as="span">{v.venueName}</Text></li>
        )}
        <li className="c-row-between" style={{ padding: "0.6rem 1rem" }}><Text variant="label" as="span">Source</Text><Text variant="caption" color="muted" as="span">{v.source}</Text></li>
      </ul>
      {v.ticketUrl ? <Text variant="caption" color="muted" as="p" style={{ marginTop: "0.5rem" }}>Tickets are sold on the seller&apos;s page, not by Plansy.</Text> : null}
      <div style={{ marginTop: "0.5rem" }}><ReportProblem name={v.name} target={{ kind: "event", id: eventId }} /></div>
      <CardGrow />
    </div>
  );
}
