// The night page (docs/product/11 screen 33), the same as the phone's: where, when, who, directions,
// ride links, "We're here", the home-safe tap, share my plan, and the way into Square up.
// Pure: it draws what it is given. NightPage.tsx loads the data and passes it in.
//
// One filled button at a time:
// - before the night: "Directions" (none when the event is off or the place is shut);
// - from its start until 6am, at the top: "We're here" until you have said so, with "I'm home safe" right under it;
//   from then on, or from the planned end, "I'm home safe". Then "Ask the crew" while somebody isn't home, else
//   "Square up" once the planned end has passed. With no connection none is filled: "I'm home safe" can't go then;
//   the words that say so stand in the room of these buttons, so that nothing moves when the connection is back;
// - from the morning on: "Square up", with home safe right under it.
// Each has its own place in "On the night", kept from the start: .nt-first and .nt-room in night.css.
// Until 6am the venue's numbers and "Directions" are right under "I'm home safe", then "Going home", then the card with
// the place. Before the start the numbers are in that card, under "Directions".
// A saved copy has the same layout, and says what it is in the row of the way back, which is as high without it.
// What can come and go by itself (a look at who is there that failed) stands last, so it moves none of them.
import { eventStatusWord, placeShutNotice, type NightView as Marks } from "@tonightly/contracts";
import type { ReactNode } from "react";
import Link from "next/link";
import { Button, Chip, ChipRow, Icon, Notice, Text } from "@tonightly/ui-web";
import { ButtonLink } from "@/src/consumer/components/links";
import { clock, dayLabel } from "@/src/consumer/lib/format";
import { DEFAULT_TRAVEL_MIN, TRAVEL_CHOICES, hasEnded, isOff, isOut, isOver, isPastPhase, phaseLine, whoLine, type CardVenue, type NightCard, type NightPhase } from "./card";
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
  /** A failed tap, in words. `tapErrorAt`: "ask" when it was "Ask the crew"; it stands by the button it is about. */
  tapError: string | null;
  tapErrorAt?: "ask";
  /** How many have failed: the same words again are read out again. */
  tapErrors?: number;
  /** "Home safe?" to the crew (T42). Not offered without it. */
  onAskCrew?: () => void;
  askBusy?: boolean;
  /** What the last ask did, in words. */
  askNote?: { text: string; sent: boolean } | null;
  /** When the card on screen was saved on this browser; null when it is live. */
  savedNote: string | null;
  /** A tap can go. Not from a saved copy, unless this says so: then only the plan's answer is slow, or failed. */
  canSend?: boolean;
  /** pt41: the shared album, shown under Afterwards once the plan has happened (Album.tsx). */
  album?: ReactNode;
}

/** Marks before anybody is home: how much room "Ask the crew" can need. */
const NOBODY_HOME: Marks = { planId: "", here: [], homeSafe: [], went: { yes: 0, no: 0 }, me: { hereAt: null, homeSafeAt: null, went: null }, ask: null };

/** The line that says a tap went: the keyboard goes there, as the button it was on is gone. */
export type SaidKey = "here" | "homeSafe" | "ask";

/** What is true about the table. Nothing here says that Plansy booked it. Null: nothing to say. */
function bookingWords(card: NightCard, over: boolean, past: boolean): string | null {
  const is = past ? "was" : "is";
  if (card.status === "booked") return card.timeFrom === "booking" && card.startMs !== null ? `The table ${is} booked for ${clock(card.startMs, card.tz)}.` : `The table ${is} booked.`;
  if (card.status === "booking") return past ? "The venue was asked. No table was confirmed." : "The venue has been asked. No table is confirmed yet.";
  // The night is over: a table, if there was one, is on the plan. The link says so.
  if (card.status === "happened") return null;
  // The note says why this one can't be booked, so it stands in place of asking you to call.
  if (past) return "No table was booked.";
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

/** The ways home, and the words for somebody you trust. They need nothing from the plan: without it `venue` is null. */
export function GoingHome({ venue, from }: { venue: CardVenue | null; from: string | null }) {
  const tripText = shareTripMessage(venue?.name ?? null, from);
  return (
    <Section id="goinghome" title="Going home" note="Pick a ride. Set where you're going in the app: Plansy never asks where you live.">
      <div className="nt-actions" data-testid="going-home">
        {rideLinks(venue, { home: true }).map((r) => (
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
  );
}

export function NightView(p: NightViewProps) {
  const { card, phase } = p;
  const v = card.venue;
  const line = phaseLine(card, phase, p.now, p.travelMin);
  const calledOff = phase === "called_off";
  const changed = calledOff ? null : eventStatusWord(card.eventStatus);
  const decided = phase !== "not_decided";
  // From 6am the night is over; from the planned end it has only run its course.
  const afterNight = isOver(phase);
  // In words it is past: from 6am, and for a plan that ends in the day from its planned end.
  const over = isPastPhase(phase);
  const ended = hasEnded(phase);
  const organiser = card.people.find((x) => x.organiser);
  const closed = calledOff || ended || !v ? null : placeShutNotice(v.name, card.placeStatus, organiser?.me ? undefined : organiser?.name ?? "the organiser");
  const onTheNight = !calledOff && (phase === "soon" || phase === "on" || ended);
  const nameOf = (id: string) => (id === card.myId ? "You" : card.people.find((x) => x.id === id)?.name ?? "A friend");
  const me = card.people.find((x) => x.me);
  const shareText = sharePlanMessage(card, me?.name ?? null, over);
  const cal = googleCalendarUrl(card);
  const live = p.savedNote === null;
  const canSend = p.canSend ?? live;
  // "Home safe?" to the crew (T42): once the night has started, live, and only while someone is not home yet.
  const askable = !!p.onAskCrew && (isOut(phase) || phase === "morning");
  const ask = askOffer(card.people, p.marks, p.now);

  // Until the morning people are still on their way home: this comes before everything else.
  // Ride apps open with no drop-off.
  const safetyFirst = isOut(phase);
  const amHome = !!p.marks?.me.homeSafeAt;
  const amHere = !!p.marks?.me.hereAt;
  // The room for "Ask the crew" is there before it is known who is home. Nobody else in, or not in yourself: no room.
  const mayAsk = askable && askOffer(card.people, NOBODY_HOME, p.now).kind !== "hidden";
  const canAsk = askable && canSend && ask.kind === "ready";
  // Before the start for this person too, although somebody is there already.
  const onTheWay = phase === "on" && card.startMs !== null && p.now < card.startMs;
  // Over: nobody is still going.
  const coming = over ? whoLine(card).replace(" going", " in") : whoLine(card);
  const main: "directions" | "here" | "home" | "ask" | "square" | null = calledOff ? null
    : safetyFirst ? (!amHome && canSend ? (phase === "on" && !amHere ? "here" : "home") : canAsk ? "ask" : ended && canSend ? "square" : null)
    : afterNight ? "square"
    : v && !isOff(card) ? "directions" : null;
  const noConnection = p.savedNote ? `No connection. This is the copy saved on this browser. ${p.savedNote}.` : "";
  const booking = bookingWords(card, ended, over);

  const words = <Text variant="caption" color="muted" as="p">Words only. Plansy never asks where you are.</Text>;
  const said = (key: SaidKey, children: ReactNode) => <div tabIndex={-1} data-said={key} className="nt-said">{children}</div>;
  // The first place: "We're here", then the line that says so. As high either way, so what is under it stays.
  // From the planned end the list below says who is there, and the caption holds this place.
  const first = amHere && !ended ? said("here", <Notice tone="success" icon="check-circle">You&apos;re here. Your crew can see it.</Notice>)
    : (phase === "soon" || phase === "on") && canSend ? <Button full data-tells="here" variant={main === "here" ? "primary" : "secondary"} loading={p.hereBusy} onClick={p.onHere} icon="map-pin">We&apos;re here</Button>
    : null;
  const askWords = ask.kind === "ready" ? ask : askOffer(card.people, NOBODY_HOME, p.now);
  const askBlock = (hidden: boolean) => askWords.kind !== "ready" ? null : (
    <div className="c-stack nt-tight" data-testid={hidden ? undefined : "ask-crew"} aria-hidden={hidden || undefined} style={hidden ? { visibility: "hidden" } : undefined}>
      <Button full disabled={hidden} data-tells="ask" variant={main === "ask" ? "primary" : "secondary"} loading={!hidden && !!p.askBusy} onClick={hidden ? undefined : p.onAskCrew}>Ask the crew: home safe?</Button>
      <Text variant="caption" color="muted" as="p">A Plansy notification to the {askWords.notHome === 1 ? "friend" : `${askWords.notHome} friends`} with the app still in who haven&apos;t said they&apos;re home. It reaches them only if their notifications are on.{askWords.guests ? " Guests without the app aren't asked: message them yourself." : ""} Plansy doesn&apos;t check on anyone by itself.</Text>
    </div>
  );
  const askSaid = (
    <div className="c-stack nt-tight">
      {mayAsk && !canSend ? <Text variant="caption" color="muted" as="p">To ask them if they are home, connect first, or message them yourself.</Text> : null}
      {askable && ask.kind === "guests" ? (
        <div data-testid="ask-guests"><Text variant="caption" color="muted" as="p">Guests without the app aren&apos;t asked: message them yourself.</Text></div>
      ) : null}
      {askable && ask.kind === "wait" && !p.askNote ? (
        <div data-testid="ask-wait"><Text variant="caption" color="muted" as="p">Your crew was asked at {clock(ask.lastAt, card.tz)}. You can ask again at {clock(ask.nextAt, card.tz)}.</Text></div>
      ) : null}
      {mayAsk && p.marks && ask.kind === "hidden" && !p.askNote ? (
        <div data-testid="all-home"><Text variant="caption" color="muted" as="p">Everyone else with the app who is in has said they&apos;re home.</Text></div>
      ) : null}
      {p.askNote ? said("ask", <div data-testid="ask-note"><Notice tone={p.askNote.sent ? "success" : "plain"}>{p.askNote.text}</Notice></div>) : null}
    </div>
  );
  const failed = (at: NightViewProps["tapErrorAt"]) => (p.tapError && p.tapErrorAt === at ? <Notice key={p.tapErrors} tone="error">{p.tapError}</Notice> : null);
  // The venue's own numbers. Until 6am they are right under "I'm home safe", also with no connection.
  // Always with the day: this can be sent days before, or after. From the planned end there is nothing left to confirm.
  const talk = `we ${over ? "had" : "have"} a plan with you${card.startMs !== null ? ` on ${dayLabel(card.startMs, card.tz)}` : ""}.${ended ? "" : " Could you confirm?"}`;
  // Not read yet, and none kept: the room is there, with why, so that nothing moves when they come.
  const numbersLate = !!v && !calledOff && !!card.placeLate && !v.phone && !v.whatsapp;
  const venueNumbers = numbersLate ? (
    <div className="nt-late" data-testid="numbers-late"><Text variant="caption" color="muted" as="p">The venue&apos;s numbers have not come yet. We keep asking.</Text></div>
  ) : v && !calledOff && (v.phone || v.whatsapp) ? (
    <>
      {v.phone ? <ButtonLink href={telUrl(v.phone)} variant="secondary" size="sm" icon="device-mobile">Call the venue</ButtonLink> : null}
      {v.whatsapp ? <ButtonLink data-same="message-venue" href={whatsappToUrl(v.whatsapp, `Hi ${v.name}, ${talk}`)} external variant="secondary" size="sm" icon="whatsapp-logo">Message the venue</ButtonLink> : null}
    </>
  ) : null;
  const lost = !!p.marksError && live;
  // The way there, once: in the card with the place, and until 6am beside the venue's numbers.
  const besideNumbers = safetyFirst && !!v && !isOff(card);
  const directions = v ? <ButtonLink href={directionsUrl(v)} external variant={main === "directions" ? "primary" : "secondary"} size={besideNumbers ? "sm" : undefined} icon="navigation-arrow" full={!besideNumbers}>{line?.leaveNow ? "Leave now: directions" : "Directions"}</ButtonLink> : null;
  const list = (id: string, what: string, marks: Marks["here"] | undefined, kept: boolean) => marks?.length ? (
    <div data-testid={id}><Text variant="caption" color="muted" as="p">{what}: {marks.map((x) => nameOf(x.userId)).join(", ")}</Text></div>
  ) : kept ? <div className="nt-line" aria-hidden /> : null;

  const onNight = onTheNight ? (
    <Section key="onthenight" id="onthenight" title="On the night">
      <div className="c-stack nt-tight" data-testid="on-the-night">
        {canSend ? null : (
          <div className={safetyFirst ? "nt-first nt-both" : "nt-first"}>
            <Text variant="body" as="p">{safetyFirst ? <><b>{noConnection}</b> </> : null}Connect to tell your crew.</Text>
          </div>
        )}
        {!canSend ? null : first ? <div className="nt-first">{first}</div> : ended && !afterNight ? <div className="nt-first">{words}</div> : null}
        {ended || phase === "on" ? (
          canSend ? (
            <div className="nt-first">
              {amHome ? said("homeSafe", <Notice tone="success" icon="check-circle">You&apos;re home. Your crew can see it.</Notice>)
                : <Button full data-tells="homeSafe" variant={main === "home" ? "primary" : "secondary"} loading={p.homeSafeBusy} onClick={p.onHomeSafe} icon="moon-stars">I&apos;m home safe</Button>}
            </div>
          ) : null
        ) : null}
        {failed(undefined)}
        {safetyFirst && (venueNumbers || besideNumbers) ? <div className="nt-actions" data-testid="venue-numbers">{venueNumbers}{besideNumbers ? directions : null}</div> : null}
        {mayAsk ? (
          <div className="nt-room">
            {canAsk && !p.askNote ? askBlock(false) : <>{askBlock(true)}{askSaid}</>}
          </div>
        ) : askSaid}
        {failed("ask")}
        {list("home-safe-list", "Home safe", p.marks?.homeSafe, safetyFirst)}
        {lost && safetyFirst && !p.marks?.here.length
          // In the room that is kept for the list. The whole of it, with "Try again", is by the names.
          ? <div className="nt-line" data-testid="marks-old"><Text variant="caption" color="muted" as="p">Not up to date: who is here.</Text></div>
          : list("here-list", over ? "Was there" : "Here now", p.marks?.here, safetyFirst)}
        {ended && !afterNight && canSend ? null : words}
      </div>
    </Section>
  ) : null;

  const nightCard = (
    <section key="card" className="c-panel-flat c-stack" aria-labelledby="nv-h" data-testid="night-card">
      <div>
        <Text variant="caption" color="muted" as="p" className="nt-kicker">{card.timeFrom === "booking" ? "Booked for" : card.timeFrom === "window" ? "Planned for" : "Starts"}{card.startMs !== null ? ` ${dayLabel(card.startMs, card.tz)}` : ""}</Text>
        <Text variant="title-2" as="h2" id="nv-h" className="nt-venue">{v?.name ?? (calledOff ? "Called off" : "Place to be confirmed")}</Text>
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
      {main === "directions" ? directions : null}
      {!safetyFirst && !afterNight && venueNumbers ? <div className="nt-actions" data-testid="venue-numbers">{venueNumbers}</div> : null}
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
        {main === "directions" || besideNumbers ? null : <ButtonLink href={directionsUrl(v)} external variant="secondary" size="sm" icon="navigation-arrow">Google Maps</ButtonLink>}
        <ButtonLink href={directionsUrl(v, "apple")} external variant="secondary" size="sm" icon="map-pin">Apple Maps</ButtonLink>
        {afterNight ? venueNumbers : null}
        {cal ? <ButtonLink href={cal} external variant="secondary" size="sm" icon="clock">Add to calendar</ButtonLink> : null}
      </div>
      {rides ? (ended ? rides : <Fold title="Get a ride">{rides}</Fold>) : null}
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

  const home = safetyFirst ? <GoingHome key="goinghome" venue={v} from={me?.name ?? null} /> : null;

  const travel = card.startMs !== null && !ended && (phase !== "on" || onTheWay) && !calledOff && !isOff(card) ? (
    <Section key="travel" id="travel" title="How long to get there?" note={`We use it for "leave now". Until you say, we use ${DEFAULT_TRAVEL_MIN} minutes.`}>
      <ChipRow label="Trip time">
        {TRAVEL_CHOICES.map((m) => (
          <Chip key={m} size="sm" selected={(p.travelMin ?? DEFAULT_TRAVEL_MIN) === m} onClick={() => p.onTravel(m)}>{m} min</Chip>
        ))}
      </ChipRow>
    </Section>
  ) : null;

  // Over or called off: nobody is still coming.
  const past = calledOff || over;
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
      {lost ? (
        <div className="c-stack nt-tight" data-testid="marks-error">
          <Notice tone="warning" icon="wifi-slash">Can&apos;t check who&apos;s here right now.</Notice>
          <div><Button size="sm" variant="secondary" onClick={p.onRetryMarks}>Try again</Button></div>
        </div>
      ) : null}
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
    // Until 6am: what brings people home first. "Who's coming" is last, as a failed look stands under it.
    : safetyFirst ? [[onNight, home, nightCard], [getting, travel, after, who]]
    : afterNight ? [[after, onNight], [nightCard, who, getting]]
    : [[nightCard, onNight, getting], [travel, who, after]];

  return (
    <div className="c-wrap nt-page c-stack" data-phase={phase}>
      <div className={card.title.length > 40 ? "nt-head nt-long" : "nt-head"}>
        <div className="nt-top">
          <Link className="nt-back tn-focus" href={`/plans/${card.planId}`}><Icon name="caret-left" size={16} />The plan</Link>
          {live ? null : <div className="nt-copy" role="status" data-testid="saved-copy"><Icon name={canSend ? "clock" : "wifi-slash"} size={16} /><Text variant="caption" as="p">
            {canSend || safetyFirst ? `A copy from this browser. ${p.savedNote}.` : noConnection}
          </Text></div>}
        </div>
        <Text variant="title-1" as="h1">{card.title}</Text>
        {card.startMs !== null ? <Text variant="body" color="text-2" as="p">{dayLabel(card.startMs, card.tz)}</Text> : null}
      </div>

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
