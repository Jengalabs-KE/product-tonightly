/**
 * The place page (screen 16, flow F-3): photo, name, category, area, price, how it books when that is not simply
 * "yes", open now; the ratings people gave, by source; Directions; tabs Overview (with the checked and source line
 * at its end), Menu, Takes (with "Write a Take"), Events; "Report a problem" and "Claim it" at the bottom. The bar has
 * "Plan this" (or "Pitch") as the one filled button, and "Book" beside it only where the place takes bookings.
 */
import type { ResponseOf } from "@tonightly/contracts";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Linking, Platform, Share, View, useWindowDimensions } from "react-native";
import Animated from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { contextFor, TillyHeaderButton } from "@/src/features/ask/anywhere";
import { useOffline } from "@/src/shell/OfflineBanner";
import { useAnalytics, useApi, useSession } from "@/src/shell/Shell";
import { Button, Credential, IconButton, Notice, ProofLine, Segmented, Surface, TAP, Tag, Text, radius, space, useTheme } from "@/src/ui";
import { ApiCallError, ageLabel, isMadeUpVenueName, isPlaceStale, MADE_UP_VENUE, takesPlansyBookings } from "@tonightly/contracts";
import { FreedAlertRow } from "../alerts/FreedAlert";
import { AreaMap } from "../explore/components/AreaMap";
import { LoadError } from "../explore/components/Parts";
import { isMissingRoute } from "../explore/hub/call";
import { fromContractEvent, fromContractPlace, type EventItem } from "../explore/hub/cards";
import { openState, weekLines } from "../explore/hub/hours";
import { useLowData } from "../explore/hub/lowData";
import { LowDataBanner, LowDataPhoto } from "../settings/LowDataParts";
import { openItem, type ViewFrom } from "../explore/hub/nav";
import type { MenuResponse, PlaceRatings, Take } from "../explore/hub/routes";
import { useSaves } from "../explore/hub/saves";
import { notifyAfterSaveScroll } from "../suggest/afterSave";
import { agoText, shortDate } from "../explore/hub/time";
import { nav } from "../me/nav";
import { useAsync, useHubSource, useWho } from "../explore/hub/useHub";
import { brandWords, categoryWord, checked, priceText, ratingText } from "../explore/hub/words";
import { ItemRow } from "../explore/components/ItemCard";
import { allergyNotice, allergySummary } from "./menu";
import { heroPhoto } from "./photo";
import { MenuTab, useMyAllergies } from "./MenuTab";
import { outsideOf, outsideTile, ratingsLinkOf, useTakesTab } from "./ReviewsTab";
import { useTabFade } from "./tabFade";
import { PlaceVibes } from "./Vibes";
import { HALF } from "../plan/ui/Button";
import { BookingSheetHost, bookingWay, offersBook, openBookingSheet, wayLine } from "../plan/booking";
import { Reach } from "../plan/booking/Reach";
import { LoadFailed } from "../plan/ui/LoadFailed";
import { GonePage } from "./GonePage";
import { placeReasons } from "../plan/booking/logic";
import { ClaimSheet, directionsUrl, openOut, pitchablePlans, PitchSheet, ReportSheet } from "./sheets";
import { Appear, List, Settle, ListRowSkeleton, Photo, Pressable, SharedPhoto, Skeleton } from "@/src/ui";

type Place = ResponseOf<"getPlace">["place"];
type Tab = "overview" | "menu" | "reviews" | "events";

/** The photo at the top of the page: four of the biggest steps in the kit's spacing scale. */
const HERO_HEIGHT = space[16] * 4;
/** With no photo, one quiet picture area (F10). Loading starts at it too: most places have none yet. */
const NO_PHOTO_HEIGHT = space[16] * 2 + space[8];
/** The ratings are read beside the place. The page waits this long for them, so they do not push it down (F20). */
const RATINGS_WAIT_MS = 800;
/** The room of the ratings while a page that did not wait for them still reads them (a tile is this high). */
const RATINGS_ROOM = 112;
/** The still map under Overview. */
const MAP_HEIGHT = space[16] * 3;

const takeKey = (t: Take) => t.id;

const FROM: readonly ViewFrom[] = ["feed", "search", "map", "ask", "plan", "link", "profile", "list", "notification", "whatsapp"];

/** "5 Dec 2026": the calendar date of an instant in the city's time zone (Nairobi: UTC+3, no DST). */
function dateIn(at: string, timeZone: string): string {
  try {
    return new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone }).format(new Date(at));
  } catch {
    // An engine without time-zone data: Nairobi's fixed offset.
    const d = new Date(Date.parse(at) + 3 * 3_600_000);
    return `${d.getUTCDate()} ${["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][d.getUTCMonth()]} ${d.getUTCFullYear()}`;
  }
}

/**
 * The check line (ps25, docs/product/23): "Checked <date>" for the venue's or our team's last check.
 * A date a source last listed the place is not a check by a person, and says so.
 */
export function freshnessLine(p: Pick<Place, "lastVerified" | "lastSeen">, now: Date, timeZone = "Africa/Nairobi"): { text: string; stale: boolean } {
  if (p.lastVerified) return { ...checked(p.lastVerified, "place", now), text: `Checked ${dateIn(p.lastVerified, timeZone)}` };
  if (p.lastSeen) return { text: `Not checked yet · seen in a source ${dateIn(p.lastSeen, timeZone)}`, stale: true };
  return { text: "Not checked yet", stale: true };
}

export function PlaceScreen() {
  const p = useLocalSearchParams<{ placeId: string; from?: string; tab?: string; feed?: string; deal?: string; dealEnds?: string; dealTerms?: string; dealChecked?: string; dealStale?: string; dealSource?: string }>();
  const placeId = typeof p.placeId === "string" ? p.placeId : "";
  const api = useApi();
  const analytics = useAnalytics();
  const from = (FROM as readonly string[]).includes(p.from ?? "") ? (p.from as ViewFrom) : "link";
  const data = useAsync(`place:${placeId}`, () => api.call("getPlace", { params: { placeId } }));
  const src = useHubSource();
  const ratings = useAsync(`ratings:${placeId}`, async (): Promise<PlaceRatings | null> => {
    try {
      return await src.hub("getPlaceRatings", { params: { placeId } });
    } catch (e) {
      if (isMissingRoute(e)) return null;
      throw e;
    }
  });
  const [waited, setWaited] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setWaited(true), RATINGS_WAIT_MS);
    return () => clearTimeout(t);
  }, []);
  useEffect(() => {
    if (placeId) analytics.track("place_viewed", { from });
  }, [analytics, from, placeId]);
  // The page was drawn before the ratings had answered: their room is held from then on, whatever the answer is.
  const pending = ratings.status === "loading";
  const [late, setLate] = useState(false);
  if (data.data && waited && pending && !late) setLate(true);
  const insets = useSafeAreaInsets();
  const c = useTheme().colors;
  const router = useRouter();
  if (data.status === "error") {
    const status = data.error instanceof ApiCallError ? data.error.status : 0;
    // 404: no such place now. 400: the address is not a place's address at all. Neither mends by trying again.
    const dead = status === 404 ? "gone" : status === 400 ? "We can't find that page." : null;
    return (
      <View style={{ flex: 1, backgroundColor: c.bg, paddingTop: insets.top + space[2], paddingHorizontal: space.gutter, gap: space[4] }}>
        <IconButton icon="caret-left" label="Back" onPress={() => (router.canGoBack() ? router.back() : router.replace("/explore"))} />
        {dead ? (
          <GonePage title={status === 404 ? "This place isn't listed any more." : dead} body={status === 404 ? "It may have closed or been taken down." : undefined} onSearch={() => router.push("/search" as never)} />
        ) : <LoadFailed title="We couldn't load this place" error={data.error} onRetry={data.reload} />}
      </View>
    );
  }
  if (!data.data || (ratings.status === "loading" && !waited)) return <PlaceLoading placeId={placeId} />;
  // Native deep links drop the query (shell/links.ts); on the web a crafted link could carry a fake
  // offer, so the offer card shows only in the app until there is a deal route (B09 request).
  const offer: Offer | null = Platform.OS !== "web" && typeof p.deal === "string" && p.deal
    ? { title: p.deal, ends: p.dealEnds || null, terms: p.dealTerms || null, checked: p.dealChecked || "Not checked yet", stale: p.dealStale === "1", source: p.dealSource || "Source not recorded" }
    : null;
  // Pitch sources the contract knows: right_now, feed, search (a pasted link counts as link_paste).
  const pitchSource = p.feed === "right_now" ? "right_now" : from === "search" ? "search" : from === "link" ? "link_paste" : "feed";
  return <PlaceBody place={data.data.place} ratings={ratings.data ?? null} asked={{ state: pending ? "reading" : ratings.status === "error" ? "failed" : "known", late, again: () => { setWaited(true); ratings.reload(); } }} initialTab={(["overview", "menu", "reviews", "events"] as const).find((t) => t === p.tab) ?? "overview"} offer={offer} pitchSource={pitchSource} />;
}

/** The place page's shape while it loads: the photo box is there at once, so a card's photo has something to grow into. */
function PlaceLoading({ placeId }: { placeId: string }) {
  const insets = useSafeAreaInsets();
  const c = useTheme().colors;
  const router = useRouter();
  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <SharedPhoto kind="place" id={placeId}>
        <Photo height={NO_PHOTO_HEIGHT} radius={space[0]} alt="Photo" quiet />
      </SharedPhoto>
      <View style={{ position: "absolute", top: insets.top + space[2], left: space.gutter }}>
        <IconButton icon="caret-left" onPhoto label="Back" onPress={() => (router.canGoBack() ? router.back() : router.replace("/explore"))} />
      </View>
      <PlaceSkeleton />
    </View>
  );
}

/** The page's own lines (F20): the name, the address, the hours, Directions, the tabs and the hours table; then the bar. */
function PlaceSkeleton() {
  const insets = useSafeAreaInsets();
  const c = useTheme().colors;
  return (
    <View role="progressbar" aria-label="Loading the place" aria-busy style={{ flex: 1 }} testID="place-skeleton">
      <View style={{ flex: 1, overflow: "hidden", paddingHorizontal: space.gutter, marginTop: space[4], gap: space[3] }}>
        <Skeleton width="65%" height={32} radius={8} />
        <Skeleton width="85%" height={18} radius={4} />
        <Skeleton width="45%" height={18} radius={4} />
        <Skeleton width={136} height={TAP} radius={TAP / 2} />
        <View style={{ marginTop: space[3] }}><Skeleton height={TAP} radius={TAP / 2} /></View>
        <Skeleton width="40%" height={18} radius={4} />
        {[0, 1, 2, 3, 4].map((i) => <Skeleton key={i} height={16} radius={4} />)}
      </View>
      <View style={{ paddingHorizontal: space.gutter, paddingTop: space[3], paddingBottom: insets.bottom + space[3], borderTopWidth: 0.5, borderTopColor: c.hair }}>
        <Skeleton height={50} radius={25} />
      </View>
    </View>
  );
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
    <Surface flat style={{ padding: space[4], gap: space[2] }}>
      {/* One tag per card (kit rule): the offer tag, with the end date as a plain line. */}
      <Tag kind="new" icon="sparkle">Offer</Tag>
      <Text variant="title-3" heading>{offer.title}</Text>
      {offer.ends ? <Text variant="footnote" color="text-2">{`Ends ${shortDate(offer.ends)}`}</Text> : null}
      {offer.stale ? <Text variant="footnote" color="warning" weight={600}>Offer may have ended</Text> : null}
      {offer.terms && offer.terms !== offer.title ? <Text variant="body" color="text-2">{offer.terms}</Text> : null}
      <Text variant="footnote" color="text-muted">{`${offer.checked} · ${offer.source}. The venue sets the terms: check with them before you go.`}</Text>
    </Surface>
  );
}

/** How the read of the ratings went. `late`: the page was drawn without them, so their room is held. */
type Asked = { state: "reading" | "failed" | "known"; late: boolean; again: () => void };

function PlaceBody({ place, ratings, asked, initialTab, offer, pitchSource }: { place: Place; ratings: PlaceRatings | null; asked: Asked; initialTab: Tab; offer: Offer | null; pitchSource: "right_now" | "feed" | "search" | "link_paste" }) {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  // On a narrow phone the two buttons keep their words on one line, without the pictures.
  const narrow = width < 360;
  const c = useTheme().colors;
  const router = useRouter();
  const api = useApi();
  const src = useHubSource();
  const analytics = useAnalytics();
  const session = useSession();
  const saves = useSaves();
  const lowData = useLowData();
  const offline = useOffline();
  const mine = useMyAllergies();
  const { allergies } = mine;
  const [tab, setTab] = useState<Tab>(initialTab);
  // Each "See safe dishes" tap opens the menu filtered, even when the Menu tab is already open.
  const [safeOnly, setSafeOnly] = useState(0);
  const notTrading = place.status === "closed_temporarily" || place.status === "closed_permanently" || place.status === "opening_soon";
  const [sheet, setSheet] = useState<"pitch" | "report" | "claim" | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const now = new Date();
  const signedIn = session.status === "signedIn";
  const who = useWho();

  const menu = useAsync(`menu:${place.id}`, async (): Promise<MenuResponse | null> => {
    try {
      return await src.hub("getPlaceMenu", { params: { placeId: place.id } });
    } catch (e) {
      if (isMissingRoute(e)) return null;
      throw e;
    }
  });
  const friends = useAsync(`friends:${place.id}:${who}`, async () => {
    if (!signedIn) return [];
    try {
      return (await src.hub("listPlaceTakes", { params: { placeId: place.id }, query: { view: "network", limit: 5 } })).takes;
    } catch {
      return [];
    }
  });
  const plans = useAsync(`plans:${who}`, () => (signedIn ? api.call("listPlans") : Promise.resolve({ plans: [] })));
  const open = pitchablePlans(plans.data?.plans ?? []);
  const takes = useTakesTab({ target: { placeId: place.id }, ratings, where: place.name, on: tab === "reviews", onWrite: () => router.push(nav.write({ kind: "place", id: place.id, name: place.name }) as never) });
  const fade = useTabFade(tab);

  // A place that is not open (closed for now, closed for good, opening soon) never says "Open now".
  const hours = place.status === "open" ? openState(place.hours, now, place.lastVerified) : null;
  const hoursStale = isPlaceStale(place.lastVerified, now);
  const price = priceText(place);
  const target = { placeId: place.id };
  const saved = saves.isSaved(target);
  const statusBadge = place.status === "closed_temporarily" ? "Closed for now" : place.status === "closed_permanently" ? "Closed for good" : place.status === "opening_soon" ? "Opening soon" : null;
  // Said under the address when it is not simply "they take bookings" (F4); that is a line in the Overview.
  const way = ["direct", "own_site"].includes(bookingWay(place.bookingMethod)) ? null : wayLine(place.bookingMethod);
  const hero = heroPhoto(place);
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
  const toggleSave = () => (saves.canSave ? void saves.toggle(target, place.name) : router.push("/welcome"));
  const planThis = () => {
    setSheet(null);
    router.push(`/crew/pick/new-plan?placeId=${place.id}` as never);
  };

  // Book opens the booking sheet filled in with this page's facts: the same two a card would show.
  const book = () => openBookingSheet({
    from: "place", venue: place.name, placeId: place.id, place, category: place.category, onPlan: planThis,
    reasons: placeReasons(place, hours?.open && !offline ? hours.text.replace(/^Open now · until /, "Open till ") : null),
  });

  const menuData = menu.status === "ready" ? menu.data?.menu ?? null : null;
  const summary = menuData && mine.loaded && allergies.length ? allergySummary(menuData.items, allergies) : null;
  const allergyDate = menuData ? agoText(menuData.confirmedByVenueAt ?? menuData.fetchedAt, now, "").trim() : null;
  const friendTakes = friends.data ?? [];
  const renderRow = takes.renderRow;
  const row = useCallback((t: Take) => <Animated.View style={[{ paddingHorizontal: space.gutter, paddingTop: space[3] }, fade]}>{renderRow(t)}</Animated.View>, [renderRow, fade]);

  const header = (
      <View>
        {/* ps204: the first free photo (venue, venue website, Take), credited. None: the kit's
            "No photo yet" fallback stands in, never a stock picture. */}
        {/* pu1b: with low data on, the photo waits for a tap; the drawn fallback (small) shows meanwhile. */}
        <SharedPhoto kind="place" id={place.id}>
          <LowDataPhoto lowData={lowData} height={hero ? HERO_HEIGHT : NO_PHOTO_HEIGHT} radius={space[0]} uri={hero?.uri ?? null} credit={hero?.creditLine ?? null} topScrim={!!hero}
            alt={hero ? `Photo of ${place.name}. ${hero.creditLine}` : `Photo of ${place.name}`} />
        </SharedPhoto>
        <View style={{ position: "absolute", top: insets.top + space[2], left: space.gutter, right: space.gutter, flexDirection: "row", justifyContent: "space-between" }}>
          <IconButton icon="caret-left" onPhoto label="Back" onPress={() => (router.canGoBack() ? router.back() : router.replace("/explore"))} />
          <View style={{ flexDirection: "row", gap: space[2] }}>
            <TillyHeaderButton context={contextFor("place", { name: place.name, id: place.id })} />
            <IconButton icon="share-fat" onPhoto label="Share" onPress={() => void share()} />
            <IconButton icon="heart" onPhoto selected={saved} label={saved ? `Saved: ${place.name}. Tap to unsave` : `Save ${place.name}`} onPress={toggleSave} />
          </View>
        </View>
        <Appear rise={0} style={{ paddingHorizontal: space.gutter, marginTop: space[4], gap: space[3] }}>
          {lowData ? <LowDataBanner onChange={() => router.push("/me")} /> : null}
          {offer ? <OfferCard offer={offer} /> : null}
          {statusBadge ? <Tag kind={place.status === "opening_soon" ? "new" : "neutral"}>{statusBadge}</Tag> : null}
          <Text variant="title-1" heading>{place.name}</Text>
          {isMadeUpVenueName(place.name) ? <Text variant="footnote" color="text-2">{MADE_UP_VENUE}</Text> : null}
          <Text variant="body" color="text-2">{[categoryWord(place.category, place.subcategory), place.address, price, ageLabel(place.ageLimit)].filter(Boolean).join(" · ")}</Text>
          {way && !notTrading && !place.bookingNote ? <View testID="booking-way"><Text variant="body" color="text-2">{way}</Text></View> : null}
          {/* No "Book" here, so the ways to ask them stand beside the sentence. */}
          {way ? <Reach place={place} /> : null}
          {place.status === "open" && !offline && hours ? <Text variant="headline" color={hours.open && !hoursStale ? "success" : "text-2"}>{hours.text}</Text> : null}

          <Ratings ratings={ratings} asked={asked} onOpen={() => setTab("reviews")} />

          <Settle first={false} what={asked.state} style={{ gap: space[3] }}>
          <PlaceVibes vibes={place.vibes} />

          {/* pt4: a real place in the friends' test. The server has already taken its number and links out. */}
          {place.bookingNote ? <Notice tone="plain" icon="info">{place.bookingNote}</Notice> : null}

          {/* pt28: only on places that take Plansy bookings (DECISIONS #50). */}
          {takesPlansyBookings(place) ? <FreedAlertRow target={{ kind: "table", placeId: place.id }} name={place.name} /> : null}

          {summary ? (
            <View style={{ gap: space[2] }} testID="allergy-notice">
              <Notice tone={summary.contains + summary.may_contain + summary.unknown > 0 ? "warning" : "success"} icon="warning-circle">{allergyNotice(summary, allergies, allergyDate)}</Notice>
              <Pressable role="button" feedback="dim" onPress={() => { setSafeOnly((n) => n + 1); setTab("menu"); }} hitSlop={space[2]} style={{ alignSelf: "flex-start", minHeight: TAP, justifyContent: "center" }}>
                <Text variant="headline" color="primary-text">See safe dishes</Text>
              </Pressable>
            </View>
          ) : null}

          {menuData && mine.failed ? (
            <View testID="allergy-load-failed"><Notice tone="warning" icon="warning-circle">We couldn't load your allergies, so this menu isn't checked against them. Tell staff about any allergies when you order.</Notice></View>
          ) : null}

          {friendTakes.length ? (
            <Text variant="footnote" color="text-2">{`${friendTakes.slice(0, 2).map((t) => t.author?.firstName ?? "Someone").join(" and ")}${friendTakes.length > 2 ? ` and ${friendTakes.length - 2} more` : ""} (people you follow) ${friendTakes.length === 1 ? "has" : "have"} been here.${friendTakes[0]?.text ? ` "${quote(friendTakes[0].text)}"` : ""}`}</Text>
          ) : null}

          {/* Save is the heart at the top; "Write a Take" is in the Takes tab (F10): no action twice. */}
          <Button size="sm" kind="tinted" icon="map-pin" onPress={() => void directions()}>Directions</Button>
          {notice ? <Notice tone="plain" icon="info">{notice}</Notice> : null}
          {saves.error ? <Notice tone="error" icon="warning-circle">{saves.error}</Notice> : null}

          <View style={{ marginTop: space[3] }}>
            <Segmented label="Place sections" value={tab} onChange={setTab}
              options={[{ value: "overview", label: "Overview" }, { value: "menu", label: "Menu" }, { value: "reviews", label: "Takes" }, { value: "events", label: "Events" }]} />
          </View>
          <Animated.View style={[{ marginTop: space[1] }, fade]}>
            {tab === "overview" ? <Overview place={place} width={width - space.gutter * 2} /> : null}
            {tab === "menu" ? <MenuTab key={safeOnly} menu={menu} placeName={place.name} startSafeOnly={safeOnly > 0} mine={mine} /> : null}
            {tab === "reviews" ? takes.head : null}
            {tab === "events" ? <PlaceEvents placeId={place.id} placeName={place.name} lowData={lowData} onOpen={(e, i) => openItem(router, analytics, e, null, i, "list")} /> : null}
          </Animated.View>
          </Settle>
        </Appear>
      </View>
  );
  const footer = (
    <View style={{ paddingHorizontal: space.gutter, marginTop: space[3], gap: space[3] }}>
      {tab === "reviews" ? <Animated.View style={fade}>{takes.foot}</Animated.View> : null}
      <Pressable role="button" feedback="dim" onPress={() => setSheet("report")} hitSlop={space[2]} style={{ marginTop: space[6], alignSelf: "center", minHeight: TAP, justifyContent: "center" }} testID="report-problem">
        <Text variant="headline" color="primary-text">Report a problem</Text>
      </Pressable>
      {place.isClaimed ? null : (
        <Pressable role="button" feedback="dim" onPress={() => setSheet("claim")} hitSlop={space[2]} style={{ alignSelf: "center", minHeight: TAP, justifyContent: "center" }} testID="claim-page">
          <Text variant="headline" color="primary-text">Run this place? Claim it</Text>
        </Pressable>
      )}
    </View>
  );

  return (
    <View style={{ flex: 1, backgroundColor: c.bg }} testID="place">
      {/* The page is one recycling list, so a long run of Takes stays quick: the page above, one row per Take, the rest below. */}
      <View style={{ flex: 1 }}>
        <List
          testID="place-scroll"
          data={tab === "reviews" ? takes.rows : []}
          keyOf={takeKey}
          extraData={takes.rowState}
          renderItem={row}
          ListHeaderComponent={header}
          ListFooterComponent={footer}
          contentContainerStyle={{ paddingBottom: space[6] }}
          onScroll={(e) => notifyAfterSaveScroll(e.nativeEvent.contentOffset.y)}
          scrollEventThrottle={16}
          keyboardShouldPersistTaps="handled"
          maintainVisibleContentPosition={{ disabled: true }}
        />
      </View>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space[3], paddingHorizontal: space.gutter, paddingTop: space[3], paddingBottom: insets.bottom + space[3], backgroundColor: c.bg, borderTopWidth: 0.5, borderTopColor: c.hair }}>
        {notTrading ? (
          <View style={{ flex: 1 }}><Notice tone="plain" icon="info">{place.status === "closed_permanently" ? "This place has closed for good." : place.status === "opening_soon" ? place.opensOn ? `Not open yet: opens ${shortDate(place.opensOn)} (date may change). Save it to hear when it opens.` : "Not open yet." : "This place is closed for now."}</Notice></View>
        ) : open.length ? (
          <View style={HALF}><Button full icon={narrow ? undefined : "paper-plane-tilt"} label={open.length === 1 ? `Pitch to ${open[0]!.title ?? "your plan"}` : "Pitch to one of your plans"} onPress={() => setSheet("pitch")} testID="pitch">Pitch</Button></View>
        ) : (
          <View style={HALF}><Button full icon={narrow ? undefined : "users-three"} onPress={planThis} testID="plan-this">Plan this</Button></View>
        )}
        {/* Only a place that takes bookings has "Book" (F4: plan/booking/takes.ts), and planning stays the main thing. */}
        {!offersBook(place) ? null : (
          <View style={HALF}><Button kind="tinted" full icon={narrow ? undefined : "check-circle"} onPress={book} testID="book">Book</Button></View>
        )}
      </View>
      <BookingSheetHost />
      <PitchSheet open={sheet === "pitch"} onClose={() => setSheet(null)} plans={open} target={{ placeId: place.id }} name={place.name} source={pitchSource} />
      <ReportSheet open={sheet === "report"} onClose={() => setSheet(null)} target={{ kind: "place", id: place.id }} name={place.name} />
      <ClaimSheet open={sheet === "claim"} onClose={() => setSheet(null)} placeId={place.id} name={place.name} />
    </View>
  );
}

/** Ratings by source, never blended (DESIGN-NOTES "Show the proof"). A rating nobody gave is not drawn (F8). */
function Ratings({ ratings, asked, onOpen }: { ratings: PlaceRatings | null; asked: Asked; onOpen: () => void }) {
  const c = useTheme().colors;
  const { fontScale } = useWindowDimensions();
  const room = asked.late ? { minHeight: RATINGS_ROOM * Math.max(1, fontScale), marginTop: space[1] } : null;
  if (asked.state === "reading") return <View style={room} testID="ratings-reading"><Skeleton height={RATINGS_ROOM} radius={radius.lg} /></View>;
  if (asked.state === "failed") {
    return (
      <View style={[{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", columnGap: space[3] }, room]} testID="ratings-failed">
        <Text variant="body" color="text-2">We couldn't load the ratings.</Text>
        <Button kind="plain" size="sm" onPress={asked.again} testID="ratings-again">Try again</Button>
      </View>
    );
  }
  const tiles: Array<{ source: string; value: string | null; sub: string }> = [];
  if (ratings?.friends) tiles.push({ source: "Friends", value: ratingText(ratings.friends.rating), sub: `${ratings.friends.count} friend${ratings.friends.count === 1 ? "" : "s"}` });
  const t = ratings?.tonightly;
  if (t?.state === "rated" && t.rating !== null) tiles.push({ source: "Plansy", value: ratingText(t.rating), sub: `${t.count} Takes` });
  // The outside rating has its own tile with its own source; it is never averaged with ours.
  const outside = outsideOf(ratings);
  const o = outside ? outsideTile(outside) : null;
  if (o) tiles.push({ source: o.source, value: o.value, sub: [o.sub, o.detail].filter(Boolean).join(" · ") });
  const link = ratingsLinkOf(ratings);
  const spoken = tiles.map((t) => `${t.source}: ${t.value ? `${t.value} out of 5, ${t.sub}` : t.sub}`).join(". ");
  // Said only where the room was held: closing it now would pull the page up under a finger.
  if (!tiles.length && !link) return room ? <View style={room} testID="ratings-none"><Text variant="body" color="text-muted">No ratings yet.</Text></View> : null;
  return (
    <View style={[{ gap: space[2], marginTop: space[1] }, room]}>
      {tiles.length ? <Pressable role="button" feedback="dim" aria-label={`Ratings by source. ${spoken}. Open Takes`} onPress={onOpen} style={{ flexDirection: "row", gap: space[2], minHeight: TAP }}>
        {tiles.map((t) => (
          <View key={t.source} testID={`rating-tile-${t.source}`} style={{ flex: 1, padding: space[3], borderRadius: radius.lg, backgroundColor: c.card, gap: space[1] }}>
            <Text variant="footnote" color="text-muted">{t.source}</Text>
            <Text variant="title-2" heading>{`${t.value} ★`}</Text>
            <Text variant="footnote" color="text-muted">{t.sub}</Text>
          </View>
        ))}
      </Pressable> : null}
      {link ? (
        <Button kind="plain" size="sm" icon="link" testID="ratings-link" onPress={() => void Linking.openURL(link.url)}>{link.text}</Button>
      ) : null}
    </View>
  );
}

function Overview({ place, width }: { place: Place; width: number }) {
  const now = new Date();
  const lines = weekLines(place.hours, now);
  const stale = isPlaceStale(place.lastVerified, now);
  // A closed place shows no hours and no way to book it: each would read as if you could still go.
  const closed = place.status === "closed_temporarily" || place.status === "closed_permanently";
  // Walk-ins, tickets and "not known" stand under the address.
  const how = closed || place.bookingNote || !["direct", "own_site"].includes(bookingWay(place.bookingMethod)) ? null : wayLine(place.bookingMethod);
  // What stood at the top of the page is one grey line here, and what is not known is left out (F8).
  const fresh = place.lastVerified || place.lastSeen ? freshnessLine(place, now) : null;
  const credits = place.credits.map((x) => brandWords(x.attribution ?? x.source));
  const sources = credits.length ? `${credits.length > 1 ? "Sources" : "Source"}: ${credits.join("; ")}` : null;
  const facts = [
    how,
    !closed && place.groupCapacity ? `Groups up to ${place.groupCapacity}` : null,
    ageLabel(place.ageLimit),
    place.opensOn ? `Opens ${shortDate(place.opensOn)} (date may change)` : null,
  ].filter(Boolean) as string[];
  const item = fromContractPlace(place);
  return (
    <View style={{ gap: space[4] }} testID="overview-tab">
      {place.description ? <Text variant="body">{brandWords(place.description)}</Text> : null}
      {facts.length ? <View style={{ gap: space[1] }}>{facts.map((f) => <Text key={f} variant="body" color="text-2">{`• ${f}`}</Text>)}</View> : null}
      {closed ? null : <View style={{ gap: space[2] }}>
        <Text variant="headline" heading>{lines && stale ? "Usual hours" : "Opening hours"}</Text>
        {lines ? lines.map((l) => (
          <View key={l.day} style={{ flexDirection: "row", justifyContent: "space-between" }}>
            <Text variant="body" weight={l.today ? 700 : 400}>{l.day}</Text>
            <Text variant="body" weight={l.today ? 700 : 400} color="text-2">{l.text}</Text>
          </View>
        )) : <Text variant="body" color="text-2">{place.bookingNote ? "Not checked yet." : "Not checked yet. Call ahead."}</Text>}
        {lines && stale ? (
          <Text variant="footnote" color="text-muted">{place.lastVerified ? `Last ${freshnessLine(place, now).text.replace("Checked", "checked")}. They may have changed${place.bookingNote ? "." : ": call ahead."}` : `We haven't checked these hours.${place.bookingNote ? "" : " Call ahead."}`}</Text>
        ) : null}
      </View>}
      {place.address ? <Text variant="body" color="text-2">{place.address}</Text> : null}
      <Surface flat>
        <AreaMap pins={[{ item, lat: place.location.lat, lng: place.location.lng, label: place.name }]} selected={item.key} onSelect={() => undefined} width={width} height={MAP_HEIGHT} still />
      </Surface>
      {place.website || place.instagram ? (
        <Text variant="footnote" color="text-muted">{[place.website ? `Website: ${place.website}` : null, place.instagram ? `Instagram: ${place.instagram}` : null].filter(Boolean).join(" · ")}</Text>
      ) : null}
      {place.isClaimed ? <Credential>Claimed by the venue</Credential> : null}
      <View testID="place-proof">
        {fresh ? <ProofLine text={fresh.text} stale={fresh.stale} source={sources ?? undefined} /> : sources ? <Text variant="caption" color="text-muted">{sources}</Text> : null}
      </View>
    </View>
  );
}

function PlaceEvents({ placeId, placeName, lowData, onOpen }: { placeId: string; placeName: string; lowData: boolean; onOpen: (e: EventItem, i: number) => void }) {
  const api = useApi();
  const now = useMemo(() => new Date(), []);
  const data = useAsync(`events:${placeId}`, () => api.call("listEvents", { query: { placeId, from: now.toISOString(), to: new Date(now.getTime() + 60 * 86_400_000).toISOString(), limit: 30 } }));
  if (data.status === "error" && !data.data) return <LoadError error={data.error} onRetry={data.reload} />;
  if (!data.data) return <ListRowSkeleton label="Loading events" rows={3} lead={76} />;
  const items = data.data.events.filter((e) => e.status !== "cancelled").map((e) => fromContractEvent(e, now, placeName));
  if (!items.length) return <Text variant="body" color="text-2">No events listed here in the next two months.</Text>;
  return <View style={{ gap: space[3] }} testID="events-tab">{items.map((e, i) => <ItemRow key={e.key} item={e} lowData={lowData} onPress={() => onOpen(e, i)} />)}</View>;
}
