// The night page (docs/product/11 screen 33), the same as the phone's: where, when, who, directions,
// ride links, "We're here", the home-safe tap, share my plan, and the way into Square up.
// Pure: it draws what it is given. NightPage.tsx loads the data and passes it in.
//
// One filled button at a time:
// - before the night: "Directions" (none when the event is off or the place is shut);
// - from its start until the morning: "I'm home safe", at the top, with "Ask the crew" under it;
//   once you're home, "Ask the crew" while somebody isn't, else "Square up" when the night is over;
// - from the morning on: "Square up", with home safe right under it.
import { eventStatusWord, placeShutNotice, type NightView as Marks } from "@tonightly/contracts";
import type { ReactNode } from "react";
import Link from "next/link";
import { Button, Chip, ChipRow, Icon, Notice, Text } from "@tonightly/ui-web";
import { ButtonLink } from "@/src/consumer/components/links";
import { clock, dayLabel } from "@/src/consumer/lib/format";
import { DEFAULT_TRAVEL_MIN, TRAVEL_CHOICES, isOff, isOver, phaseLine, whoLine, type NightCard, type NightPhase } from "./card";
import { directionsUrl, googleCalendarUrl, rideLinks, sharePlanMessage, shareTripMessage, smsUrl, telUrl, whatsappShareUrl, whatsappToUrl } from "./links";
import { askOffer } from "./load";
import { Section } from "./parts";

export interface NightViewProps {
  card: NightCard;
  now: number;
  phase: NightPhase;
  /** The trip time the person picked, or null for the default. */
  travelMin: number | null;
  onTravel: (min: number) => void;
  /** Who is here and who is home safe; null until the first read, or when there is none to show. */
  marks: Marks | null;
  marksError: string | null;
  onRetryMarks: () => void;
  onHere: () => void;
  hereBusy: boolean;
  onHomeSafe: () => void;
  homeSafeBusy: boolean;
  /** A failed tap, in words. */
  tapError: string | null;
  /** "Home safe?" to the crew (T42). Not offered without it. */
  onAskCrew?: () => void;
  askBusy?: boolean;
  /** What the last ask did, in words. */
  askNote?: { text: string; sent: boolean } | null;
  /** When the card on screen was saved on this browser (no connection); null when it is live. */
  savedNote: string | null;
  /** pt41: the shared album, shown under Afterwards once the plan has happened (Album.tsx). */
  album?: ReactNode;
}

/** What is true about the table. Nothing here says that Plansy booked it. Null: nothing to say. */
function bookingWords(card: NightCard, over: boolean): string | null {
  if (card.status === "booked") return card.timeFrom === "booking" && card.startMs !== null ? `The table is booked for ${clock(card.startMs, card.tz)}.` : "The table is booked.";
  if (card.status === "booking") return "The venue has been asked. No table is confirmed yet.";
  // The night is over: a table, if there was one, is on the plan. The link says so.
  if (card.status === "happened") return null;
  // The note says why this one can't be booked, so it stands in place of asking you to call.
  return over || card.venue?.bookingNote ? "No table is booked." : "No table is booked. To book one, message or call the venue yourself.";
}

/** A row that opens: what is there, but not needed first. */
function Fold({ title, children }: { title: string; children: ReactNode }) {
  return (
    <details className="nt-fold">
      <summary className="tn-focus"><span>{title}</span><Icon name="caret-right" size={18} /></summary>
      <div className="nt-fold-in nt-tight">{children}</div>
    </details>
  );
}

export function NightView(p: NightViewProps) {
  const { card, phase } = p;
  const v = card.venue;
  const line = phaseLine(card, phase, p.now, p.travelMin);
  const calledOff = phase === "called_off";
  const changed = calledOff ? null : eventStatusWord(card.eventStatus);
  const decided = phase !== "not_decided";
  const afterNight = isOver(phase);
  const organiser = card.people.find((x) => x.organiser);
  const closed = calledOff || afterNight || !v ? null : placeShutNotice(v.name, card.placeStatus, organiser?.me ? undefined : organiser?.name ?? "the organiser");
  const onTheNight = !calledOff && (phase === "soon" || phase === "on" || afterNight);
  // Going home (T42): once the night is under way or just over. Ride apps open with no drop-off.
  const goingHome = !calledOff && (phase === "on" || phase === "after");
  const nameOf = (id: string) => (id === card.myId ? "You" : card.people.find((x) => x.id === id)?.name ?? "A friend");
  const me = card.people.find((x) => x.me);
  const shareText = sharePlanMessage(card, me?.name ?? null);
  const tripText = shareTripMessage(v?.name ?? null, me?.name ?? null);
  const cal = googleCalendarUrl(card);
  const live = p.savedNote === null;
  // "Home safe?" to the crew (T42): once the night has started, live, and only while someone is not home yet.
  const askable = live && !!p.onAskCrew && !calledOff && (phase === "on" || phase === "after" || phase === "morning");
  const ask = askOffer(card.people, p.marks, p.now);

  // Until the morning people are still on their way home: this comes before everything else.
  const safetyFirst = !calledOff && (phase === "on" || phase === "after");
  const amHome = !!p.marks?.me.homeSafeAt;
  const canAsk = askable && ask.kind === "ready";
  // Over: nobody is still going.
  const coming = afterNight ? whoLine(card).replace(" going", " in") : whoLine(card);
  const main: "directions" | "home" | "ask" | "square" | null = calledOff ? null
    : safetyFirst ? (!amHome && live ? "home" : canAsk ? "ask" : phase === "after" ? "square" : null)
    : afterNight ? "square"
    : v && !isOff(card) ? "directions" : null;
  const booking = bookingWords(card, afterNight);

  const onNight = onTheNight ? (
    <Section key="onthenight" id="onthenight" title="On the night">
      <div className="c-stack nt-tight" data-testid="on-the-night">
        {afterNight || phase === "on" ? (
          amHome ? (
            <Notice tone="success" icon="check-circle">You&apos;re home. Your crew can see it.</Notice>
          ) : live ? (
            <Button full variant={main === "home" ? "primary" : "secondary"} loading={p.homeSafeBusy} onClick={p.onHomeSafe} icon="moon-stars">I&apos;m home safe</Button>
          ) : null
        ) : null}
        {canAsk && ask.kind === "ready" ? (
          <div className="c-stack nt-tight" data-testid="ask-crew">
            <Button full variant={main === "ask" ? "primary" : "secondary"} loading={!!p.askBusy} onClick={p.onAskCrew}>Ask the crew: home safe?</Button>
            <Text variant="caption" color="muted" as="p">A Plansy notification to the {ask.notHome === 1 ? "friend" : `${ask.notHome} friends`} with the app still in who haven&apos;t said they&apos;re home. It reaches them only if their notifications are on.{ask.guests ? " Guests without the app aren't asked: message them yourself." : ""} Plansy doesn&apos;t check on anyone by itself.</Text>
          </div>
        ) : null}
        {askable && ask.kind === "guests" ? (
          <div data-testid="ask-guests"><Text variant="caption" color="muted" as="p">Guests without the app aren&apos;t asked: message them yourself.</Text></div>
        ) : null}
        {askable && ask.kind === "wait" && !p.askNote ? (
          <div data-testid="ask-wait"><Text variant="caption" color="muted" as="p">Your crew was asked at {clock(ask.lastAt, card.tz)}. You can ask again at {clock(ask.nextAt, card.tz)}.</Text></div>
        ) : null}
        {p.askNote ? <div data-testid="ask-note"><Notice tone={p.askNote.sent ? "success" : "plain"}>{p.askNote.text}</Notice></div> : null}
        {p.tapError ? <Notice tone="error">{p.tapError}</Notice> : null}
        {p.marks && p.marks.homeSafe.length ? <div data-testid="home-safe-list"><Text variant="caption" color="muted" as="p">Home safe: {p.marks.homeSafe.map((x) => nameOf(x.userId)).join(", ")}</Text></div> : null}
        {p.marks?.me.hereAt ? (
          <Notice tone="success" icon="check-circle">You&apos;re here. Your crew can see it.</Notice>
        ) : (phase === "soon" || phase === "on") && live ? (
          <Button full variant="secondary" loading={p.hereBusy} onClick={p.onHere} icon="map-pin">We&apos;re here</Button>
        ) : null}
        {p.marks && p.marks.here.length ? <div data-testid="here-list"><Text variant="caption" color="muted" as="p">Here now: {p.marks.here.map((x) => nameOf(x.userId)).join(", ")}</Text></div> : null}
        {p.marksError && live ? (
          <div className="c-stack nt-tight" data-testid="marks-error">
            <Notice tone="warning" icon="wifi-slash">Can&apos;t check who&apos;s here right now.</Notice>
            <div><Button size="sm" variant="secondary" onClick={p.onRetryMarks}>Try again</Button></div>
          </div>
        ) : null}
        <Text variant="caption" color="muted" as="p">Words only. Plansy never asks where you are.</Text>
      </div>
    </Section>
  ) : null;

  const nightCard = (
    <section key="card" className="c-panel-flat c-stack" aria-labelledby="nv-h" data-testid="night-card">
      <div>
        <Text variant="caption" color="muted" as="p" className="nt-kicker">{card.timeFrom === "booking" ? "Booked for" : card.timeFrom === "window" ? "Planned for" : "Starts"}{card.startMs !== null ? ` ${dayLabel(card.startMs, card.tz)}` : ""}</Text>
        <Text variant="title-2" as="h2" id="nv-h" className="nt-venue">{v?.name ?? (calledOff ? "No place was chosen" : "Place to be confirmed")}</Text>
        <Text variant="body" color="text-2" as="p">
          {[card.startMs !== null ? `${card.timeFrom === "window" ? "From " : ""}${clock(card.startMs, card.tz)}` : null, calledOff ? null : coming].filter(Boolean).join(" · ")}
        </Text>
      </div>
      {changed ? <div data-testid="event-changed"><Notice tone="warning">{changed}. The event page says so now. Check before you go.</Notice></div> : null}
      {closed ? <div data-testid="place-closed"><Notice tone="warning">{closed}</Notice></div> : null}
      {line ? (
        <div className="nt-phase" data-testid="phase-line">
          <Text variant="label" as="p">{line.text}</Text>
        </div>
      ) : null}
      {main === "directions" && v ? <ButtonLink href={directionsUrl(v)} external icon="navigation-arrow" full>{line?.leaveNow ? "Leave now: directions" : "Directions"}</ButtonLink> : null}
      {calledOff ? null : (
        <div data-testid="booking-block">
          {booking ? <Text variant="caption" color="muted" as="p">{booking}</Text> : null}
          {v?.bookingNote ? <Text variant="caption" color="muted" as="p">{v.bookingNote}</Text> : null}
          {card.status === "booked" || card.status === "booking" ? (
            <Link className="nt-link" href={`/plans/${card.planId}/booking`}>See the booking</Link>
          ) : card.status === "happened" ? (
            <Link className="nt-link" href={`/plans/${card.planId}`}>See the plan and any booking</Link>
          ) : null}
        </div>
      )}
    </section>
  );

  const rides = v && !closed ? (
    <>
      <div className="nt-actions">
        {rideLinks(v).map((r) => (
          <ButtonLink key={r.key} href={r.url} external variant="secondary" size="sm" icon="car-simple" className={r.fillsDropOff ? "nt-wide" : undefined}>
            {r.fillsDropOff ? `${r.label} to ${v.name}` : `Open ${r.label}`}
          </ButtonLink>
        ))}
      </div>
      <Text variant="caption" color="muted" as="p">
        Bolt and Little open without the drop-off, so type {v.address ? `"${v.address}"` : `"${v.name}"`}. These are plain links to other apps: Plansy books nothing and takes nothing.
      </Text>
    </>
  ) : null;
  const wayThere = v && !calledOff ? (
    <>
      <div className="nt-actions">
        {main === "directions" ? null : <ButtonLink href={directionsUrl(v)} external variant="secondary" size="sm" icon="navigation-arrow">Google Maps</ButtonLink>}
        <ButtonLink href={directionsUrl(v, "apple")} external variant="secondary" size="sm" icon="map-pin">Apple Maps</ButtonLink>
        {v.phone ? <ButtonLink href={telUrl(v.phone)} variant="secondary" size="sm" icon="device-mobile">Call the venue</ButtonLink> : null}
        {v.whatsapp ? <ButtonLink href={whatsappToUrl(v.whatsapp, `Hi ${v.name}, we have a plan with you tonight. Could you confirm?`)} external variant="secondary" size="sm" icon="whatsapp-logo">Message the venue</ButtonLink> : null}
        {cal ? <ButtonLink href={cal} external variant="secondary" size="sm" icon="clock">Add to calendar</ButtonLink> : null}
      </div>
      {rides ? (afterNight ? rides : <Fold title="Get a ride">{rides}</Fold>) : null}
      {v.credits.length ? <Text variant="caption" color="muted" as="p">Place details: {v.credits.join(", ")}</Text> : null}
    </>
  ) : null;
  const address = v?.address ?? "No address listed yet. The map link searches by name.";
  // The night is over: the way there is still here, folded.
  const getting = !wayThere ? null : afterNight ? (
    <section key="getting" className="c-panel-flat nt-foldbox" data-testid="actions">
      <Fold title="Getting there"><Text variant="caption" color="muted" as="p">{address}</Text>{wayThere}</Fold>
    </section>
  ) : (
    <Section key="getting" id="getting" title="Getting there" note={address}>
      <div className="c-stack nt-tight" data-testid="actions">{wayThere}</div>
    </Section>
  );

  const home = goingHome ? (
    <Section key="goinghome" id="goinghome" title="Going home" note="Pick a ride. Set where you're going in the app: Plansy never asks where you live.">
      <div className="nt-actions" data-testid="going-home">
        {rideLinks(v, { home: true }).map((r) => (
          <ButtonLink key={r.key} href={r.url} external variant="secondary" size="sm" icon="car-simple">{`Open ${r.label}`}</ButtonLink>
        ))}
      </div>
      <div className="c-stack nt-tight" style={{ marginTop: "1rem" }} data-testid="share-trip">
        <Text variant="label" as="h3">Share my trip</Text>
        <Text variant="caption" color="muted" as="p">Tell someone you trust you&apos;re on your way home. It goes from your own WhatsApp or texts.</Text>
        <div data-testid="share-trip-text"><Text variant="caption" as="p">{tripText}</Text></div>
        <div className="nt-actions">
          <ButtonLink href={whatsappShareUrl(tripText)} external variant="secondary" size="sm" icon="whatsapp-logo">Send on WhatsApp</ButtonLink>
          <ButtonLink href={smsUrl(null, tripText)} variant="secondary" size="sm" icon="device-mobile">Send a text</ButtonLink>
        </div>
      </div>
      <Text variant="caption" color="muted" as="p" style={{ marginTop: "0.75rem" }}>
        Plansy doesn&apos;t share where you are and tells nobody by itself. For live location, use the ride app&apos;s own &quot;share trip&quot; or WhatsApp.
      </Text>
    </Section>
  ) : null;

  const travel = card.startMs !== null && !afterNight && phase !== "on" && !calledOff && !isOff(card) ? (
    <Section key="travel" id="travel" title="How long to get there?" note={`We use it for "leave now". Until you say, we use ${DEFAULT_TRAVEL_MIN} minutes.`}>
      <ChipRow label="Trip time">
        {TRAVEL_CHOICES.map((m) => (
          <Chip key={m} size="sm" selected={(p.travelMin ?? DEFAULT_TRAVEL_MIN) === m} onClick={() => p.onTravel(m)}>{m} min</Chip>
        ))}
      </ChipRow>
    </Section>
  ) : null;

  // Over or called off: nobody is still coming.
  const past = calledOff || afterNight;
  const who = (
    <Section key="who" id="who" title={past ? "Who was in" : "Who's coming"} note={calledOff ? undefined : coming}>
      <ul className="nt-list">
        {card.people.filter((x) => x.state !== "invited").map((x) => (
          <li key={x.id} className="nt-row" data-testid={`person-${x.id}`}>
            <Text variant="label" as="span">{x.name}{x.me ? " (you)" : ""}</Text>
            <Text variant="caption" color={x.state === "in" ? "success" : x.state === "out" ? "warning" : "muted"} as="span">
              {x.state === "in" ? `${past ? "In" : "Coming"}${x.organiser ? " · organiser" : ""}` : x.state === "maybe" ? "Maybe" : past ? "Couldn't make it" : "Can't make it"}
            </Text>
          </li>
        ))}
      </ul>
    </Section>
  );

  const after = calledOff ? null : (
    <Section key="after" id="after" title="Afterwards">
      <div className="c-stack nt-tight">
        <ButtonLink href={`/night/${card.planId}/square-up`} variant={main === "square" ? "primary" : "secondary"} icon="cards" full>Square up</ButtonLink>
        <Text variant="caption" color="muted" as="p">Split the bill. Everyone pays {card.organiserName ?? "the organiser"} from their own M-Pesa. Plansy never touches the money.</Text>
        {v ? <ButtonLink href={whatsappShareUrl(shareText)} external variant="secondary" size="sm" full icon="whatsapp-logo">Share my plan on WhatsApp</ButtonLink> : null}
        {v ? <div data-testid="share-text"><Text variant="caption" color="muted" as="p">{shareText}</Text></div> : null}
        {card.status === "happened" && live && p.album ? p.album : null}
      </div>
    </Section>
  );

  // The first column is what a phone shows first.
  const [left, right] = calledOff ? [[nightCard], [who]]
    : safetyFirst && phase === "on" ? [[onNight, nightCard, home], [getting, who, after]]
    : safetyFirst ? [[onNight, after, home], [nightCard, who, getting]]
    : afterNight ? [[after, onNight], [nightCard, who, getting]]
    : [[nightCard, onNight, getting], [travel, who, after]];

  return (
    <div className="c-wrap nt-page c-stack" data-phase={phase}>
      <div className="nt-head">
        <Link className="nt-back tn-focus" href={`/plans/${card.planId}`}><Icon name="caret-left" size={16} />The plan</Link>
        <Text variant="title-1" as="h1">{card.title}</Text>
        {card.startMs !== null ? <Text variant="body" color="text-2" as="p">{dayLabel(card.startMs, card.tz)}</Text> : null}
      </div>
      {p.savedNote ? <Notice tone="warning" icon="wifi-slash">No connection. This is the copy saved on this browser. {p.savedNote}. Who is here is not live.</Notice> : null}

      {!decided ? (
        <section className="c-panel-flat c-stack" data-state="empty" aria-labelledby="nd-h">
          <Text variant="title-3" as="h2" id="nd-h">The crew is still deciding</Text>
          <Text variant="body" color="text-2" as="p">The plan for the night fills in once it&apos;s on: where, when, directions and Square up.</Text>
          <div><ButtonLink href={`/plans/${card.planId}`}>Back to the plan</ButtonLink></div>
        </section>
      ) : (
        <div className="nt-grid">
          <div className="nt-col">{left}</div>
          <div className="nt-col">{right}</div>
        </div>
      )}
    </div>
  );
}
