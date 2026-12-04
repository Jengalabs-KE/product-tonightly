/**
 * The thing-to-do page (E19, UI plan row pui34): photo, title, the meta line, the reasons, then grouped rows (when it
 * is good, how long, price, good with kids, the place it belongs to, how to book) and "Where this came from" with each
 * source, its link and check time. Directions, Plan this and Save sit in the bottom bar. States: loading, not found,
 * offline (with the last copy we have, if any), and a plain error.
 *
 * Every fact row names its source (docs/product/20: every field keeps its own source). A fact we do not have is said
 * plainly ("Price not stated", "Not known") and never guessed: not stated is never free.
 *
 * `ThingPage` draws a loaded thing and takes only plain props, so every state can be drawn from a fixture. `ThingScreen`
 * loads, saves and navigates.
 */
import { ApiCallError } from "@tonightly/contracts";
import {
  Button, EmptyState, ErrorState, GlassButton, GroupedList, Icon, Notice, OfflineBar, Photo, SectionHeader, Skeleton, Tag, Text, shownReasons, tokens, useTheme,
  type IconName,
} from "@tonightly/ui-native/v2";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { Platform, Pressable, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { isNetworkError, messageFor } from "@/src/shell/api";
import { Screen } from "@/src/shell/Screen";
import { useAnalytics, useSession } from "@/src/shell/Shell";
import { useAsync } from "../explore/hub/useHub";
import { brandWords } from "../explore/hub/words";
import { directionsUrl, openOut } from "../place/sheets";
import { useThingSource } from "./data";
import type { Thing, ThingSource } from "./types";
import {
  ageWords, bestAtWords, bookingLook, checkedWords, dayPartWords, durationWords, factSourceLine, groupWords, isStale, kidsWords, metaLine, priceWords, safeHref,
  settingWords, sourceRows,
} from "./words";

const space = tokens.space;
const GUTTER = space.gutter;

/** The words of the page's states. A test holds them still. */
export const THING_WORDS = {
  loading: "Loading this thing to do",
  notFound: { title: "This one isn't listed any more", body: "It may have closed or been taken down. See what else is on in Nairobi.", action: "See Explore" },
  offline: { title: "You're offline", body: "We can't reach the internet, so we can't load this one yet. Try again when you're back online.", action: "Try again" },
  failed: { title: "Couldn't load this", action: "Try again" },
  saveNotYet: "Saving things to do isn't switched on yet. Plan this still works.",
  mapFailed: "Your phone couldn't open a map app.",
  linkFailed: "Your phone couldn't open that page.",
  reasonsFooter: "Venues can't pay to appear here or change these reasons.",
} as const;

/** The last good copy of each thing, so a visit while offline still shows what we had. In memory only: it goes with the app. */
const lastGood = new Map<string, { thing: Thing; at: string }>();
export function forgetThings(): void {
  lastGood.clear();
}

/* ---------------- rows ---------------- */

function Row({ icon, label, value, extra, source, onPress, action, onAction, testID }: {
  icon: IconName;
  label: string;
  value: string;
  extra?: string | null;
  /** The line naming where the fact came from. Left out when there is no fact to cite. */
  source?: string | null;
  onPress?: () => void;
  action?: string | null;
  onAction?: () => void;
  testID?: string;
}) {
  const c = useTheme().colors;
  const body = (
    <View style={{ flexDirection: "row", alignItems: "flex-start", gap: space[3], paddingVertical: space[3], paddingHorizontal: space[4], minHeight: space["cell-min"] }}>
      <View style={{ paddingTop: space[1] }}><Icon name={icon} size={22} color={c["text-2"]} /></View>
      <View style={{ flex: 1, gap: space[1] }}>
        <Text variant="footnote" color="text-muted">{label}</Text>
        <Text variant="body-lg">{value}</Text>
        {extra ? <Text variant="footnote" color="text-2">{extra}</Text> : null}
        {source ? <Text variant="caption" color="text-muted" style={{ marginTop: space[1] }}>{source}</Text> : null}
      </View>
      {action && onAction ? <Button kind="tinted" size="sm" onPress={onAction}>{action}</Button> : null}
      {onPress ? <View style={{ paddingTop: space[1] }}><Icon name="caret-right" size={18} color={c["text-muted"]} /></View> : null}
    </View>
  );
  if (!onPress) return <View testID={testID}>{body}</View>;
  return (
    <Pressable role="link" aria-label={`${label}: ${value}`} onPress={onPress} testID={testID} style={({ pressed }) => (pressed ? { opacity: 0.7 } : null)}>
      {body}
    </Pressable>
  );
}

/* ---------------- the page ---------------- */

export interface ThingPageProps {
  thing: Thing;
  now: Date;
  saved: boolean;
  /** A line under the title: a failed save, a map that would not open. */
  notice?: string | null;
  /** Set when this is a copy kept from earlier because the phone is offline: the clock time it was saved. */
  offlineSince?: string | null;
  /** Personal reasons show only to you, with personalisation on, and never on a shared screen. Default: not shown. */
  personalised?: boolean;
  onBack: () => void;
  onDirections: () => void;
  onPlan: () => void;
  onSave: () => void;
  onOpenPlace: (placeId: string) => void;
  onOpenLink: (href: string) => void | Promise<void>;
  onRetry?: () => void;
}

export function ThingPage(p: ThingPageProps) {
  const { thing, now } = p;
  const insets = useSafeAreaInsets();
  const reasons = shownReasons(thing.reasons, { shared: false, personalised: !!p.personalised });
  const when = dayPartWords(thing.dayParts);
  const best = bestAtWords(thing.bestAt);
  const how = durationWords(thing.durationMinutes);
  const booking = bookingLook(thing.booking, !!thing.place);
  const setting = settingWords(thing.setting, thing.weatherMatters);
  const group = groupWords(thing.group);
  const age = ageWords(thing.ageLimit);
  const warning = thing.flags[0] ?? (isStale(thing.lastChecked, now) ? "Not re-checked yet" : null);
  const sources = sourceRows(thing, now);
  const src = (field: Parameters<typeof factSourceLine>[1]) => factSourceLine(thing, field);

  return (
    <Screen testID="thing" padded={false} style={{ paddingTop: 0 }} bottom={<ActionBar saved={p.saved} onDirections={p.onDirections} onPlan={p.onPlan} onSave={p.onSave} />}>
      <View>
        <Photo uri={thing.photo?.url} alt={thing.photo ? thing.photo.alt ?? `Photo of ${thing.title}` : undefined} height={280} radius={0} topScrim>
          <View style={{ position: "absolute", top: insets.top + space[2], left: GUTTER, right: GUTTER, flexDirection: "row", justifyContent: "space-between" }}>
            <GlassButton icon="caret-left" label="Back" onPhoto onPress={p.onBack} />
            <GlassButton icon="bookmark-simple" label={p.saved ? `Saved: ${thing.title}. Tap to unsave` : `Save ${thing.title}`} onPhoto onPress={p.onSave} />
          </View>
        </Photo>
      </View>

      <View style={{ paddingHorizontal: GUTTER, paddingTop: space[4], gap: space[2] }}>
        {p.offlineSince ? <OfflineBar text={`You're offline. Showing what was saved at ${p.offlineSince}.`} onRetry={p.onRetry} /> : null}
        {warning ? <Tag kind="warning" icon="warning">{warning}</Tag> : null}
        <View testID="thing-title"><Text variant="title-1">{brandWords(thing.title)}</Text></View>
        <View testID="thing-meta"><Text variant="callout" color="text-2">{metaLine(thing)}</Text></View>
        {p.notice ? <View style={{ marginTop: space[2] }}><Notice tone="plain" icon="info">{p.notice}</Notice></View> : null}
        {reasons.length ? (
          <View style={{ marginTop: space[3], gap: space[2] }} testID="thing-reasons">
            <Notice tone="tilly" icon="sparkle" title="Why this?">
              <View style={{ gap: space[1] }}>
                {reasons.map((r) => <Text key={r.code ?? r.text} variant="footnote" color="text-2">{brandWords(r.text)}</Text>)}
              </View>
            </Notice>
            <Text variant="caption" color="text-muted">{THING_WORDS.reasonsFooter}</Text>
          </View>
        ) : null}
      </View>

      <View style={{ marginTop: space[6] }} testID="thing-facts">
        <GroupedList inset={52}>
          <Row icon="sun-horizon" label="When it's good" value={when ?? "Not stated"} extra={best} source={when || best ? src("dayParts") : null} testID="row-when" />
          <Row icon="hourglass-medium" label="How long it takes" value={how ?? "Not stated"} source={how ? src("duration") : null} testID="row-how-long" />
          <Row icon="ticket" label="Price" value={priceWords(thing.price)} source={thing.price ? src("price") : null} testID="row-price" />
          <Row icon="users" label="Good with kids" value={kidsWords(thing.goodWithKids)} source={thing.goodWithKids === null ? null : src("kids")} testID="row-kids" />
          {setting ? <Row icon="sun-horizon" label="Indoors or outdoors" value={setting} source={src("setting")} testID="row-setting" /> : null}
          {group ? <Row icon="users-three" label="Group size" value={group} source={src("group")} testID="row-group" /> : null}
          {age ? <Row icon="lock-simple" label="Age" value={age} source={src("age")} testID="row-age" /> : null}
          {thing.place ? (
            <Row icon="storefront" label="The place it belongs to" value={thing.place.name} source={src("place")} onPress={() => p.onOpenPlace(thing.place!.id)} testID="row-place" />
          ) : null}
          <Row icon="calendar-check" label="How to book" value={booking.text} source={thing.booking ? src("booking") : null}
            action={booking.action} onAction={booking.href ? () => p.onOpenLink(booking.href!) : undefined} testID="row-booking" />
        </GroupedList>
      </View>

      <View testID="thing-sources">
        <SectionHeader title="Where this came from" subtitle={thing.lastChecked ? `Last checked: ${checkedWords(thing.lastChecked, now).replace(/^Checked /, "")}` : "Not checked yet"} />
        <GroupedList inset={space[4]}>
          {sources.map((s) => (
            <SourceRow key={s.id} name={s.name} checked={s.checked} href={s.href} onOpen={p.onOpenLink} />
          ))}
        </GroupedList>
        <View style={{ paddingHorizontal: GUTTER, marginTop: space[3] }}>
          <Text variant="caption" color="text-muted">We keep facts and links from these pages, in our own words. A thing to do is checked again every 90 days.</Text>
        </View>
      </View>
    </Screen>
  );
}

function SourceRow({ name, checked, href, onOpen }: { name: string; checked: string; href: string | null; onOpen: (href: string) => void }) {
  const c = useTheme().colors;
  const body = (
    <View style={{ flexDirection: "row", alignItems: "center", gap: space[3], paddingVertical: space[3], paddingHorizontal: space[4], minHeight: space["cell-min"] }}>
      <View style={{ flex: 1, gap: space[1] }}>
        <Text variant="body-lg">{name}</Text>
        <Text variant="footnote" color="text-muted">{href ? `${checked}. Opens their page` : `${checked}. No page to open`}</Text>
      </View>
      {href ? <Icon name="globe-hemisphere-east" size={20} color={c["primary-text"]} /> : null}
    </View>
  );
  if (!href) return <View testID="source-row">{body}</View>;
  return (
    <Pressable role="link" aria-label={`${name}. ${checked}. Open the page`} onPress={() => onOpen(href)} testID="source-row" style={({ pressed }) => (pressed ? { opacity: 0.7 } : null)}>
      {body}
    </Pressable>
  );
}

/**
 * Directions and Save are second actions; Plan this is the one filled button. Words only, no icons: three buttons with
 * icons do not fit a 390-wide phone without a label wrapping. Each takes the room its words need and shares the rest.
 */
function ActionBar({ saved, onDirections, onPlan, onSave }: { saved: boolean; onDirections: () => void; onPlan: () => void; onSave: () => void }) {
  const share = { flexGrow: 1, flexShrink: 0, flexBasis: "auto" } as const;
  return (
    <View style={{ flexDirection: "row", gap: space[2] }} role="group" aria-label="Actions">
      <View style={share}><Button kind="tinted" full onPress={onDirections}>Directions</Button></View>
      <View style={share}><Button kind="tinted" full onPress={onSave}>{saved ? "Saved" : "Save"}</Button></View>
      <View style={share}><Button full onPress={onPlan}>Plan this</Button></View>
    </View>
  );
}

/* ---------------- the other states ---------------- */

function Back({ onBack }: { onBack: () => void }) {
  const insets = useSafeAreaInsets();
  return (
    <View style={{ paddingTop: insets.top + space[2], paddingHorizontal: GUTTER, alignItems: "flex-start" }}>
      <GlassButton icon="caret-left" label="Back" onPress={onBack} />
    </View>
  );
}

/** Skeletons that keep the page's shape, so nothing jumps when the thing arrives. */
export function ThingLoading({ onBack }: { onBack: () => void }) {
  return (
    <Screen testID="thing-loading" padded={false} style={{ paddingTop: 0 }}>
      <View role="progressbar" aria-label={THING_WORDS.loading} aria-busy>
        <View>
          <Skeleton height={280} radius={0} />
          <View style={{ position: "absolute", top: 0, left: 0 }}><Back onBack={onBack} /></View>
        </View>
        <View style={{ paddingHorizontal: GUTTER, paddingTop: space[4], gap: space[3] }}>
          <Skeleton width="70%" height={32} radius={tokens.radius.sm} />
          <Skeleton width="50%" height={18} radius={tokens.radius.sm} />
          <View style={{ marginTop: space[4], gap: space[3] }}>
            {[0, 1, 2, 3].map((i) => <Skeleton key={i} height={64} radius={tokens.radius.md} />)}
          </View>
        </View>
      </View>
    </Screen>
  );
}

export function ThingNotFound({ onBack, onExplore }: { onBack: () => void; onExplore: () => void }) {
  const w = THING_WORDS.notFound;
  return (
    <Screen testID="thing-not-found" padded={false} style={{ paddingTop: 0 }}>
      <Back onBack={onBack} />
      <EmptyState icon="map-trifold" title={w.title} body={w.body} action={w.action} onAction={onExplore} />
    </Screen>
  );
}

export function ThingOffline({ onBack, onRetry }: { onBack: () => void; onRetry: () => void }) {
  const w = THING_WORDS.offline;
  return (
    <Screen testID="thing-offline" padded={false} style={{ paddingTop: 0 }}>
      <Back onBack={onBack} />
      <ErrorState kind="network" title={w.title} body={w.body} actions={[w.action]} onAction={onRetry} />
    </Screen>
  );
}

export function ThingFailed({ error, onBack, onRetry }: { error: unknown; onBack: () => void; onRetry: () => void }) {
  const w = THING_WORDS.failed;
  return (
    <Screen testID="thing-failed" padded={false} style={{ paddingTop: 0 }}>
      <Back onBack={onBack} />
      <ErrorState title={w.title} body={brandWords(messageFor(error))} actions={[w.action]} onAction={onRetry} />
    </Screen>
  );
}

/* ---------------- the screen ---------------- */

/** An ID we can put in a path. Anything else is "not found" without a request. */
const ID = /^[A-Za-z0-9_-]{1,64}$/;

function savedAt(at: string): string {
  return new Date(at).toLocaleTimeString("en-GB", { timeZone: "Africa/Nairobi", hour: "2-digit", minute: "2-digit" });
}

export function ThingScreen({ source: given }: { source?: ThingSource }) {
  const params = useLocalSearchParams<{ activityId?: string }>();
  const id = typeof params.activityId === "string" && ID.test(params.activityId) ? params.activityId : "";
  const real = useThingSource();
  const source = given ?? real;
  const router = useRouter();
  const session = useSession();
  const analytics = useAnalytics();
  const data = useAsync(id ? `thing:${id}` : null, () => source.get(id));
  const signedIn = session.status === "signedIn" && session.user.kind !== "guest";
  const mine = useAsync(id && signedIn ? `thing-saved:${id}` : null, () => source.savedIds().catch(() => new Set<string>() as ReadonlySet<string>));
  // What the person just did to the heart, for this thing only: another thing starts from what the list says.
  const [override, setOverride] = useState<{ id: string; saved: boolean } | null>(null);
  const saveOverride = override?.id === id ? override.saved : null;
  const setSaveOverride = (saved: boolean) => setOverride({ id, saved });
  const [notice, setNotice] = useState<string | null>(null);
  const busy = useRef(false);
  const [now] = useState(() => new Date());

  const thing = data.status === "ready" ? data.data.activity : null;
  useEffect(() => {
    if (thing) lastGood.set(id, { thing, at: new Date().toISOString() });
  }, [id, thing]);

  const back = () => (router.canGoBack() ? router.back() : router.replace("/explore"));
  const explore = () => router.replace("/explore");

  /** The loaded page. A plain function, not a component, so a state change does not remount the page. */
  const loaded = (t: Thing, offlineSince: string | null) => {
    const saved = saveOverride ?? mine.data?.has(t.id) ?? false;
    const outbound = (kind: "venue_site" | "directions") => analytics.track("outbound_link_tapped", { kind, affiliate: false });
    return (
      <ThingPage
        thing={t}
        now={now}
        saved={saved}
        notice={notice}
        offlineSince={offlineSince}
        onBack={back}
        onRetry={data.reload}
        onDirections={async () => {
          const ok = await openOut(directionsUrl(t.point.lat, t.point.lng, t.title, Platform.OS), "directions", outbound);
          if (!ok) setNotice(THING_WORDS.mapFailed);
        }}
        onPlan={() => router.push((t.place ? `/plans?placeId=${t.place.id}` : `/plans?activityId=${t.id}`) as never)}
        onOpenPlace={(placeId) => router.push(`/place/${placeId}` as never)}
        onOpenLink={async (href) => {
          const h = safeHref(href);
          if (h && !(await openOut(h, "venue_site", outbound))) setNotice(THING_WORDS.linkFailed);
        }}
        onSave={async () => {
          if (!signedIn) return router.push("/welcome");
          if (busy.current) return;
          busy.current = true;
          setNotice(null);
          setSaveOverride(!saved);
          try {
            setSaveOverride(await source.toggleSave(t.id, saved));
          } catch (e) {
            setSaveOverride(saved);
            setNotice(isNetworkError(e) ? messageFor(e) : THING_WORDS.saveNotYet);
          } finally {
            busy.current = false;
          }
        }}
      />
    );
  };

  if (!id) return <ThingNotFound onBack={back} onExplore={explore} />;
  if (data.status === "error") {
    const gone = data.error instanceof ApiCallError && (data.error.status === 404 || data.error.status === 410);
    if (gone) return <ThingNotFound onBack={back} onExplore={explore} />;
    if (!isNetworkError(data.error)) return <ThingFailed error={data.error} onBack={back} onRetry={data.reload} />;
    const kept = lastGood.get(id);
    return kept ? loaded(kept.thing, savedAt(kept.at)) : <ThingOffline onBack={back} onRetry={data.reload} />;
  }
  return thing ? loaded(thing, null) : <ThingLoading onBack={back} />;
}
