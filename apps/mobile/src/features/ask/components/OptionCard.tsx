import { Badge, Button, Card, Freshness, Icon, IconButton, Illustration, SourceLine, Text, TrustLabel, useTheme } from "@tonightly/ui-native";
import { Pressable, View } from "react-native";
import { openBookingSheet, type BookingItem } from "../../plan/booking";
import type { AskOption } from "../model/contract";
import { artFor, isStale, metaLine, sentence } from "./format";
import { safeUrl } from "./actions";

export interface CardHandlers {
  onOpen: (o: AskOption) => void;
  onPlan?: (o: AskOption) => void;
  /**
   * The Book button on Tilly's pick card. Tilly's answer is one of the four places Book lives (spec 2.6), so the
   * Ask screen passes `openBookFromOption`. The button shows only for a place whose answer carries a booking action.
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
  return /^their /i.test(label) ? label.replace(/^Their/, "their") : `the ${label.charAt(0).toLowerCase()}${label.slice(1)}`;
}

function Proof({ o, now }: { o: AskOption; now: number }) {
  const src = o.sources[0];
  if (o.origin === "live" || o.trust !== "verified") {
    return src ? <SourceLine source={sourceWords(src.label)} checked={o.freshness.label.replace(/^checked /, "")} href={safeUrl(src.url) ?? undefined} verb={o.origin === "live" ? "Found on" : "From"} /> : <Freshness stale={isStale(o, now)}>{sentence(o.freshness.label)}</Freshness>;
  }
  return <Freshness stale={isStale(o, now)}>{sentence(o.freshness.label)}</Freshness>;
}

function Cautions({ o }: { o: AskOption }) {
  if (!o.cautions.length) return null;
  return (
    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
      {o.cautions.map((t) => (/^\d+\+$/.test(t) || t === "Sold out" ? <Badge key={t} tone="warning">{t}</Badge> : null))}
    </View>
  );
}

/** Longer cautions read as a line, not a badge ("Allergy info not confirmed by the venue"). */
function CautionLines({ o }: { o: AskOption }) {
  const lines = o.cautions.filter((t) => !/^\d+\+$/.test(t) && t !== "Sold out");
  if (!lines.length) return null;
  return (
    <View style={{ gap: 2 }}>
      {lines.map((t) => <Text key={t} variant="caption" color="warning" weight={600}>{t}</Text>)}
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
    <Card>
      <Pressable role="button" aria-label={`${o.title}. ${metaLine(o, now)}. ${o.why}. Open`} onPress={() => h.onOpen(o)} testID={`option-${o.refId}`}>
        <Illustration kind={artFor(o)} style={{ height: 150 }} topLeft={<><Badge tone="glow" icon="sparkle" iconWeight="fill">My pick</Badge><TrustLabel kind={o.trust} /></>} />
      </Pressable>
      <View style={{ paddingHorizontal: 16, paddingTop: 14, paddingBottom: 16, gap: 8 }}>
        <Text variant="title-3" heading>{o.title}</Text>
        <Text variant="caption" color="muted">{metaLine(o, now)}</Text>
        {o.why ? (
          <View style={{ flexDirection: "row", gap: 6, alignItems: "flex-start" }}>
            {/* A tick only for our own records: a web find's facts are not checked yet (G4, G8). */}
            <Icon name={o.origin === "database" ? "check-circle" : "info"} weight="fill" size={16} color={o.origin === "database" ? c.success : c["text-muted"]} />
            <Text variant="caption" weight={500} style={{ flex: 1, fontSize: 13, lineHeight: 18 }}>{o.why}</Text>
          </View>
        ) : null}
        <Cautions o={o} />
        <CautionLines o={o} />
        <Proof o={o} now={now} />
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 6, alignItems: "center" }}>
          {canPlan ? <View style={{ flexGrow: 1, minWidth: 130 }}><Button size="sm" variant="primary" icon="users-three" full onPress={() => h.onPlan!(o)} testID="plan-this">Plan this</Button></View> : null}
          {canBook ? <View style={{ flexGrow: 1, minWidth: 130 }}><Button size="sm" variant="secondary" icon="check-circle" full onPress={() => h.onBook!(o)} testID="book-this">Book</Button></View> : null}
          {tickets ? <View style={{ flexGrow: 1, minWidth: 130 }}><Button size="sm" variant="secondary" icon="ticket" full onPress={() => h.onLink(tickets.url)}>Get tickets</Button></View> : null}
          <Button size="sm" variant="ghost" onPress={() => h.onOpen(o)} label={o.origin === "live" ? `Open the source for ${o.title}` : `Details for ${o.title}`}>{o.origin === "live" ? "Source" : "Details"}</Button>
          {h.onSave && o.origin === "database" ? <IconButton icon="bookmark-simple" iconWeight={h.saved ? "fill" : "regular"} selected={h.saved} label={h.saved ? `Saved ${o.title}` : `Save ${o.title}`} onPress={() => h.onSave!(o)} /> : null}
        </View>
      </View>
    </Card>
  );
}

/** The other results: a flat row (prototype "Ask results", cards two and three). */
export function OptionRow({ o, now, h, compact }: { o: AskOption; now: number; h: CardHandlers; compact?: boolean }) {
  const size = compact ? 56 : 84;
  return (
    <Card flat>
      <View style={{ flexDirection: "row", gap: 12, padding: compact ? 10 : 12, alignItems: "flex-start" }}>
        <Pressable role="button" aria-label={`${o.title}. ${metaLine(o, now)}. ${o.trust}. Open`} onPress={() => h.onOpen(o)} style={{ flexDirection: "row", gap: 12, flex: 1, alignItems: "flex-start" }} testID={`option-${o.refId}`}>
          <Illustration kind={artFor(o)} variant={1} style={{ width: size, height: size, borderRadius: 14 }} />
          <View style={{ flex: 1, gap: 4 }}>
            <Text variant="label" heading style={{ fontSize: 15 }} truncate>{o.title}</Text>
            <Text variant="caption" color="muted">{metaLine(o, now)}</Text>
            {compact && o.why ? <Text variant="caption" color={o.origin === "database" ? "success" : "text-2"} weight={700} truncate>{o.why}</Text> : null}
            <View style={{ flexDirection: "row", gap: 6, flexWrap: "wrap" }}>
              <TrustLabel kind={o.trust} />
              {o.cautions.filter((t) => /^\d+\+$/.test(t) || t === "Sold out").map((t) => <Badge key={t} tone="warning">{t}</Badge>)}
            </View>
          </View>
        </Pressable>
      </View>
      {/* Warnings always show, chat or not (plan/03 G4: unknown allergens read "not confirmed"). */}
      <View style={{ paddingHorizontal: compact ? 10 : 12, paddingBottom: compact ? 10 : 12, marginTop: -4, gap: 4 }}>
        <CautionLines o={o} />
        {!compact || o.origin === "live" ? <Proof o={o} now={now} /> : null}
      </View>
    </Card>
  );
}
