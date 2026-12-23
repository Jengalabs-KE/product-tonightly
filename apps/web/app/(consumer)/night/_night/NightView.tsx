// The night page (docs/product/11 screen 33), the same as the phone's: where, when, who, directions,
// ride links, "We're here", the home-safe tap, share my plan, and the way into Square up.
// Pure: it draws what it is given. NightPage.tsx loads the data and passes it in.
import { eventStatusWord, placeShutNotice, type NightView as Marks } from "@tonightly/contracts";
import type { ReactNode } from "react";
import { Button, Chip, ChipRow, Notice, Text } from "@tonightly/ui-web";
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

/** What is true about the table. Nothing here says that Plansy booked it. */
function bookingWords(card: NightCard): string {
  if (card.status === "booked") return card.timeFrom === "booking" && card.startMs !== null ? `The table is booked for ${clock(card.startMs, card.tz)}.` : "The table is booked.";
  if (card.status === "booking") return "The venue has been asked. No table is confirmed yet.";
  if (card.status === "happened") return "Bookings are on the plan's page.";
  // The note says why this one can't be booked, so it stands in place of asking you to call.
  return card.venue?.bookingNote ? "No table is booked." : "No table is booked. To book one, message or call the venue yourself.";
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

  return (
    <div className="c-wrap nt-page c-stack" data-phase={phase}>
      <div className="nt-head">
        <ButtonLink href={`/plans/${card.planId}`} variant="ghost" size="xs" icon="caret-left">The plan</ButtonLink>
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
          <div className="nt-col">
            <section className="c-panel-flat c-stack" aria-labelledby="nv-h" data-testid="night-card">
              <div>
                <Text variant="overline" color="muted" as="p">{card.timeFrom === "booking" ? "Booked for" : card.timeFrom === "window" ? "Planned for" : "Starts"}{card.startMs !== null ? ` ${dayLabel(card.startMs, card.tz)}` : ""}</Text>
                <Text variant="title-1" as="h2" id="nv-h" className="nt-venue">{v?.name ?? "Place to be confirmed"}</Text>
                <Text variant="body" color="text-2" as="p">
                  {[card.startMs !== null ? `${card.timeFrom === "window" ? "From " : ""}${clock(card.startMs, card.tz)}` : null, whoLine(card)].filter(Boolean).join(" · ")}
                </Text>
              </div>
              {changed ? <div data-testid="event-changed"><Notice tone="warning">{changed}. The event page says so now. Check before you go.</Notice></div> : null}
              {closed ? <div data-testid="place-closed"><Notice tone="warning">{closed}</Notice></div> : null}
              {line ? (
                <div className="nt-phase" data-testid="phase-line">
                  <Text variant="label" as="p">{line.text}</Text>
                </div>
              ) : null}
              {line?.leaveNow && v ? <ButtonLink href={directionsUrl(v)} external icon="navigation-arrow" full>Leave now: directions</ButtonLink> : null}
              {calledOff ? null : (
                <div className="c-stack" style={{ gap: "0.375rem" }} data-testid="booking-block">
                  <Text variant="label" as="p">Booking</Text>
                  <Text variant="caption" color="muted" as="p">{bookingWords(card)}</Text>
                  {v?.bookingNote ? <Text variant="caption" color="muted" as="p">{v.bookingNote}</Text> : null}
                  {card.status === "booked" || card.status === "booking" ? (
                    <div><ButtonLink href={`/plans/${card.planId}/booking`} variant="secondary" size="xs">See the booking</ButtonLink></div>
                  ) : null}
                </div>
              )}
            </section>

            {v && !calledOff ? (
              <Section id="getting" title="Getting there" note={v.address ?? "No address listed yet. The map link searches by name."}>
                <div className="nt-actions" data-testid="actions">
                  <ButtonLink href={directionsUrl(v)} external variant="secondary" size="sm" icon="navigation-arrow">Google Maps</ButtonLink>
                  <ButtonLink href={directionsUrl(v, "apple")} external variant="secondary" size="sm" icon="map-pin">Apple Maps</ButtonLink>
                  {(closed ? [] : rideLinks(v)).map((r) => (
                    <ButtonLink key={r.key} href={r.url} external variant={r.key === "uber" ? "primary" : "secondary"} size="sm" icon="car-simple" className={r.key === "uber" ? "nt-wide" : undefined}>
                      {r.fillsDropOff ? `${r.label} to ${v.name}` : `Open ${r.label}`}
                    </ButtonLink>
                  ))}
                  {v.phone ? <ButtonLink href={telUrl(v.phone)} variant="ghost" size="sm" icon="device-mobile">Call the venue</ButtonLink> : null}
                  {v.whatsapp ? <ButtonLink href={whatsappToUrl(v.whatsapp, `Hi ${v.name}, we have a plan with you tonight. Could you confirm?`)} external variant="whatsapp" size="sm" icon="whatsapp-logo">Message the venue</ButtonLink> : null}
                  {cal ? <ButtonLink href={cal} external variant="ghost" size="sm" icon="clock">Add to calendar</ButtonLink> : null}
                </div>
                {closed ? null : <Text variant="caption" color="muted" as="p" style={{ marginTop: "0.75rem" }}>
                  Bolt and Little open without the drop-off, so type {v.address ? `"${v.address}"` : `"${v.name}"`}. These are plain links to other apps: Plansy books nothing and takes nothing.
                </Text>}
                {v.credits.length ? <Text variant="caption" color="muted" as="p" style={{ marginTop: "0.5rem" }}>Place details: {v.credits.join(", ")}</Text> : null}
              </Section>
            ) : null}

            {goingHome ? (
              <Section id="goinghome" title="Going home" note="Pick a ride. Set where you're going in the app: Plansy never asks where you live.">
                <div className="nt-actions" data-testid="going-home">
                  {rideLinks(v, { home: true }).map((r) => (
                    <ButtonLink key={r.key} href={r.url} external variant="secondary" size="sm" icon="car-simple">{`Open ${r.label}`}</ButtonLink>
                  ))}
                </div>
                <div className="c-stack" style={{ gap: "0.5rem", marginTop: "1rem" }} data-testid="share-trip">
                  <Text variant="label" as="h3">Share my trip</Text>
                  <Text variant="caption" color="muted" as="p">Tell someone you trust you&apos;re on your way home. It goes from your own WhatsApp or texts.</Text>
                  <div data-testid="share-trip-text"><Text variant="caption" as="p">{tripText}</Text></div>
                  <div className="nt-actions">
                    <ButtonLink href={whatsappShareUrl(tripText)} external variant="whatsapp" size="sm" icon="whatsapp-logo">Send on WhatsApp</ButtonLink>
                    <ButtonLink href={smsUrl(null, tripText)} variant="secondary" size="sm" icon="device-mobile">Send a text</ButtonLink>
                  </div>
                </div>
                <Text variant="caption" color="muted" as="p" style={{ marginTop: "0.75rem" }}>
                  Plansy doesn&apos;t share where you are and tells nobody by itself. For live location, use the ride app&apos;s own &quot;share trip&quot; or WhatsApp.
                </Text>
              </Section>
            ) : null}

            {card.startMs !== null && !afterNight && phase !== "on" && !calledOff && !isOff(card) ? (
              <Section id="travel" title="How long to get there?" note={`We use it for "leave now". Until you say, we use ${DEFAULT_TRAVEL_MIN} minutes.`}>
                <ChipRow label="Trip time">
                  {TRAVEL_CHOICES.map((m) => (
                    <Chip key={m} size="sm" selected={(p.travelMin ?? DEFAULT_TRAVEL_MIN) === m} onClick={() => p.onTravel(m)}>{m} min</Chip>
                  ))}
                </ChipRow>
              </Section>
            ) : null}
          </div>

          <div className="nt-col">
            {onTheNight ? (
              <Section id="onthenight" title="On the night">
                <div className="c-stack" style={{ gap: "0.625rem" }} data-testid="on-the-night">
                  {p.marks?.me.hereAt ? (
                    <Notice tone="success" icon="check-circle">You&apos;re here. Your crew can see it.</Notice>
                  ) : (phase === "soon" || phase === "on") && live ? (
                    <Button variant="secondary" loading={p.hereBusy} onClick={p.onHere} icon="map-pin">We&apos;re here</Button>
                  ) : null}
                  {p.marks && p.marks.here.length ? <div data-testid="here-list"><Text variant="caption" color="muted" as="p">Here now: {p.marks.here.map((x) => nameOf(x.userId)).join(", ")}</Text></div> : null}
                  {afterNight || phase === "on" ? (
                    p.marks?.me.homeSafeAt ? (
                      <Notice tone="success" icon="check-circle">You&apos;re home. Your crew can see it.</Notice>
                    ) : live ? (
                      <Button variant="secondary" loading={p.homeSafeBusy} onClick={p.onHomeSafe} icon="moon-stars">I&apos;m home safe</Button>
                    ) : null
                  ) : null}
                  {p.marks && p.marks.homeSafe.length ? <div data-testid="home-safe-list"><Text variant="caption" color="muted" as="p">Home safe: {p.marks.homeSafe.map((x) => nameOf(x.userId)).join(", ")}</Text></div> : null}
                  {askable && ask.kind === "ready" ? (
                    <div className="c-stack" style={{ gap: "0.375rem" }} data-testid="ask-crew">
                      <Button variant="secondary" loading={!!p.askBusy} onClick={p.onAskCrew}>Ask the crew: home safe?</Button>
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
                  {p.marksError && live ? (
                    <div className="c-stack" style={{ gap: "0.375rem" }} data-testid="marks-error">
                      <Notice tone="warning" icon="wifi-slash">Can&apos;t check who&apos;s here right now.</Notice>
                      <div><Button size="xs" variant="secondary" onClick={p.onRetryMarks}>Try again</Button></div>
                    </div>
                  ) : null}
                  <Text variant="caption" color="muted" as="p">Words only. Plansy never asks where you are.</Text>
                </div>
              </Section>
            ) : null}

            <Section id="who" title={`Who's coming`} note={whoLine(card)}>
              <ul className="nt-list">
                {card.people.filter((x) => x.state !== "invited").map((x) => (
                  <li key={x.id} className="nt-row" data-testid={`person-${x.id}`}>
                    <Text variant="label" as="span">{x.name}{x.me ? " (you)" : ""}</Text>
                    <Text variant="caption" color={x.state === "in" ? "success" : x.state === "out" ? "warning" : "muted"} as="span">
                      {x.state === "in" ? (x.organiser ? "Coming · organiser" : "Coming") : x.state === "maybe" ? "Maybe" : "Can't make it"}
                    </Text>
                  </li>
                ))}
              </ul>
            </Section>

            {!calledOff ? (
              <Section id="after" title="Afterwards">
                <div className="c-stack" style={{ gap: "0.625rem" }}>
                  <ButtonLink href={`/night/${card.planId}/square-up`} variant={afterNight ? "primary" : "secondary"} icon="cards" full>Square up</ButtonLink>
                  <Text variant="caption" color="muted" as="p">Split the bill. Everyone pays {card.organiserName ?? "the organiser"} from their own M-Pesa. Plansy never touches the money.</Text>
                  {v ? <ButtonLink href={whatsappShareUrl(shareText)} external variant="whatsapp" size="sm" icon="whatsapp-logo">Share my plan on WhatsApp</ButtonLink> : null}
                  {v ? <div data-testid="share-text"><Text variant="caption" color="muted" as="p">{shareText}</Text></div> : null}
                  {card.status === "happened" && live && p.album ? p.album : null}
                </div>
              </Section>
            ) : null}
          </div>
        </div>
      )}
    </div>
  );
}
