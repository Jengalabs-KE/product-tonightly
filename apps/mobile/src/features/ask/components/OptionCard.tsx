import { View } from "react-native";
import { openBookingSheet, type BookingItem } from "../../plan/booking";
import { Button, Icon, Photo, Pressable, ProofLine, Surface, TAP, Tag, Text, TrustMark, radius, space, useTheme } from "@/src/ui";
import type { AskOption } from "../model/contract";
import { isStale, metaLine, sentence } from "./format";
import { safeUrl } from "./actions";
import { PICK_PHOTO, THUMB, THUMB_COMPACT } from "./skeletons";

export interface CardHandlers {
  onOpen: (o: AskOption) => void;
  onPlan?: (o: AskOption) => void;
  /**
   * The Book button on Tilly's answer: the pick card and each row. Tilly's answer is one of the four places Book
   * lives (spec 2.6), so the Ask screen passes `openBookFromOption`. The button shows only for a place whose answer
   * carries a booking action.
   * The Ask screen renders the one `BookingSheetHost`, not the card.
   */
  onBook?: (o: AskOption) => void;
  onSave?: (o: AskOption) => void;
  onLink: (url: string) => void;
  saved?: boolean;
}

/** The answer's own ways to book. An event has none here: tickets are bought on the seller's site. */
export function hasBookingAction(o: AskOption): boolean {
  return o.kind === "place" && o.actions.some((a) => a.kind === "request_table" || a.kind === "book" || a.kind === "message_venue" || a.kind === "call_yourself");
}

/**
 * The booking sheet's item for one of Tilly's answers: the card's own line, "why", is its reason. A place
 * we hold is looked up by the sheet; a live find we do not hold gets "can't book through Plansy yet".
 * An event is not booked here (tickets are bought on the seller's site), so it gives null.
 */
export function bookingItemFromOption(o: AskOption): BookingItem | null {
  if (o.kind !== "place") return null;
  return {
    from: "tilly", venue: o.title, placeId: o.origin === "database" ? o.refId : null, category: o.category,
    reasons: o.why ? [o.why] : [],
  };
}

/** Opens the booking sheet filled in from Tilly's answer. Nothing is sent. */
export function openBookFromOption(o: AskOption): void {
  const item = bookingItemFromOption(o);
  if (item) openBookingSheet(item);
}

/** "Their Instagram" → "their Instagram"; "Ticket page" → "the ticket page". */
export function sourceWords(label: string): string {
  if (/^their /i.test(label)) return label.replace(/^Their/, "their");
  // A name keeps its capital.
  return /^(Plansy|OpenStreetMap|Foursquare|Overture|Wikidata)\b/.test(label) ? `the ${label}` : `the ${label.charAt(0).toLowerCase()}${label.slice(1)}`;
}

/** A live find opens at its source. With no link there is nothing to open, so no button is drawn. */
export const canOpen = (o: AskOption): boolean => o.origin === "database" || safeUrl(o.sources[0]?.url) !== null;

/** pt4: in the friends' test the API sends a live find's source with its link emptied. */
function LinkHidden({ o }: { o: AskOption }) {
  return canOpen(o) || o.sources[0]?.url !== "" ? null : <Text variant="footnote" color="text-muted">The link is hidden in this test.</Text>;
}

/**
 * One small line about where it is from. Ours: "Checked 10 days ago · their website". A find on the web says that it is
 * one, "Found on the ticket page, just now", and never "checked": nobody at Plansy did. With a link, the line opens the source.
 */
function Proof({ o, now, onLink }: { o: AskOption; now: number; onLink: (url: string) => void }) {
  const src = o.sources[0];
  const href = src ? safeUrl(src.url) : null;
  // A find with only a source's date says "not checked yet" itself (U30).
  const found = o.origin === "live" && !o.freshness.seenOnly;
  const from = src ? sourceWords(src.label) : undefined;
  const text = found ? `Found on ${from ?? "the web"}, ${o.freshness.label.replace(/^checked /i, "")}` : sentence(o.freshness.label);
  const source = found ? undefined : from;
  // Nobody checked a "seen only" find (U30): its label carries the source's date and nothing says "checked".
  const line = <ProofLine text={text} stale={!!o.freshness.seenOnly || isStale(o, now)} source={source} linked={!!href} />;
  if (!href) return line;
  return (
    <Pressable role="link" feedback="dim" aria-label={`${text}. Open the source: ${from}`} onPress={() => onLink(href)} style={{ minHeight: TAP, justifyContent: "center", alignSelf: "flex-start" }} testID="option-source">
      {line}
    </Pressable>
  );
}

/** Only a warning is said about trust here: whether it was checked or found on the web is what the line below says (F8, F11). */
function Doubt({ o }: { o: AskOption }) {
  return o.trust === "unconfirmed" ? <TrustMark kind="unconfirmed" /> : null;
}

/** One reason it fits. A tick only for our own records: a web find's facts are not checked yet (G4, G8). */
function Reason({ o }: { o: AskOption }) {
  const c = useTheme().colors;
  const ours = o.origin === "database";
  return o.why ? (
    <View style={{ flexDirection: "row", gap: space[1], alignItems: "flex-start" }}>
      <Icon name={ours ? "check-circle" : "info"} fill size={16} color={ours ? c.success : c["text-muted"]} />
      <Text variant="footnote" weight={600} style={{ flex: 1 }}>{o.why}</Text>
    </View>
  ) : null;
}

/** "Plan this" and "Save" on every card, and the way to book or buy where the answer carries one. The rest is on its page. */
function Actions({ o, h, id }: { o: AskOption; h: CardHandlers; id?: string }) {
  const canPlan = o.actions.some((a) => a.kind === "plan_this") && h.onPlan;
  const tickets = o.actions.find((a) => a.kind === "tickets") as { url: string } | undefined;
  const canBook = !!h.onBook && hasBookingAction(o);
  const canSave = !!h.onSave && o.origin === "database";
  if (!canPlan && !canBook && !tickets && !canSave) return null;
  return (
    <View style={{ flexDirection: "row", flexWrap: "wrap", columnGap: space[2], alignItems: "center" }}>
      {canPlan ? <Button size="sm" kind="tinted" onPress={() => h.onPlan!(o)} label={id ? undefined : `Plan this: ${o.title}`} testID={id}>Plan this</Button> : null}
      {canBook ? <Button size="sm" kind="plain" onPress={() => h.onBook!(o)} label={id ? undefined : `Book ${o.title}`} testID="book-this">Book</Button> : null}
      {tickets ? <Button size="sm" kind="plain" onPress={() => h.onLink(tickets.url)}>Get tickets</Button> : null}
      {canSave ? <Button size="sm" kind="plain" icon="bookmark-simple" selected={!!h.saved} onPress={() => h.onSave!(o)} label={h.saved ? `Saved ${o.title}` : `Save ${o.title}`}>{h.saved ? "Saved" : "Save"}</Button> : null}
    </View>
  );
}

/** Short cautions (an age limit, "Sold out") read as a line, never hidden behind a tag; one tag per card is the kit's rule. */
const isShort = (t: string) => /^\d+\+$/.test(t) || t === "Sold out";

function Cautions({ o }: { o: AskOption }) {
  const short = o.cautions.filter(isShort);
  if (!short.length) return null;
  return (
    <View style={{ flexDirection: "row", flexWrap: "wrap", columnGap: space[3] }}>
      {short.map((t) => <Text key={t} variant="footnote" color={t === "Sold out" ? "warning" : "text-2"} weight={600}>{t}</Text>)}
    </View>
  );
}

/** Longer cautions read as a line ("Allergy info not confirmed by the venue"). */
function CautionLines({ o }: { o: AskOption }) {
  const lines = o.cautions.filter((t) => !isShort(t));
  if (!lines.length) return null;
  return (
    <View style={{ gap: space[1] }}>
      {lines.map((t) => <Text key={t} variant="footnote" color="warning" weight={600}>{t}</Text>)}
    </View>
  );
}

/** Tilly's pick: the big card. Four lines (name, facts, one reason, when it was checked), every caution, then the buttons (F11). */
export function PickCard({ o, now, h }: { o: AskOption; now: number; h: CardHandlers }) {
  return (
    <Surface>
      <Pressable role="button" feedback="dim" aria-label={`${o.title}. ${metaLine(o, now)}. ${o.why}.${canOpen(o) ? " Open" : ""}`} disabled={!canOpen(o)} onPress={() => h.onOpen(o)} testID={`option-${o.refId}`}>
        <Photo height={PICK_PHOTO} radius={space[0]} alt={o.title}>
          <View style={{ position: "absolute", top: space[3], left: space[3] }}><Tag kind="glass" icon="sparkle">My pick</Tag></View>
        </Photo>
      </Pressable>
      <View style={{ paddingHorizontal: space[4], paddingTop: space[3], paddingBottom: space[3], gap: space[1] }}>
        <Text variant="title-3" heading>{o.title}</Text>
        <Text variant="footnote" color="text-muted">{metaLine(o, now)}</Text>
        <Reason o={o} />
        <Doubt o={o} />
        <Cautions o={o} />
        <CautionLines o={o} />
        <Proof o={o} now={now} onLink={h.onLink} />
        <LinkHidden o={o} />
        <Actions o={o} h={h} id="plan-this" />
      </View>
    </Surface>
  );
}

/** The other results: a flat row with the same four lines. No photo in the data yet: a quiet plain square, never a stock picture. */
export function OptionRow({ o, now, h, compact }: { o: AskOption; now: number; h: CardHandlers; compact?: boolean }) {
  const size = compact ? THUMB_COMPACT : THUMB;
  const pad = space[3];
  return (
    <Surface flat>
      <View style={{ flexDirection: "row", gap: space[3], padding: pad, paddingBottom: space[1], alignItems: "flex-start" }}>
        <Pressable role="button" feedback="dim" aria-label={`${o.title}. ${metaLine(o, now)}. ${o.trust}.${canOpen(o) ? " Open" : ""}`} disabled={!canOpen(o)} onPress={() => h.onOpen(o)} style={{ flexDirection: "row", gap: space[3], flex: 1, alignItems: "flex-start", minHeight: size }} testID={`option-${o.refId}`}>
          <Photo quiet width={size} height={size} radius={radius.md} />
          <View style={{ flex: 1, gap: space[1] }}>
            <Text variant="headline" heading lines={2}>{o.title}</Text>
            <Text variant="footnote" color="text-muted">{metaLine(o, now)}</Text>
            <Reason o={o} />
            <Doubt o={o} />
            <Cautions o={o} />
          </View>
        </Pressable>
      </View>
      {/* Warnings always show, chat or not (plan/03 G4: unknown allergens read "not confirmed"). */}
      <View style={{ paddingHorizontal: pad, paddingBottom: space[2] }}>
        <CautionLines o={o} />
        <Proof o={o} now={now} onLink={h.onLink} />
        <LinkHidden o={o} />
        {/* Buttons beside the row's "open" press, never inside it. Spoken with the name: a list has several. */}
        <Actions o={o} h={h} />
      </View>
    </Surface>
  );
}
