import { View } from "react-native";
import { openBookingSheet, type BookingItem } from "../../plan/booking";
import { Button, Icon, IconButton, Photo, Pressable, ProofLine, SourceLine, Surface, Tag, Text, TrustMark, radius, space, useTheme } from "@/src/ui";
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

function Proof({ o, now }: { o: AskOption; now: number }) {
  const src = o.sources[0];
  // Nobody checked it (U30): the label carries the source's date and nothing says "checked".
  if (o.freshness.seenOnly) {
    return <ProofLine text={sentence(o.freshness.label)} stale source={src && o.origin !== "live" ? `From ${sourceWords(src.label)}` : undefined} />;
  }
  if (o.origin === "live" || o.trust !== "verified") {
    return src ? <SourceLine source={sourceWords(src.label)} checked={o.freshness.label.replace(/^checked /, "")} href={safeUrl(src.url) ?? undefined} verb={o.origin === "live" ? "Found on" : "From"} /> : <ProofLine text={sentence(o.freshness.label)} stale={isStale(o, now)} />;
  }
  return <ProofLine text={sentence(o.freshness.label)} stale={isStale(o, now)} />;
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

/** Tilly's pick: the big card (prototype screen "Ask results"). */
export function PickCard({ o, now, h }: { o: AskOption; now: number; h: CardHandlers }) {
  const c = useTheme().colors;
  const canPlan = o.actions.some((a) => a.kind === "plan_this") && h.onPlan;
  const tickets = o.actions.find((a) => a.kind === "tickets") as { url: string } | undefined;
  const canBook = !!h.onBook && hasBookingAction(o);
  return (
    <Surface>
      <Pressable role="button" feedback="dim" aria-label={`${o.title}. ${metaLine(o, now)}. ${o.why}.${canOpen(o) ? " Open" : ""}`} disabled={!canOpen(o)} onPress={() => h.onOpen(o)} testID={`option-${o.refId}`}>
        <Photo height={PICK_PHOTO} radius={space[0]} alt={o.title}>
          <View style={{ position: "absolute", top: space[3], left: space[3] }}><Tag kind="glass" icon="sparkle">My pick</Tag></View>
        </Photo>
      </Pressable>
      <View style={{ paddingHorizontal: space[4], paddingTop: space[3], paddingBottom: space[4], gap: space[2] }}>
        <Text variant="title-3" heading>{o.title}</Text>
        <Text variant="footnote" color="text-muted">{metaLine(o, now)}</Text>
        <TrustMark kind={o.trust} />
        {o.why ? (
          <View style={{ flexDirection: "row", gap: space[2], alignItems: "flex-start" }}>
            {/* A tick only for our own records: a web find's facts are not checked yet (G4, G8). */}
            <Icon name={o.origin === "database" ? "check-circle" : "info"} fill size={16} color={o.origin === "database" ? c.success : c["text-muted"]} />
            <Text variant="callout" style={{ flex: 1 }}>{o.why}</Text>
          </View>
        ) : null}
        <Cautions o={o} />
        <CautionLines o={o} />
        <Proof o={o} now={now} />
        <LinkHidden o={o} />
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space[2], marginTop: space[2], alignItems: "center" }}>
          {canPlan ? <View style={{ flexGrow: 1, minWidth: space[16] * 2 }}><Button size="sm" kind="tinted" icon="users-three" full onPress={() => h.onPlan!(o)} testID="plan-this">Plan this</Button></View> : null}
          {canBook ? <View style={{ flexGrow: 1, minWidth: space[16] * 2 }}><Button size="sm" kind="plain" icon="check-circle" full onPress={() => h.onBook!(o)} testID="book-this">Book</Button></View> : null}
          {tickets ? <View style={{ flexGrow: 1, minWidth: space[16] * 2 }}><Button size="sm" kind="plain" icon="ticket" full onPress={() => h.onLink(tickets.url)}>Get tickets</Button></View> : null}
          {canOpen(o) ? <Button size="sm" kind="plain" onPress={() => h.onOpen(o)} label={o.origin === "live" ? `Open the source for ${o.title}` : `Details for ${o.title}`}>{o.origin === "live" ? "Source" : "Details"}</Button> : null}
          {h.onSave && o.origin === "database" ? <IconButton icon="bookmark-simple" selected={h.saved} label={h.saved ? `Saved ${o.title}` : `Save ${o.title}`} onPress={() => h.onSave!(o)} /> : null}
        </View>
      </View>
    </Surface>
  );
}

/** The other results: a flat row (prototype "Ask results", cards two and three). No photo in the data yet: a quiet plain square, never a stock picture. */
export function OptionRow({ o, now, h, compact }: { o: AskOption; now: number; h: CardHandlers; compact?: boolean }) {
  const size = compact ? THUMB_COMPACT : THUMB;
  const pad = space[3];
  const canBook = !!h.onBook && hasBookingAction(o);
  return (
    <Surface flat>
      <View style={{ flexDirection: "row", gap: space[3], padding: pad, alignItems: "flex-start" }}>
        <Pressable role="button" feedback="dim" aria-label={`${o.title}. ${metaLine(o, now)}. ${o.trust}.${canOpen(o) ? " Open" : ""}`} disabled={!canOpen(o)} onPress={() => h.onOpen(o)} style={{ flexDirection: "row", gap: space[3], flex: 1, alignItems: "flex-start", minHeight: size }} testID={`option-${o.refId}`}>
          <Photo quiet width={size} height={size} radius={radius.md} />
          <View style={{ flex: 1, gap: space[1] }}>
            <Text variant="headline" heading lines={1}>{o.title}</Text>
            <Text variant="footnote" color="text-muted">{metaLine(o, now)}</Text>
            {compact && o.why ? <Text variant="footnote" color={o.origin === "database" ? "success" : "text-2"} weight={600} lines={1}>{o.why}</Text> : null}
            <TrustMark kind={o.trust} />
            <Cautions o={o} />
          </View>
        </Pressable>
      </View>
      {/* Warnings always show, chat or not (plan/03 G4: unknown allergens read "not confirmed"). */}
      <View style={{ paddingHorizontal: pad, paddingBottom: pad, gap: space[1] }}>
        <CautionLines o={o} />
        <Proof o={o} now={now} />
        <LinkHidden o={o} />
        {/* Its own button beside the row's "open" press, never inside it. Spoken with the name: a list has several. */}
        {canBook ? <Button size="sm" kind="plain" icon="check-circle" onPress={() => h.onBook!(o)} label={`Book ${o.title}`} testID="book-this">Book</Button> : null}
      </View>
    </Surface>
  );
}
