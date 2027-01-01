/**
 * The event page (screen 19): details, where it came from and when we checked, Get tickets (the
 * organiser's own link) and Plan this. Tickets are never sold here (docs/product/09).
 */
import { ApiCallError, ageLabel, isMadeUpVenueName, MADE_UP_VENUE, ticketAlertOffered, webLink, type ResponseOf } from "@tonightly/contracts";
import { FreedAlertRow } from "../alerts/FreedAlert";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { Share, View, useWindowDimensions } from "react-native";
import { LoadError } from "../explore/components/Parts";
import Animated from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { contextFor, TillyHeaderButton } from "@/src/features/ask/anywhere";
import { useAnalytics, useApi, useSession } from "@/src/shell/Shell";
import { Appear, Button, IconButton, List, Notice, Photo, Pressable, ProofLine, Segmented, SharedPhoto, Skeleton, Surface, TAP, Tag, Text, TrustMark, radius, space, typeStyle, useTheme } from "@/src/ui";
import { HALF } from "../plan/ui/Button";
import { GonePage } from "../place/GonePage";
import { useLowData } from "../explore/hub/lowData";
import { LowDataBanner } from "../settings/LowDataParts";
import type { ViewFrom } from "../explore/hub/nav";
import type { Take } from "../explore/hub/routes";
import { useSaves } from "../explore/hub/saves";
import { notifyAfterSaveScroll } from "../suggest/afterSave";
import { cityParts, DAY_SHORT, MONTH_SHORT, whenText } from "../explore/hub/time";
import { useAsync, useWho } from "../explore/hub/useHub";
import { brandWords, checked, eventPrice, humanise } from "../explore/hub/words";
import { useTakesTab } from "../place/ReviewsTab";
import { useTabFade } from "../place/tabFade";
import { openOut, pitchablePlans, PitchSheet, ReportSheet } from "../place/sheets";

type Event = ResponseOf<"getEvent">["event"];

const takeKey = (t: Take) => t.id;

const FROM: readonly ViewFrom[] = ["feed", "search", "map", "ask", "plan", "link", "profile", "list", "notification", "whatsapp"];

const LABEL_WORDS = {
  verified: "Listed by two sources, or checked by our team.",
  found: "Found on a public page (the organiser's site, a ticket page or social post).",
  unconfirmed: "Check the organiser's page before you go.",
} as const;

const STATUS: Record<string, { text: string; tone: "error" | "warning" }> = {
  cancelled: { text: "Cancelled", tone: "error" },
  sold_out: { text: "Sold out", tone: "error" },
  postponed: { text: "Postponed", tone: "warning" },
  moved: { text: "Moved", tone: "warning" },
  expected: { text: "Date not confirmed", tone: "warning" },
};

/** The quiet picture area at the top (no poster in the data yet: 160, F10), and the calendar tile that overlaps it. */
const HERO_HEIGHT = space[16] * 2 + space[8];
const DATE_TILE = space[16] + space[3];

/** A booking link we may open: http(s) only (things to do use it; tickets use the stricter webLink). */
export function safeTicketUrl(u: string | null | undefined): string | null {
  if (!u) return null;
  try {
    const url = new URL(u);
    return url.protocol === "https:" || url.protocol === "http:" ? url.toString() : null;
  } catch {
    return null;
  }
}

export function EventScreen() {
  const p = useLocalSearchParams<{ eventId: string; from?: string }>();
  const eventId = typeof p.eventId === "string" ? p.eventId : "";
  const api = useApi();
  const analytics = useAnalytics();
  const from = (FROM as readonly string[]).includes(p.from ?? "") ? (p.from as ViewFrom) : "link";
  const data = useAsync(`event:${eventId}`, () => api.call("getEvent", { params: { eventId } }));
  useEffect(() => {
    if (eventId) analytics.track("event_viewed", { from });
  }, [analytics, eventId, from]);
  const insets = useSafeAreaInsets();
  const c = useTheme().colors;
  const router = useRouter();
  if (data.status === "error") {
    const gone = data.error instanceof ApiCallError && data.error.status === 404;
    return (
      <View style={{ flex: 1, backgroundColor: c.bg, paddingTop: insets.top + space[2], paddingHorizontal: space.gutter, gap: space[4] }}>
        <IconButton icon="caret-left" label="Back" onPress={() => (router.canGoBack() ? router.back() : router.replace("/explore"))} />
        {gone ? <GonePage title="This event isn't listed any more." body="It may have ended or been taken down." onSearch={() => router.push("/search" as never)} /> : <View testID="load-failed"><LoadError what="this event" error={data.error} onRetry={data.reload} /></View>}
      </View>
    );
  }
  if (!data.data) return <EventLoading eventId={eventId} />;
  return <EventBody event={data.data.event} from={from} />;
}

/** The event page's shape while it loads: the photo box is there at once, so a card's photo has something to grow into. */
function EventLoading({ eventId }: { eventId: string }) {
  const insets = useSafeAreaInsets();
  const c = useTheme().colors;
  const router = useRouter();
  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <SharedPhoto kind="event" id={eventId}>
        <Photo height={HERO_HEIGHT} radius={space[0]} alt="Poster" quiet />
      </SharedPhoto>
      <View style={{ position: "absolute", top: insets.top + space[2], left: space.gutter }}>
        <IconButton icon="caret-left" onPhoto label="Back" onPress={() => (router.canGoBack() ? router.back() : router.replace("/explore"))} />
      </View>
      {/* The page's own lines (F20): the date tile, the title, where and when, the tickets, where it came from, the tabs; then the bar. */}
      <View role="progressbar" aria-label="Loading the event" aria-busy style={{ flex: 1, overflow: "hidden", paddingHorizontal: space.gutter, marginTop: -space[10], gap: space[3] }}>
        {/* The date tile as the card it will be: a grey box would read as part of the poster above it. */}
        <View style={{ width: DATE_TILE, height: DATE_TILE + space[3], borderRadius: radius.lg, backgroundColor: c.card, borderWidth: 0.5, borderColor: c.hair }} />
        <Skeleton width="70%" height={32} radius={8} />
        <Skeleton width="85%" height={44} radius={4} />
        <Skeleton width="55%" height={18} radius={4} />
        <Skeleton height={92} radius={radius.lg} />
        <Skeleton width="50%" height={18} radius={4} />
        <Skeleton width="70%" height={18} radius={4} />
        <View style={{ marginTop: space[3] }}><Skeleton height={TAP} radius={TAP / 2} /></View>
      </View>
      <View style={{ paddingHorizontal: space.gutter, paddingTop: space[3], paddingBottom: insets.bottom + space[3], borderTopWidth: 0.5, borderTopColor: c.hair }}>
        <Skeleton height={50} radius={25} />
      </View>
    </View>
  );
}

function EventBody({ event, from }: { event: Event; from: ViewFrom }) {
  const insets = useSafeAreaInsets();
  const c = useTheme().colors;
  const router = useRouter();
  const api = useApi();
  const analytics = useAnalytics();
  const session = useSession();
  const saves = useSaves();
  const lowData = useLowData();
  const [sheet, setSheet] = useState<"pitch" | "report" | null>(null);
  const [tab, setTab] = useState<"about" | "takes">("about");
  const [notice, setNotice] = useState<string | null>(null);
  const signedIn = session.status === "signedIn";
  const who = useWho();
  const takes = useTakesTab({ target: { eventId: event.id }, where: event.title, on: tab === "takes" });
  const fade = useTabFade(tab);
  const theme = useTheme();
  const { fontScale, width } = useWindowDimensions();
  // On a narrow phone the two buttons keep their words on one line, without the pictures.
  const narrow = width < 360;
  // Two lines of the venue's name and address, held before they are known, so nothing under them moves.
  const venueHeight = 2 * (typeStyle(theme, "body").lineHeight ?? 22) * fontScale;
  const plans = useAsync(`plans:${who}`, () => (signedIn ? api.call("listPlans") : Promise.resolve({ plans: [] })));
  const venue = useAsync(`venue:${event.placeId}`, () => (event.placeId ? api.call("getPlace", { params: { placeId: event.placeId } }).then((r) => r.place, () => null) : Promise.resolve(null)));
  const open = pitchablePlans(plans.data?.plans ?? []);
  const now = new Date();
  const start = cityParts(new Date(event.startsAt), event.timeZone);
  const fresh = checked(event.lastChecked, "event", now);
  const ticket = webLink(event.ticketUrl);
  const source = event.source;
  const sourceUrl = source?.url?.startsWith("https://") ? webLink(source.url) : null;
  // With "via NAME" on the page, no other line says anything about a source.
  const labelWords = !source ? LABEL_WORDS[event.label] : event.label === "found" ? "Check details before you buy." : event.label === "unconfirmed" ? LABEL_WORDS.unconfirmed : null;
  const status = STATUS[event.status];
  const ended = new Date(event.endsAt ?? event.startsAt).getTime() < now.getTime() - 3 * 3600_000;
  const target = { eventId: event.id };
  const saved = saves.isSaved(target);
  const where = [venue.data?.name ?? event.venueText, venue.data?.address].filter(Boolean).join(", ");
  // The age limit is part of the plain line: the one tag is for the state.
  const when = [whenText(event.startsAt, event.endsAt, now, event.timeZone), ageLabel(event.ageLimit)].filter(Boolean).join(" · ");
  // Nothing to plan around an event that is off, moved or over.
  const plannable = !ended && !["cancelled", "postponed", "moved"].includes(event.status);
  // With no real ticket link there is no ticket button, and with nothing to plan either, no bar.
  const hasBar = plannable || !!ticket;
  const getTickets = async () => {
    if (!ticket) return;
    // The event's ID rides on both events: Trending now counts a tap only for an item it can name.
    analytics.track("ticket_link_tapped", { affiliate: false }, target);
    const ok = await openOut(ticket, "ticket", (kind) => analytics.track("outbound_link_tapped", { kind, affiliate: false }, target));
    if (!ok) setNotice("That link didn't open on this phone.");
  };
  const openSource = async () => {
    // Not counted: the tracking plan has no kind for a source link.
    if (sourceUrl && !(await openOut(sourceUrl, "ticket", () => undefined))) setNotice("That link didn't open on this phone.");
  };
  const share = async () => {
    const web = process.env.EXPO_PUBLIC_WEB_URL;
    try {
      await Share.share({ message: `${event.title}, ${whenText(event.startsAt, event.endsAt, now, event.timeZone)} — found on Plansy${web ? ` ${web.replace(/\/$/, "")}/events/${event.id}` : ""}` });
    } catch {
      // closed
    }
  };
  const renderRow = takes.renderRow;
  const row = useCallback((t: Take) => <Animated.View style={[{ paddingHorizontal: space.gutter, paddingTop: space[3] }, fade]}>{renderRow(t)}</Animated.View>, [renderRow, fade]);
  const header = (
      <View>
        {/* No poster in the data yet: the kit's "No photo yet" fallback stands in, never a stock picture. */}
        {/* The drawn fallback is a small file, so it stays with low data on (U1 low-data). */}
        <SharedPhoto kind="event" id={event.id}>
          <Photo height={HERO_HEIGHT} radius={space[0]} alt={`Poster of ${event.title}`} />
        </SharedPhoto>
        <View style={{ position: "absolute", top: insets.top + space[2], left: space.gutter, right: space.gutter, flexDirection: "row", justifyContent: "space-between" }}>
          <IconButton icon="caret-left" onPhoto label="Back" onPress={() => (router.canGoBack() ? router.back() : router.replace("/explore"))} />
          <View style={{ flexDirection: "row", gap: space[2] }}>
            <TillyHeaderButton context={contextFor("event", { name: event.title, id: event.id })} />
            <IconButton icon="share-fat" onPhoto label="Share" onPress={() => void share()} />
            <IconButton icon="heart" onPhoto selected={saved} label={saved ? `Saved: ${event.title}. Tap to unsave` : `Save ${event.title}`}
              onPress={() => (saves.canSave ? void saves.toggle(target, event.title) : router.push("/welcome"))} />
          </View>
        </View>
        <Appear rise={0} style={{ paddingHorizontal: space.gutter, marginTop: -space[10], gap: space[3] }}>
          <View style={{ flexDirection: "row", alignItems: "flex-end", gap: space[3] }}>
            <View accessible aria-label={`${DAY_SHORT[start.dow]} ${start.day} ${MONTH_SHORT[start.month - 1]}`}
              style={{ width: DATE_TILE, borderRadius: radius.lg, backgroundColor: c.card, borderWidth: 0.5, borderColor: c.hair, overflow: "hidden", alignItems: "center" }}>
              <Text variant="footnote" color="text-2" weight={600} style={{ paddingTop: space[2] }}>{DAY_SHORT[start.dow]!}</Text>
              <Text variant="title-1" heading>{String(start.day)}</Text>
              <Text variant="footnote" color="text-muted" style={{ paddingBottom: space[2] }}>{MONTH_SHORT[start.month - 1]!}</Text>
            </View>
            {/* One tag at most, and the status wins: a cancelled or sold-out event must say so first. */}
            <View style={{ flex: 1, gap: space[1], paddingBottom: space[1] }}>
              {status ? <Text variant="headline" color={status.tone === "error" ? "error" : "warning"}>{status.text}</Text> : null}
              {ended ? <Tag>Ended</Tag> : event.label === "unconfirmed" ? <Tag kind="warning">Unconfirmed</Tag> : null}
            </View>
          </View>
          {/* Below the date tile, so it never sits over the hero (U1 low-data). */}
          {lowData ? <LowDataBanner onChange={() => router.push("/me")} /> : null}
          <Text variant="title-1" heading>{event.title}</Text>
          {isMadeUpVenueName(venue.data?.name) ? <Text variant="footnote" color="text-2">{MADE_UP_VENUE}</Text> : null}
          {event.placeId ? (
            <View style={{ gap: space[1] }}>
              <View testID="event-venue" style={{ minHeight: venueHeight }}>
                {venue.status === "loading" && !event.venueText
                  ? <Skeleton width="80%" height={16} radius={4} />
                  : <Text variant="body" color="text-2" lines={2}>{where || "Venue to be confirmed"}</Text>}
              </View>
              <Text variant="body" color="text-2">{when}</Text>
            </View>
          ) : (
            <Text variant="body" color="text-2">{[where || "Venue to be confirmed", when].join(" · ")}</Text>
          )}
          <Surface flat style={{ padding: space[4], gap: space[1] }}>
            <View style={{ flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", columnGap: space[3] }} testID="ticket-row">
              <Text variant="headline">Tickets</Text>
              <Text variant="headline">{eventPrice(event.priceFromMinor, event.currency)}</Text>
            </View>
            <Text variant="footnote" color="text-muted">{event.bookingNote ?? (ticket ? "Sold by the organiser on their own page. Plansy doesn't sell tickets or take a fee." : "No ticket link yet. Check with the organiser.")}</Text>
          </Surface>
          {/* pt28: only on sold-out events that have not started (DECISIONS #50). */}
          {!ended && !event.bookingNote && ticketAlertOffered(event, now) ? <FreedAlertRow target={{ kind: "ticket", eventId: event.id }} name={event.title} /> : null}
          <View style={{ gap: space[2] }}>
            {/* "Unconfirmed" is said once: the tag at the top, then what to do about it (F13). An event that is over has "Ended" there. */}
            {event.label === "unconfirmed" && !ended ? null : <TrustMark kind={event.label} />}
            {source ? (
              sourceUrl ? (
                <Pressable role="link" feedback="dim" aria-label={`via ${source.name}`} accessibilityHint="Opens the event there" onPress={() => void openSource()} style={{ minHeight: TAP, justifyContent: "center", alignSelf: "flex-start", maxWidth: "100%" }} testID="event-source">
                  <Text variant="body" color="primary-text" style={{ textDecorationLine: "underline" }}>{`via ${source.name}`}</Text>
                </Pressable>
              ) : <Text variant="body" color="text-2">{`via ${source.name}`}</Text>
            ) : null}
            {labelWords ? <Text variant="body" color="text-2">{labelWords}</Text> : null}
            <ProofLine text={fresh.text} stale={fresh.stale} />
            {/* What is not known is left out (F8). */}
            {!source && (event.organiserName || event.label === "found") ? <Text variant="footnote" color="text-muted">{`Source: ${event.organiserName ? brandWords(event.organiserName) : "a public page"}`}</Text> : null}
          </View>
          {notice ? <Notice tone="error" icon="warning-circle">{notice}</Notice> : null}

          <View style={{ marginTop: space[3] }}>
            <Segmented label="Event sections" value={tab} onChange={setTab} options={[{ value: "about", label: "About" }, { value: "takes", label: "Takes" }]} />
          </View>
          <Animated.View style={fade}>
            {tab === "about" ? (
              <View style={{ gap: space[3], marginTop: space[1] }} testID="event-about">
                {event.description ? <Text variant="body">{brandWords(event.description)}</Text> : null}
                {event.performers.length ? (
                  <View style={{ gap: space[2] }}>
                    <Text variant="headline" heading>Line-up</Text>
                    {event.performers.map((p) => <Text key={p} variant="body" color="text-2">{`• ${p}`}</Text>)}
                  </View>
                ) : null}
                {event.dressCode ? <Text variant="body" color="text-2">{`Dress code: ${event.dressCode}`}</Text> : null}
                {event.organiserName ? <Text variant="body" color="text-2">{`Organiser: ${brandWords(event.organiserName)}`}</Text> : null}
                <Text variant="footnote" color="text-muted">{`Category: ${humanise(event.category)}`}</Text>
                {/* No button to a page that is not there: null is a venue we could not read (removed, say). */}
                {event.placeId && venue.data !== null ? (
                  <Button kind="tinted" icon="storefront" onPress={() => router.push(`/place/${event.placeId}?from=link` as never)}>{`About the venue${venue.data ? `: ${venue.data.name}` : ""}`}</Button>
                ) : null}
              </View>
            ) : <View style={{ marginTop: space[1] }}>{takes.head}</View>}
          </Animated.View>
        </Appear>
      </View>
  );
  const footer = (
    <View style={{ paddingHorizontal: space.gutter, marginTop: space[3] }}>
      {tab === "takes" ? <Animated.View style={fade}>{takes.foot}</Animated.View> : null}
      <Pressable role="button" feedback="dim" onPress={() => setSheet("report")} hitSlop={space[2]} style={{ marginTop: space[6], alignSelf: "center", minHeight: TAP, justifyContent: "center" }} testID="report-problem">
        <Text variant="headline" color="primary-text">Report a problem</Text>
      </Pressable>
    </View>
  );
  return (
    <View style={{ flex: 1, backgroundColor: c.bg }} testID="event">
      {/* The page is one recycling list, so a long run of Takes stays quick: the page above, one row per Take, the rest below. */}
      <View style={{ flex: 1 }}>
        <List
          testID="event-scroll"
          data={tab === "takes" ? takes.rows : []}
          keyOf={takeKey}
          extraData={takes.rowState}
          renderItem={row}
          ListHeaderComponent={header}
          ListFooterComponent={footer}
          contentContainerStyle={{ paddingBottom: space[6] + (hasBar ? 0 : insets.bottom) }}
          onScroll={(e) => notifyAfterSaveScroll(e.nativeEvent.contentOffset.y)}
          scrollEventThrottle={16}
          keyboardShouldPersistTaps="handled"
          maintainVisibleContentPosition={{ disabled: true }}
        />
      </View>
      {hasBar ? (
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space[3], paddingHorizontal: space.gutter, paddingTop: space[3], paddingBottom: insets.bottom + space[3], backgroundColor: c.bg, borderTopWidth: 0.5, borderTopColor: c.hair }}>
          {plannable ? (
            <View style={HALF}>
              {open.length ? (
                <Button full icon={narrow ? undefined : "paper-plane-tilt"} label={`Pitch ${event.title} to a plan, or start a new plan`} onPress={() => setSheet("pitch")} testID="pitch">Pitch</Button>
              ) : (
                <Button full icon={narrow ? undefined : "users-three"} onPress={() => router.push(`/crew/pick/new-plan?eventId=${event.id}` as never)} testID="plan-this">Plan this</Button>
              )}
            </View>
          ) : null}
          {ticket ? (
            <View style={HALF}>
              <Button kind={plannable ? "tinted" : "filled"} full icon={narrow ? undefined : "ticket"} disabled={event.status === "cancelled" || ended} onPress={() => void getTickets()} testID="get-tickets">
                {event.status === "sold_out" ? "Sold out: see the page" : "Get tickets"}
              </Button>
            </View>
          ) : null}
        </View>
      ) : null}
      <PitchSheet open={sheet === "pitch"} onClose={() => setSheet(null)} plans={open} target={target} name={event.title} source={from === "search" ? "search" : from === "link" ? "link_paste" : "feed"} />
      <ReportSheet open={sheet === "report"} onClose={() => setSheet(null)} target={{ kind: "event", id: event.id }} name={event.title} />
    </View>
  );
}
