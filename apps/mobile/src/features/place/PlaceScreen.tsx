/**
 * The place page (screen 16, flow F-3): photo, name, badges, category, area, price, open now;
 * ratings by source and the freshness line; the action row (Book, Pitch to a plan, Save, Write a Take,
 * Directions); tabs Overview, Menu, Reviews, Events; "Report a problem" and "Claim this page" at the bottom.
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
import { bookingWords, brandWords, categoryWord, checked, priceText, ratingText } from "../explore/hub/words";
import { ItemRow } from "../explore/components/ItemCard";
import { allergyNotice, allergySummary } from "./menu";
import { heroPhoto } from "./photo";
import { MenuTab, useMyAllergies } from "./MenuTab";
import { outsideOf, outsideTile, ratingsLinkOf, useTakesTab } from "./ReviewsTab";
import { useTabFade } from "./tabFade";
import { PlaceVibes } from "./Vibes";
import { BookingSheetHost, openBookingSheet } from "../plan/booking";
import { placeReasons } from "../plan/booking/logic";
import { ClaimSheet, directionsUrl, openOut, pitchablePlans, PitchSheet, ReportSheet } from "./sheets";
import { Appear, List, ListRowSkeleton, Photo, PlacePageSkeleton, Pressable, SharedPhoto } from "@/src/ui";

type Place = ResponseOf<"getPlace">["place"];
type Tab = "overview" | "menu" | "reviews" | "events";

/** The photo at the top of the page: four of the biggest steps in the kit's spacing scale. */
const HERO_HEIGHT = space[16] * 4;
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
  useEffect(() => {
    if (placeId) analytics.track("place_viewed", { from });
  }, [analytics, from, placeId]);
  const insets = useSafeAreaInsets();
  const c = useTheme().colors;
  const router = useRouter();
  if (data.status === "error") {
    const status = data.error instanceof ApiCallError ? data.error.status : 0;
    // 404: no such place now. 400: the address is not a place's address at all. Neither mends by trying again.
    const dead = status === 404 ? "This place isn't listed any more. It may have closed or been taken down." : status === 400 ? "We can't find that page." : null;
    return (
      <View style={{ flex: 1, backgroundColor: c.bg, paddingTop: insets.top + space[2], paddingHorizontal: space.gutter, gap: space[4] }}>
        <IconButton icon="caret-left" label="Back" onPress={() => (router.canGoBack() ? router.back() : router.replace("/explore"))} />
        {dead ? (
          <View style={{ gap: space[3] }}>
            <Notice tone="plain" icon="info">{dead}</Notice>
            <Button kind="tinted" icon="magnifying-glass" onPress={() => router.push("/search" as never)}>Search Plansy</Button>
          </View>
        ) : <LoadError error={data.error} onRetry={data.reload} />}
      </View>
    );
  }
  if (!data.data) return <PlaceLoading placeId={placeId} />;
  // Native deep links drop the query (shell/links.ts); on the web a crafted link could carry a fake
  // offer, so the offer card shows only in the app until there is a deal route (B09 request).
  const offer: Offer | null = Platform.OS !== "web" && typeof p.deal === "string" && p.deal
    ? { title: p.deal, ends: p.dealEnds || null, terms: p.dealTerms || null, checked: p.dealChecked || "Not checked yet", stale: p.dealStale === "1", source: p.dealSource || "Source not recorded" }
    : null;
  // Pitch sources the contract knows: right_now, feed, search (a pasted link counts as link_paste).
  const pitchSource = p.feed === "right_now" ? "right_now" : from === "search" ? "search" : from === "link" ? "link_paste" : "feed";
  return <PlaceBody place={data.data.place} initialTab={(["overview", "menu", "reviews", "events"] as const).find((t) => t === p.tab) ?? "overview"} offer={offer} pitchSource={pitchSource} />;
}

/** The place page's shape while it loads: the photo box is there at once, so a card's photo has something to grow into. */
function PlaceLoading({ placeId }: { placeId: string }) {
  const insets = useSafeAreaInsets();
  const c = useTheme().colors;
  const router = useRouter();
  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <SharedPhoto kind="place" id={placeId}>
        <Photo height={HERO_HEIGHT} radius={space[0]} alt="Photo" quiet />
      </SharedPhoto>
      <View style={{ position: "absolute", top: insets.top + space[2], left: space.gutter }}>
        <IconButton icon="caret-left" onPhoto label="Back" onPress={() => (router.canGoBack() ? router.back() : router.replace("/explore"))} />
      </View>
      <PlacePageSkeleton label="Loading the place" photo={0} />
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

function PlaceBody({ place, initialTab, offer, pitchSource }: { place: Place; initialTab: Tab; offer: Offer | null; pitchSource: "right_now" | "feed" | "search" | "link_paste" }) {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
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
  const takes = useTakesTab({ target: { placeId: place.id }, ratings: ratings.data ?? null, where: place.name, on: tab === "reviews" });
  const fade = useTabFade(tab);

  // A place that is not open (closed for now, closed for good, opening soon) never says "Open now".
  const hours = place.status === "open" ? openState(place.hours, now, place.lastVerified) : null;
  const fresh = freshnessLine(place, now);
  const hoursStale = isPlaceStale(place.lastVerified, now);
  const price = priceText(place);
  const target = { placeId: place.id };
  const saved = saves.isSaved(target);
  const statusBadge = place.status === "closed_temporarily" ? "Closed for now" : place.status === "closed_permanently" ? "Closed for good" : place.status === "opening_soon" ? "Opening soon" : null;
  const credits = place.credits.map((x) => brandWords(x.attribution ?? x.source));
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
          <LowDataPhoto lowData={lowData} height={HERO_HEIGHT} radius={space[0]} uri={hero?.uri ?? null} credit={hero?.creditLine ?? null} topScrim={!!hero}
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
          {isMadeUpVenueName(place.name) ? <Tag>{MADE_UP_VENUE}</Tag> : null}
          <Text variant="title-1" heading>{place.name}</Text>
          <Text variant="body" color="text-2">{[categoryWord(place.category, place.subcategory), place.address, price, ageLabel(place.ageLimit)].filter(Boolean).join(" · ")}</Text>
          {place.status !== "open" || offline ? null : hours ? (
            <Text variant="headline" color={hours.open && !hoursStale ? "success" : "text-2"}>{hours.text}</Text>
          ) : (
            <Text variant="footnote" color="text-muted">Opening hours not checked yet</Text>
          )}
          <View style={{ gap: space[1] }}>
            {place.isClaimed ? <Credential>Claimed by the venue</Credential> : <Text variant="footnote" color="text-muted">Not claimed by the venue</Text>}
            <ProofLine text={fresh.text} stale={fresh.stale} />
          </View>
          <Text variant="footnote" color="text-muted">{credits.length ? `Sources: ${credits.join("; ")}` : "Source not recorded"}</Text>

          <Ratings ratings={ratings.status === "ready" ? ratings.data : null} state={ratings.status === "error" ? "failed" : ratings.status === "loading" ? "loading" : ratings.data === null ? "missing" : "ready"} signedIn={signedIn} onOpen={() => setTab("reviews")} />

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

          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space[2], marginTop: space[1] }} role="group" aria-label="Actions">
            <Button size="sm" kind="tinted" icon="map-pin" onPress={() => void directions()}>Directions</Button>
            <Button size="sm" kind="tinted" icon="heart" selected={saved} onPress={toggleSave}>{saved ? "Saved" : "Save"}</Button>
            <Button size="sm" kind="tinted" icon="pencil-simple-line" onPress={() => router.push(nav.write({ kind: "place", id: place.id, name: place.name }) as never)}>Write a Take</Button>
          </View>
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
          <Text variant="headline" color="primary-text">Is this your venue? Claim this page</Text>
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
      <View style={{ flexDirection: "row", gap: space[3], paddingHorizontal: space.gutter, paddingTop: space[3], paddingBottom: insets.bottom + space[3], backgroundColor: c.bg, borderTopWidth: 0.5, borderTopColor: c.hair }}>
        {notTrading ? (
          <View style={{ flex: 1 }}><Notice tone="plain" icon="info">{place.status === "closed_permanently" ? "This place has closed for good." : place.status === "opening_soon" ? place.opensOn ? `Not open yet: opens ${shortDate(place.opensOn)} (date may change). Save it to hear when it opens.` : "Not open yet." : "This place is closed for now."}</Notice></View>
        ) : open.length ? (
          <View style={{ flex: 1 }}><Button kind="tinted" full icon="paper-plane-tilt" label={open.length === 1 ? `Pitch to ${open[0]!.title ?? "your plan"}` : "Pitch to one of your plans"} onPress={() => setSheet("pitch")} testID="pitch">Pitch</Button></View>
        ) : (
          <View style={{ flex: 1 }}><Button kind="tinted" full icon="users-three" onPress={planThis} testID="plan-this">Plan this</Button></View>
        )}
        {notTrading || place.bookingNote ? null : (
          <View style={{ flex: 1 }}><Button full icon="check-circle" onPress={book} testID="book">Book</Button></View>
        )}
      </View>
      <BookingSheetHost />
      <PitchSheet open={sheet === "pitch"} onClose={() => setSheet(null)} plans={open} target={{ placeId: place.id }} name={place.name} source={pitchSource} />
      <ReportSheet open={sheet === "report"} onClose={() => setSheet(null)} target={{ kind: "place", id: place.id }} name={place.name} />
      <ClaimSheet open={sheet === "claim"} onClose={() => setSheet(null)} placeId={place.id} name={place.name} />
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
  // The outside rating has its own tile with its own source; it is never averaged with ours.
  const outside = outsideOf(ratings);
  const o = outside ? outsideTile(outside) : null;
  if (o) tiles.push({ source: o.source, value: o.value, sub: [o.sub, o.detail].filter(Boolean).join(" · ") });
  const link = ratingsLinkOf(ratings);
  const spoken = tiles.map((t) => `${t.source}: ${t.value ? `${t.value} out of 5, ${t.sub}` : t.sub}`).join(". ");
  return (
    <View style={{ gap: space[2], marginTop: space[1] }}>
      <Pressable role="button" feedback="dim" aria-label={`Ratings by source. ${spoken}. Open Takes`} onPress={onOpen} style={{ flexDirection: "row", gap: space[2], minHeight: TAP }}>
        {tiles.map((t) => (
          <View key={t.source} testID={`rating-tile-${t.source}`} style={{ flex: 1, padding: space[3], borderRadius: radius.lg, backgroundColor: c.card, gap: space[1] }}>
            <Text variant="footnote" color="text-muted">{t.source}</Text>
            <Text variant="title-2" heading>{t.value ? `${t.value} ★` : "—"}</Text>
            <Text variant="footnote" color="text-muted">{t.sub}</Text>
          </View>
        ))}
      </Pressable>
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
  const how = closed ? null : bookingWords(place.bookingMethod);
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
