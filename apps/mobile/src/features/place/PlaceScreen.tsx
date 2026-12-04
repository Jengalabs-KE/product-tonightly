/**
 * The place page (screen 16, flow F-3): photo, name, badges, category, area, price, open now;
 * ratings by source and the freshness line; the action row (Book, Pitch to a plan, Save, Review,
 * Directions); tabs Overview, Menu, Reviews, Events; "Report a problem" at the bottom.
 */
import type { ResponseOf } from "@tonightly/contracts";
import {
  Badge, Button, Card, CredentialMark, Freshness, IconButton, Illustration, Notice, SegmentedControl, Text, useTheme,
} from "@tonightly/ui-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useEffect, useMemo, useState } from "react";
import { Platform, Pressable, ScrollView, Share, View, useWindowDimensions } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useAnalytics, useApi, useSession } from "@/src/shell/Shell";
import { ApiCallError } from "@tonightly/contracts";
import { AreaMap } from "../explore/components/AreaMap";
import { LoadError, Loading } from "../explore/components/Parts";
import { isMissingRoute } from "../explore/hub/call";
import { fromContractEvent, fromContractPlace, type EventItem } from "../explore/hub/cards";
import { openState, weekLines } from "../explore/hub/hours";
import { useLowData } from "../explore/hub/lowData";
import { openItem, type ViewFrom } from "../explore/hub/nav";
import type { MenuResponse, PlaceRatings } from "../explore/hub/routes";
import { useSaves } from "../explore/hub/saves";
import { agoText, shortDate } from "../explore/hub/time";
import { useAsync, useHubSource } from "../explore/hub/useHub";
import { artFor, artVariant, bookingWords, brandWords, categoryWord, checked, priceText, ratingText } from "../explore/hub/words";
import { ItemRow } from "../explore/components/ItemCard";
import { allergyNotice, allergySummary } from "./menu";
import { MenuTab, useMyAllergies } from "./MenuTab";
import { ReviewsTab } from "./ReviewsTab";
import { BookingSheetHost, openBookingSheet } from "../plan/booking";
import { placeReasons } from "../plan/booking/logic";
import { directionsUrl, openOut, pitchablePlans, PitchSheet, ReportSheet } from "./sheets";

type Place = ResponseOf<"getPlace">["place"];
type Tab = "overview" | "menu" | "reviews" | "events";

const FROM: readonly ViewFrom[] = ["feed", "search", "map", "ask", "plan", "link", "profile", "list", "notification", "whatsapp"];

/** "Hours checked 2 days ago": the venue's or our team's last check, else when a source last saw it. */
export function freshnessLine(p: Pick<Place, "lastVerified" | "lastSeen">, now: Date): { text: string; stale: boolean } {
  if (p.lastVerified) return { ...checked(p.lastVerified, "place", now), text: agoText(p.lastVerified, now, "Details checked") };
  if (p.lastSeen) return { text: agoText(p.lastSeen, now, "Last seen in a source"), stale: checked(p.lastSeen, "place", now).stale };
  return { text: "Not checked yet", stale: true };
}

export function PlaceScreen() {
  const p = useLocalSearchParams<{ placeId: string; from?: string; tab?: string; feed?: string; deal?: string; dealEnds?: string; dealTerms?: string; dealChecked?: string; dealStale?: string; dealSource?: string }>();
  const placeId = typeof p.placeId === "string" ? p.placeId : "";
  const api = useApi();
  const analytics = useAnalytics();
  const from = (FROM as readonly string[]).includes(p.from ?? "") ? (p.from as ViewFrom) : "link";
  const data = useAsync(`place:${placeId}`, () => api.call("getPlace", { params: { placeId } }));
  useEffect(() => {
    if (placeId) analytics.track("place_viewed", { from });
  }, [analytics, from, placeId]);
  const insets = useSafeAreaInsets();
  const c = useTheme().colors;
  const router = useRouter();
  if (data.status === "error") {
    const gone = data.error instanceof ApiCallError && data.error.status === 404;
    return (
      <View style={{ flex: 1, backgroundColor: c.bg, paddingTop: insets.top + 6, paddingHorizontal: 20, gap: 16 }}>
        <IconButton icon="caret-left" label="Back" onPress={() => (router.canGoBack() ? router.back() : router.replace("/explore"))} />
        {gone ? <Notice tone="plain" icon="info">This place isn't listed any more. It may have closed or been taken down.</Notice> : <LoadError error={data.error} onRetry={data.reload} />}
      </View>
    );
  }
  if (!data.data) return <View style={{ flex: 1, backgroundColor: c.bg, paddingTop: insets.top + 60 }}><Loading label="Loading the place" /></View>;
  // Native deep links drop the query (shell/links.ts); on the web a crafted link could carry a fake
  // offer, so the offer card shows only in the app until there is a deal route (B09 request).
  const offer: Offer | null = Platform.OS !== "web" && typeof p.deal === "string" && p.deal
    ? { title: p.deal, ends: p.dealEnds || null, terms: p.dealTerms || null, checked: p.dealChecked || "Not checked yet", stale: p.dealStale === "1", source: p.dealSource || "Source not recorded" }
    : null;
  // Pitch sources the contract knows: right_now, feed, search (a pasted link counts as link_paste).
  const pitchSource = p.feed === "right_now" ? "right_now" : from === "search" ? "search" : from === "link" ? "link_paste" : "feed";
  return <PlaceBody place={data.data.place} initialTab={(["overview", "menu", "reviews", "events"] as const).find((t) => t === p.tab) ?? "overview"} offer={offer} pitchSource={pitchSource} />;
}

/** A short quote cut at a word, with "…" when cut. */
function quote(t: string, max = 80): string {
  if (t.length <= max) return t;
  const cut = t.slice(0, max);
  return `${cut.slice(0, cut.lastIndexOf(" ") > 40 ? cut.lastIndexOf(" ") : max).trimEnd()}…`;
}

type Offer = { title: string; ends: string | null; terms: string | null; checked: string; stale: boolean; source: string };

/** The offer someone tapped in Deals or This weekend (no deal route yet: B09 request). */
function OfferCard({ offer }: { offer: Offer }) {
  return (
    <Card flat style={{ padding: 14, gap: 6 }}>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
        <Badge tone="glow" icon="sparkle">Offer</Badge>
        {offer.ends ? <Badge tone="dusk" icon="clock">{`Ends ${shortDate(offer.ends)}`}</Badge> : null}
        {offer.stale ? <Badge tone="warning" icon="warning">Offer may have ended</Badge> : null}
      </View>
      <Text variant="title-3" heading>{offer.title}</Text>
      {offer.terms && offer.terms !== offer.title ? <Text variant="body" color="text-2">{offer.terms}</Text> : null}
      <Text variant="caption" color="muted">{`${offer.checked} · ${offer.source}. The venue sets the terms: check with them before you go.`}</Text>
    </Card>
  );
}

function PlaceBody({ place, initialTab, offer, pitchSource }: { place: Place; initialTab: Tab; offer: Offer | null; pitchSource: "right_now" | "feed" | "search" | "link_paste" }) {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const theme = useTheme();
  const c = theme.colors;
  const router = useRouter();
  const api = useApi();
  const src = useHubSource();
  const analytics = useAnalytics();
  const session = useSession();
  const saves = useSaves();
  const lowData = useLowData();
  const mine = useMyAllergies();
  const { allergies } = mine;
  const [tab, setTab] = useState<Tab>(initialTab);
  // Each "See safe dishes" tap opens the menu filtered, even when the Menu tab is already open.
  const [safeOnly, setSafeOnly] = useState(0);
  const notTrading = place.status === "closed_temporarily" || place.status === "closed_permanently" || place.status === "opening_soon";
  const [sheet, setSheet] = useState<"pitch" | "report" | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const now = new Date();
  const signedIn = session.status === "signedIn";

  const ratings = useAsync(`ratings:${place.id}`, async (): Promise<PlaceRatings | null> => {
    try {
      return await src.hub("getPlaceRatings", { params: { placeId: place.id } });
    } catch (e) {
      if (isMissingRoute(e)) return null;
      throw e;
    }
  });
  const menu = useAsync(`menu:${place.id}`, async (): Promise<MenuResponse | null> => {
    try {
      return await src.hub("getPlaceMenu", { params: { placeId: place.id } });
    } catch (e) {
      if (isMissingRoute(e)) return null;
      throw e;
    }
  });
  const friends = useAsync(`friends:${place.id}:${signedIn}`, async () => {
    if (!signedIn) return [];
    try {
      return (await src.hub("listPlaceTakes", { params: { placeId: place.id }, query: { view: "network", limit: 5 } })).takes;
    } catch {
      return [];
    }
  });
  const plans = useAsync(`plans:${signedIn}`, () => (signedIn ? api.call("listPlans") : Promise.resolve({ plans: [] })));
  const open = pitchablePlans(plans.data?.plans ?? []);

  // A place that is not open (closed for now, closed for good, opening soon) never says "Open now".
  const hours = place.status === "open" ? openState(place.hours, now) : null;
  const fresh = freshnessLine(place, now);
  const price = priceText(place);
  const art = artFor(place.category, place.subcategory);
  const target = { placeId: place.id };
  const saved = saves.isSaved(target);
  const statusBadge = place.status === "closed_temporarily" ? "Closed for now" : place.status === "closed_permanently" ? "Closed for good" : place.status === "opening_soon" ? "Opening soon" : null;
  const credits = place.credits.map((x) => brandWords(x.attribution ?? x.source));
  const share = async () => {
    const web = process.env.EXPO_PUBLIC_WEB_URL;
    try {
      await Share.share({ message: `${place.name}${place.address ? `, ${place.address}` : ""} — found on Plansy${web ? ` ${web.replace(/\/$/, "")}/places/${place.id}` : ""}` });
    } catch {
      // The person closed the share sheet.
    }
  };
  const directions = async () => {
    const ok = await openOut(directionsUrl(place.location.lat, place.location.lng, place.name, Platform.OS), "directions", (kind) => analytics.track("outbound_link_tapped", { kind, affiliate: false }, target));
    if (!ok) setNotice("Your phone couldn't open a map app.");
  };
  const toggleSave = () => (saves.canSave ? void saves.toggle(target) : router.push("/welcome"));
  const planThis = () => {
    setSheet(null);
    router.push(`/plans?placeId=${place.id}` as never);
  };

  // Book opens the booking sheet filled in with this page's facts: the same two a card would show.
  const book = () => openBookingSheet({
    from: "place", venue: place.name, placeId: place.id, place, category: place.category, onPlan: planThis,
    reasons: placeReasons(place, hours?.open ? hours.text.replace(/^Open now · until /, "Open till ") : null),
  });

  const menuData = menu.status === "ready" ? menu.data?.menu ?? null : null;
  const summary = menuData && mine.loaded && allergies.length ? allergySummary(menuData.items, allergies) : null;
  const allergyDate = menuData ? agoText(menuData.confirmedByVenueAt ?? menuData.fetchedAt, now, "").trim() : null;
  const friendTakes = friends.data ?? [];

  return (
    <View style={{ flex: 1, backgroundColor: c.bg }} testID="place">
      <ScrollView contentContainerStyle={{ paddingBottom: 24 }}>
        {lowData ? <View style={{ height: insets.top + 56 }} /> : (
          <Illustration kind={art} variant={artVariant(place.id)} label={`Illustration standing in for photos of ${place.name}`} style={{ height: 300 }} />
        )}
        <View style={{ position: "absolute", top: insets.top + 6, left: 16, right: 16, flexDirection: "row", justifyContent: "space-between" }}>
          <IconButton icon="caret-left" variant="glass" label="Back" onPress={() => (router.canGoBack() ? router.back() : router.replace("/explore"))} />
          <View style={{ flexDirection: "row", gap: 8 }}>
            <IconButton icon="share-fat" variant="glass" label="Share" onPress={() => void share()} />
            <IconButton icon="heart" iconWeight={saved ? "fill" : "regular"} variant="glass" selected={saved} label={saved ? `Saved: ${place.name}. Tap to unsave` : `Save ${place.name}`} onPress={toggleSave} />
          </View>
        </View>
        <View style={{ paddingHorizontal: 20, marginTop: 16, gap: 10 }}>
          {offer ? <OfferCard offer={offer} /> : null}
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
            {statusBadge ? <Badge tone={place.status === "opening_soon" ? "new" : "error"}>{statusBadge}</Badge> : null}
            {place.ageLimit && place.ageLimit >= 18 ? <Badge tone="dusk">18+</Badge> : null}
            {!lowData ? <Badge tone="promo">Illustration: photos coming</Badge> : null}
          </View>
          <Text variant="title-1" heading>{place.name}</Text>
          <Text variant="body" color="text-2">{[categoryWord(place.category, place.subcategory), place.address, price].filter(Boolean).join(" · ")}</Text>
          {place.status !== "open" ? null : hours ? (
            <Text variant="label" color={hours.open ? "success" : "text-2"}>{hours.text}</Text>
          ) : (
            <Text variant="caption" color="muted">Opening hours not checked yet</Text>
          )}
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10, alignItems: "center" }}>
            {place.isClaimed ? <CredentialMark pill>Claimed by the venue</CredentialMark> : <Badge tone="promo" icon="storefront">Not claimed</Badge>}
            <Freshness pill stale={fresh.stale}>{fresh.text}</Freshness>
          </View>
          <Text variant="caption" color="muted">{credits.length ? `Sources: ${credits.join("; ")}` : "Source not recorded"}</Text>

          <Ratings ratings={ratings.status === "ready" ? ratings.data : null} state={ratings.status === "error" ? "failed" : ratings.status === "loading" ? "loading" : ratings.data === null ? "missing" : "ready"} signedIn={signedIn} onOpen={() => setTab("reviews")} />

          {summary ? (
            <View style={{ gap: 6 }} testID="allergy-notice">
              <Notice tone={summary.contains + summary.may_contain + summary.unknown > 0 ? "warning" : "success"} icon="warning-circle">{allergyNotice(summary, allergies, allergyDate)}</Notice>
              <Pressable role="button" onPress={() => { setSafeOnly((n) => n + 1); setTab("menu"); }} hitSlop={10} style={{ alignSelf: "flex-start", minHeight: 32, justifyContent: "center" }}>
                <Text variant="label" color="primary">See safe dishes</Text>
              </Pressable>
            </View>
          ) : null}

          {menuData && mine.failed ? (
            <View testID="allergy-load-failed"><Notice tone="warning" icon="warning-circle">We couldn't load your allergies, so this menu isn't checked against them. Tell staff about any allergies when you order.</Notice></View>
          ) : null}

          {friendTakes.length ? (
            <Text variant="caption" color="text-2">{`${friendTakes.slice(0, 2).map((t) => t.author?.firstName ?? "Someone").join(" and ")}${friendTakes.length > 2 ? ` and ${friendTakes.length - 2} more` : ""} (people you follow) ${friendTakes.length === 1 ? "has" : "have"} been here.${friendTakes[0]?.text ? ` "${quote(friendTakes[0].text)}"` : ""}`}</Text>
          ) : null}

          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 4 }} role="group" aria-label="Actions">
            <Button size="sm" variant="secondary" icon="map-pin" onPress={() => void directions()}>Directions</Button>
            <Button size="sm" variant="secondary" icon="heart" iconWeight={saved ? "fill" : "regular"} onPress={toggleSave}>{saved ? "Saved" : "Save"}</Button>
            <Button size="sm" variant="secondary" icon="pencil-simple-line" onPress={() => setNotice("Write a Take after you go: Plansy asks you the morning after a plan. Writing one from here comes soon.")}>Write a Take</Button>
          </View>
          {notice ? <Notice tone="plain" icon="info">{notice}</Notice> : null}
          {saves.error ? <Notice tone="error" icon="warning-circle">{saves.error}</Notice> : null}

          <View style={{ marginTop: 14 }}>
            <SegmentedControl label="Place sections" value={tab} onChange={(v) => setTab(v as Tab)}
              options={[{ value: "overview", label: "Overview" }, { value: "menu", label: "Menu" }, { value: "reviews", label: "Takes" }, { value: "events", label: "Events" }]} />
          </View>
          <View style={{ marginTop: 6 }}>
            {tab === "overview" ? <Overview place={place} width={width - 40} /> : null}
            {tab === "menu" ? <MenuTab key={safeOnly} menu={menu} placeName={place.name} startSafeOnly={safeOnly > 0} mine={mine} /> : null}
            {tab === "reviews" ? <ReviewsTab target={{ placeId: place.id }} ratings={ratings.data ?? null} /> : null}
            {tab === "events" ? <PlaceEvents placeId={place.id} lowData={lowData} onOpen={(e, i) => openItem(router, analytics, e, null, i, "list")} /> : null}
          </View>

          <Pressable role="button" onPress={() => setSheet("report")} hitSlop={10} style={{ marginTop: 24, alignSelf: "center", minHeight: 44, justifyContent: "center" }} testID="report-problem">
            <Text variant="label" color="primary">Report a problem</Text>
          </Pressable>
        </View>
      </ScrollView>
      <View style={{ flexDirection: "row", gap: 10, paddingHorizontal: 20, paddingTop: 12, paddingBottom: insets.bottom + 12, backgroundColor: c.bg, borderTopWidth: 1, borderTopColor: c.line }}>
        {notTrading ? (
          <View style={{ flex: 1 }}><Notice tone="plain" icon="info">{place.status === "closed_permanently" ? "This place has closed for good." : place.status === "opening_soon" ? `Not open yet${place.opensOn ? `: opens ${shortDate(place.opensOn)} (date may change)` : ""}. Save it to hear when it opens.` : "This place is closed for now. Save it to hear when it opens again."}</Notice></View>
        ) : open.length ? (
          <View style={{ flex: 1 }}><Button variant="glow" full icon="pitch" label={open.length === 1 ? `Pitch to ${open[0]!.title ?? "your plan"}` : "Pitch to one of your plans"} onPress={() => setSheet("pitch")} testID="pitch">Pitch</Button></View>
        ) : (
          <View style={{ flex: 1 }}><Button variant="secondary" full icon="users-three" onPress={planThis} testID="plan-this">Plan this</Button></View>
        )}
        {notTrading ? null : (
          <View style={{ flex: 1 }}><Button full icon="check-circle" onPress={book} testID="book">Book</Button></View>
        )}
      </View>
      <BookingSheetHost />
      <PitchSheet open={sheet === "pitch"} onClose={() => setSheet(null)} plans={open} target={{ placeId: place.id }} name={place.name} source={pitchSource} />
      <ReportSheet open={sheet === "report"} onClose={() => setSheet(null)} target={{ kind: "place", id: place.id }} name={place.name} />
    </View>
  );
}

/** Ratings by source, never blended (DESIGN-NOTES "Show the proof"). */
function Ratings({ ratings, state, signedIn, onOpen }: { ratings: PlaceRatings | null; state: "ready" | "loading" | "missing" | "failed"; signedIn: boolean; onOpen: () => void }) {
  const c = useTheme().colors;
  const tiles: Array<{ source: string; value: string | null; sub: string }> = [];
  if (ratings?.friends) tiles.push({ source: "Friends", value: ratingText(ratings.friends.rating), sub: `${ratings.friends.count} friend${ratings.friends.count === 1 ? "" : "s"}` });
  else tiles.push({ source: "Friends", value: null, sub: !signedIn ? "Sign in to see" : ratings ? "None yet" : state === "loading" ? "Loading" : "Not available yet" });
  if (ratings) {
    const t = ratings.tonightly;
    tiles.push({ source: "Plansy", value: t.state === "rated" && t.rating !== null ? ratingText(t.rating) : null, sub: t.state === "rated" ? `${t.count} Takes` : brandWords(t.label) });
  } else tiles.push({ source: "Plansy", value: null, sub: state === "missing" ? "Coming soon" : state === "failed" ? "Couldn't load" : "Loading" });
  const spoken = tiles.map((t) => `${t.source}: ${t.value ? `${t.value} out of 5, ${t.sub}` : t.sub}`).join(". ");
  return (
    <Pressable role="button" aria-label={`Ratings by source. ${spoken}. Open Takes`} onPress={onOpen} style={{ flexDirection: "row", gap: 8, marginTop: 6 }}>
      {tiles.map((t) => (
        <View key={t.source} style={{ flex: 1, padding: 12, borderRadius: 16, backgroundColor: c["surface-2"], gap: 2 }}>
          <Text variant="caption" color="muted">{t.source}</Text>
          <Text variant="title-2" heading>{t.value ? `${t.value} ★` : "—"}</Text>
          <Text variant="caption" color="muted">{t.sub}</Text>
        </View>
      ))}
    </Pressable>
  );
}

function Overview({ place, width }: { place: Place; width: number }) {
  const lines = weekLines(place.hours);
  const how = bookingWords(place.bookingMethod);
  const facts = [
    how,
    place.groupCapacity ? `Groups up to ${place.groupCapacity}` : null,
    place.ageLimit ? `${place.ageLimit}+ only` : null,
    place.opensOn ? `Opens ${shortDate(place.opensOn)} (date may change)` : null,
  ].filter(Boolean) as string[];
  const item = fromContractPlace(place);
  return (
    <View style={{ gap: 14 }} testID="overview-tab">
      {place.description ? <Text variant="body">{brandWords(place.description)}</Text> : null}
      {facts.length ? <View style={{ gap: 4 }}>{facts.map((f) => <Text key={f} variant="body" color="text-2">{`• ${f}`}</Text>)}</View> : null}
      <View style={{ gap: 6 }}>
        <Text variant="label" heading>Opening hours</Text>
        {lines ? lines.map((l) => (
          <View key={l.day} style={{ flexDirection: "row", justifyContent: "space-between" }}>
            <Text variant="body" weight={l.today ? 700 : 400}>{l.day}</Text>
            <Text variant="body" weight={l.today ? 700 : 400} color="text-2">{l.text}</Text>
          </View>
        )) : <Text variant="body" color="text-2">Not checked yet. Call ahead.</Text>}
      </View>
      {place.address ? <Text variant="body" color="text-2">{place.address}</Text> : null}
      <Card flat>
        <AreaMap pins={[{ item, lat: place.location.lat, lng: place.location.lng, label: place.name }]} selected={item.key} onSelect={() => undefined} width={width - 2} height={180} still />
      </Card>
      {place.website || place.instagram ? (
        <Text variant="caption" color="muted">{[place.website ? `Website: ${place.website}` : null, place.instagram ? `Instagram: ${place.instagram}` : null].filter(Boolean).join(" · ")}</Text>
      ) : null}
    </View>
  );
}

function PlaceEvents({ placeId, lowData, onOpen }: { placeId: string; lowData: boolean; onOpen: (e: EventItem, i: number) => void }) {
  const api = useApi();
  const now = useMemo(() => new Date(), []);
  const data = useAsync(`events:${placeId}`, () => api.call("listEvents", { query: { placeId, from: now.toISOString(), to: new Date(now.getTime() + 60 * 86_400_000).toISOString(), limit: 30 } }));
  if (data.status === "error" && !data.data) return <LoadError error={data.error} onRetry={data.reload} />;
  if (!data.data) return <Loading label="Loading events" height={80} />;
  const items = data.data.events.filter((e) => e.status !== "cancelled").map((e) => fromContractEvent(e, now));
  if (!items.length) return <Text variant="body" color="text-2">No events listed here in the next two months.</Text>;
  return <View style={{ gap: 10 }} testID="events-tab">{items.map((e, i) => <ItemRow key={e.key} item={e} lowData={lowData} onPress={() => onOpen(e, i)} />)}</View>;
}
