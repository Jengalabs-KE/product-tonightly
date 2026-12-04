/**
 * The event page (screen 19): details, where it came from and when we checked, Get tickets (the
 * organiser's own link) and Plan this. Tickets are never sold here (docs/product/09).
 */
import { ApiCallError, type ResponseOf } from "@tonightly/contracts";
import { Badge, Button, Card, Freshness, IconButton, Illustration, Notice, SegmentedControl, Text, TrustLabel, useTheme } from "@tonightly/ui-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useEffect, useState } from "react";
import { Pressable, ScrollView, Share, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useAnalytics, useApi, useSession } from "@/src/shell/Shell";
import { LoadError, Loading } from "../explore/components/Parts";
import { useLowData } from "../explore/hub/lowData";
import type { ViewFrom } from "../explore/hub/nav";
import { useSaves } from "../explore/hub/saves";
import { notifyAfterSaveScroll } from "../suggest/afterSave";
import { cityParts, DAY_SHORT, MONTH_SHORT, whenText } from "../explore/hub/time";
import { useAsync } from "../explore/hub/useHub";
import { artFor, artVariant, brandWords, checked, eventPrice, humanise } from "../explore/hub/words";
import { ReviewsTab } from "../place/ReviewsTab";
import { openOut, pitchablePlans, PitchSheet, ReportSheet } from "../place/sheets";

type Event = ResponseOf<"getEvent">["event"];

const FROM: readonly ViewFrom[] = ["feed", "search", "map", "ask", "plan", "link", "profile", "list", "notification", "whatsapp"];

const LABEL_WORDS = {
  verified: "Confirmed by the organiser or our team.",
  found: "Found on a public page (the organiser's site, a ticket page or social post).",
  unconfirmed: "Not confirmed yet. Check the organiser's link before you go.",
} as const;

const STATUS: Record<string, { text: string; tone: "error" | "warning" }> = {
  cancelled: { text: "Cancelled", tone: "error" },
  sold_out: { text: "Sold out", tone: "error" },
  postponed: { text: "Postponed", tone: "warning" },
  moved: { text: "Moved", tone: "warning" },
  expected: { text: "Date not confirmed", tone: "warning" },
};

/** A ticket link we may open: http(s) only. */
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
      <View style={{ flex: 1, backgroundColor: c.bg, paddingTop: insets.top + 6, paddingHorizontal: 20, gap: 16 }}>
        <IconButton icon="caret-left" label="Back" onPress={() => (router.canGoBack() ? router.back() : router.replace("/explore"))} />
        {gone ? <Notice tone="plain" icon="info">This event isn't listed any more. It may have ended or been taken down.</Notice> : <LoadError error={data.error} onRetry={data.reload} />}
      </View>
    );
  }
  if (!data.data) return <View style={{ flex: 1, backgroundColor: c.bg, paddingTop: insets.top + 60 }}><Loading label="Loading the event" /></View>;
  return <EventBody event={data.data.event} from={from} />;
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
  const plans = useAsync(`plans:${signedIn}`, () => (signedIn ? api.call("listPlans") : Promise.resolve({ plans: [] })));
  const venue = useAsync(`venue:${event.placeId}`, () => (event.placeId ? api.call("getPlace", { params: { placeId: event.placeId } }).then((r) => r.place, () => null) : Promise.resolve(null)));
  const open = pitchablePlans(plans.data?.plans ?? []);
  const now = new Date();
  const start = cityParts(new Date(event.startsAt), event.timeZone);
  const fresh = checked(event.lastChecked, "event", now);
  const ticket = safeTicketUrl(event.ticketUrl);
  const status = STATUS[event.status];
  const ended = new Date(event.endsAt ?? event.startsAt).getTime() < now.getTime() - 3 * 3600_000;
  const target = { eventId: event.id };
  const saved = saves.isSaved(target);
  const where = [venue.data?.name ?? event.venueText, venue.data?.address].filter(Boolean).join(", ");
  const getTickets = async () => {
    if (!ticket) return;
    // The event's ID rides on both events: Trending now counts a tap only for an item it can name.
    analytics.track("ticket_link_tapped", { affiliate: false }, target);
    const ok = await openOut(ticket, "ticket", (kind) => analytics.track("outbound_link_tapped", { kind, affiliate: false }, target));
    if (!ok) setNotice("That link didn't open on this phone.");
  };
  const share = async () => {
    const web = process.env.EXPO_PUBLIC_WEB_URL;
    try {
      await Share.share({ message: `${event.title}, ${whenText(event.startsAt, event.endsAt, now, event.timeZone)} — found on Plansy${web ? ` ${web.replace(/\/$/, "")}/events/${event.id}` : ""}` });
    } catch {
      // closed
    }
  };
  return (
    <View style={{ flex: 1, backgroundColor: c.bg }} testID="event">
      <ScrollView testID="event-scroll" contentContainerStyle={{ paddingBottom: 24 }} onScroll={(e) => notifyAfterSaveScroll(e.nativeEvent.contentOffset.y)} scrollEventThrottle={16}>
        {lowData ? <View style={{ height: insets.top + 56 }} /> : (
          <Illustration kind={artFor(event.category, null)} variant={artVariant(event.id)} label={`Illustration standing in for the poster of ${event.title}`} style={{ height: 280 }} />
        )}
        <View style={{ position: "absolute", top: insets.top + 6, left: 16, right: 16, flexDirection: "row", justifyContent: "space-between" }}>
          <IconButton icon="caret-left" variant="glass" label="Back" onPress={() => (router.canGoBack() ? router.back() : router.replace("/explore"))} />
          <View style={{ flexDirection: "row", gap: 8 }}>
            <IconButton icon="share-fat" variant="glass" label="Share" onPress={() => void share()} />
            <IconButton icon="heart" iconWeight={saved ? "fill" : "regular"} variant="glass" selected={saved} label={saved ? `Saved: ${event.title}. Tap to unsave` : `Save ${event.title}`}
              onPress={() => (saves.canSave ? void saves.toggle(target, event.title) : router.push("/welcome"))} />
          </View>
        </View>
        <View style={{ paddingHorizontal: 20, marginTop: lowData ? 0 : -44, gap: 10 }}>
          <View style={{ flexDirection: "row", alignItems: "flex-end", gap: 12 }}>
            <View accessible aria-label={`${DAY_SHORT[start.dow]} ${start.day} ${MONTH_SHORT[start.month - 1]}`}
              style={{ width: 76, borderRadius: 16, backgroundColor: c.surface, borderWidth: 1, borderColor: c.line, overflow: "hidden", alignItems: "center" }}>
              <View style={{ alignSelf: "stretch", backgroundColor: c.accent, paddingVertical: 4, alignItems: "center" }}>
                <Text variant="overline" color="inherit" style={{ color: c["on-accent"] }}>{DAY_SHORT[start.dow]!}</Text>
              </View>
              <Text variant="title-1" heading>{String(start.day)}</Text>
              <Text variant="caption" color="muted" style={{ paddingBottom: 6 }}>{MONTH_SHORT[start.month - 1]!}</Text>
            </View>
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6, paddingBottom: 4, flex: 1 }}>
              {event.ageLimit && event.ageLimit >= 18 ? <Badge tone="dusk">{`${event.ageLimit}+`}</Badge> : null}
              {status ? <Badge tone={status.tone} icon="warning">{status.text}</Badge> : null}
              {ended ? <Badge tone="promo">Ended</Badge> : null}
            </View>
          </View>
          <Text variant="title-1" heading>{event.title}</Text>
          <Text variant="body" color="text-2">{[where || "Venue to be confirmed", whenText(event.startsAt, event.endsAt, now, event.timeZone)].join(" · ")}</Text>
          <Card flat style={{ padding: 14, gap: 4 }}>
            <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
              <Text variant="label">Tickets</Text>
              <Text variant="label">{eventPrice(event.priceFromMinor, event.currency)}</Text>
            </View>
            <Text variant="caption" color="muted">{ticket ? "Sold by the organiser on their own page. Plansy doesn't sell tickets or take a fee." : "No ticket link yet. Check with the organiser."}</Text>
          </Card>
          <View style={{ gap: 8 }}>
            <TrustLabel kind={event.label} />
            <Text variant="body" color="text-2">{LABEL_WORDS[event.label]}</Text>
            <Freshness pill stale={fresh.stale}>{fresh.text}</Freshness>
            <Text variant="caption" color="muted">{`Source: ${event.organiserName ? brandWords(event.organiserName) : event.label === "found" ? "a public page" : event.label === "verified" ? "organiser not named" : "not confirmed yet"}`}</Text>
          </View>
          {notice ? <Notice tone="error" icon="warning-circle">{notice}</Notice> : null}

          <View style={{ marginTop: 10 }}>
            <SegmentedControl label="Event sections" value={tab} onChange={(v) => setTab(v as "about" | "takes")} options={[{ value: "about", label: "About" }, { value: "takes", label: "Takes" }]} />
          </View>
          {tab === "about" ? (
            <View style={{ gap: 12, marginTop: 4 }} testID="event-about">
              {event.description ? <Text variant="body">{brandWords(event.description)}</Text> : null}
              {event.performers.length ? (
                <View style={{ gap: 6 }}>
                  <Text variant="label" heading>Line-up</Text>
                  {event.performers.map((p) => <Text key={p} variant="body" color="text-2">{`• ${p}`}</Text>)}
                </View>
              ) : null}
              {event.dressCode ? <Text variant="body" color="text-2">{`Dress code: ${event.dressCode}`}</Text> : null}
              {event.organiserName ? <Text variant="body" color="text-2">{`Organiser: ${brandWords(event.organiserName)}`}</Text> : null}
              <Text variant="caption" color="muted">{`Category: ${humanise(event.category)}`}</Text>
              {event.placeId ? (
                <Button variant="secondary" icon="storefront" onPress={() => router.push(`/place/${event.placeId}?from=link` as never)}>{`About the venue${venue.data ? `: ${venue.data.name}` : ""}`}</Button>
              ) : null}
            </View>
          ) : (
            <ReviewsTab target={{ eventId: event.id }} />
          )}
          <Pressable role="button" onPress={() => setSheet("report")} hitSlop={10} style={{ marginTop: 24, alignSelf: "center", minHeight: 44, justifyContent: "center" }} testID="report-problem">
            <Text variant="label" color="primary">Report a problem</Text>
          </Pressable>
        </View>
      </ScrollView>
      <View style={{ flexDirection: "row", gap: 10, paddingHorizontal: 20, paddingTop: 12, paddingBottom: insets.bottom + 12, backgroundColor: c.bg, borderTopWidth: 1, borderTopColor: c.line }}>
        {/* Nothing to plan around an event that is off, moved or over. */}
        {ended || ["cancelled", "postponed", "moved"].includes(event.status) ? null : open.length ? (
          <Button variant="ghost" icon="pitch" label={`Pitch ${event.title} to a plan, or start a new plan`} onPress={() => setSheet("pitch")} testID="pitch">Pitch</Button>
        ) : (
          <Button variant="ghost" icon="users-three" onPress={() => router.push(`/plans?eventId=${event.id}` as never)} testID="plan-this">Plan this</Button>
        )}
        <View style={{ flex: 1 }}>
          <Button full icon="ticket" disabled={!ticket || event.status === "cancelled" || ended} onPress={() => void getTickets()} testID="get-tickets">
            {event.status === "sold_out" ? "Sold out: see the page" : "Get tickets"}
          </Button>
        </View>
      </View>
      <PitchSheet open={sheet === "pitch"} onClose={() => setSheet(null)} plans={open} target={target} name={event.title} source={from === "search" ? "search" : from === "link" ? "link_paste" : "feed"} />
      <ReportSheet open={sheet === "report"} onClose={() => setSheet(null)} target={{ kind: "event", id: event.id }} name={event.title} />
    </View>
  );
}
