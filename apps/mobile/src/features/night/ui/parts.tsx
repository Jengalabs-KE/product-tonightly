import { ApiCallError } from "@tonightly/contracts";
import { Icon, Notice, Text, useTheme, type IconName } from "@tonightly/ui-native";
import { usePathname, useRouter } from "expo-router";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ComponentRef, type ReactNode, type RefObject } from "react";
import { View, type LayoutChangeEvent, type StyleProp, type ViewStyle } from "react-native";
import { messageFor } from "@/src/shell/api";
import { keepReturn } from "@/src/shell/arrival";
import { Screen } from "@/src/shell/Screen";
import { useSafeLine, useSession, useShell } from "@/src/shell/Shell";
import { useLinesAbove } from "@/src/shell/LinesAbove";
import { Pressable, Settle, Skeleton, TELLS_MS, useHeld } from "@/src/ui";
import { formatPhone } from "@/src/shell/phone";
import { Button, HALF, PAIR } from "../../plan/ui/Button";
import { IconTile, PageError, PlanEmpty, PlanHeader, useBack } from "../../plan/ui/parts";
import { useNightPorts } from "../data/ports";
import type { UseNight } from "../data/useNight";
import type { NightCard } from "../logic/card";
import type { TrustedContact } from "../logic/homeSafe";
import { smsUrl, telUrl } from "../logic/links";
import { NightCardSkeleton } from "./skeletons";

export { PageError, PlanHeader, SectionLabel, Row, IconTile, useBack } from "../../plan/ui/parts";

/** "Saved 2 hours ago" for an offline copy. */
export function savedAgo(savedAt: number, now: number): string {
  const min = Math.max(0, Math.round((now - savedAt) / 60000));
  if (min < 2) return "just now";
  if (min < 60) return `${min} minutes ago`;
  const h = Math.round(min / 60);
  if (h < 24) return `${h} hour${h === 1 ? "" : "s"} ago`;
  const d = Math.round(h / 24);
  return `${d} day${d === 1 ? "" : "s"} ago`;
}

type Part = ComponentRef<typeof View>;
/**
 * The height of a part, once it is drawn: spread the second over its View. Read in the same moment as it is drawn where
 * the phone can, so that no press falls between a move and the hold; and told again whenever it changes by itself.
 */
export function useHeight(): [number | null, { ref: RefObject<Part | null>; onLayout: (e: LayoutChangeEvent) => void }] {
  const [h, setH] = useState<number | null>(null);
  const ref = useRef<Part | null>(null);
  // After every drawing: what makes a part higher is drawn by the page itself. It ends, as the same height sets nothing.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useLayoutEffect(() => {
    const now = Math.round((ref.current as unknown as { getBoundingClientRect?: () => { height: number } } | null)?.getBoundingClientRect?.().height ?? 0);
    if (now > 0 && now !== h) setH(now);
  });
  const onLayout = useCallback((e: LayoutChangeEvent) => setH(Math.round(e.nativeEvent.layout.height)), []);
  return [h, useMemo(() => ({ ref, onLayout }), [onLayout])];
}
/** How far down something stands: the heights above it. Null while one is not known. */
export const below = (...heights: Array<number | null>): number | null => heights.reduce<number | null>((a, h) => (a === null || h === null ? null : a + h), 0);

/** Takes no press while `held`. It stays in sight all the while. Never "auto": on the web that would open a part inside one that is held. */
export function Held({ held, children, testID, part, style, high }: { held: boolean; /** Its height, when it can grow where it stands. */ high?: number | null; children: ReactNode; testID?: string; /** From `useHeight`. */ part?: ReturnType<typeof useHeight>[1]; style?: StyleProp<ViewStyle> }) {
  return <View testID={testID} {...part} style={style} pointerEvents={held ? "none" : undefined}>{children}{high === undefined ? null : <Grown high={high} />}</View>;
}

/**
 * The way to Home safe stays where it is and answers, also when its own words grow. Then only the strip it grew by, where
 * something else stood, takes no press for a second.
 */
function Grown({ high }: { high: number | null }) {
  const [s, setS] = useState({ high, from: null as number | null });
  if (s.high !== high) {
    // It may grow in steps: the strip starts where the first of them did.
    const from = s.from ?? s.high;
    setS({ high, from: from !== null && high !== null && high > from + 1 ? from : null });
  }
  useEffect(() => {
    if (s.from === null) return;
    const id = setTimeout(() => setS((x) => ({ ...x, from: null })), TELLS_MS);
    return () => clearTimeout(id);
  }, [s]);
  return s.from === null ? null : <View style={{ position: "absolute", left: 0, right: 0, bottom: 0, top: s.from }} testID="grown" />;
}

/** The names of every way to help on these two pages: one of them stays in sight when a page gets shorter (`Steady`). */
export const HELP = /^(go-home-safe|act-(directions|ride|call|whatsapp)|going-home-ride-.+|trip-.+|call-999|call-112|contact-(whatsapp|sms)|home-ride-.+)$/;

/**
 * "I'm home" did not go and is not kept: the button to try again, and beside it the trusted contact's own call and text.
 * `small`: on the night page, one row also with large letters, as the ways to help stand under it. Whom the two reach is in
 * the spoken label, and under those ways.
 */
export function TryOrCall({ onAgain, contact, text, testID, small }: { onAgain: () => void; contact: TrustedContact | null | undefined; text: string; testID: string; small?: boolean }) {
  const { device } = useNightPorts();
  const who = contact ? contact.name || formatPhone(contact.phone) : "";
  const room = small ? { ...HALF, paddingHorizontal: 4 } : HALF;
  return (
    <View style={small ? { ...PAIR, gap: 6 } : PAIR}>
      <Button size="sm" style={room} variant="secondary" onPress={onAgain} testID={testID}>Try again</Button>
      {contact ? (
        <>
          <Button size="sm" style={room} variant="secondary" label={`Call ${who}`} onPress={() => void device.open(telUrl(contact.phone))} testID="tell-call">{small ? "Call" : `Call ${who}`}</Button>
          <Button size="sm" style={room} variant="secondary" label={`Text ${who}`} onPress={() => void device.open(smsUrl(contact.phone, text))} testID="tell-text">{small ? "Text" : `Text ${who}`}</Button>
        </>
      ) : null}
    </View>
  );
}

/** The room of the line under a page's name, before the line is known. */
export const NO_SUB = "\u00a0";

/** The line under a page's name when it shows the saved copy: beside the way back, where it moves nothing. */
export const copyLine = (savedAt: number, now: number): string => `A copy. Saved ${savedAgo(savedAt, now).replace(" minutes ago", " min ago")}.`;

/** The room of "We're here" and "I'm home safe", the two buttons above the way to Home safe, and of the words of one that did not go: those move nothing at 393 wide or more. */
export const TWO_BUTTONS = 140;

/**
 * The way to Home safe: from the night page the only one to 999 and 112. It stands in the same place while the plan is
 * read, when it can't be read, and once it is there. `detail`: what is so with the check.
 */
export function ToHomeSafe({ planId, detail = "And your trusted contact" }: { planId: string; detail?: string }) {
  const router = useRouter();
  const c = useTheme().colors;
  return (
    <Pressable role="button" aria-label={`Home safe, 999 and 112. ${detail}`} onPress={() => router.push(`/plan/${planId}/home-safe` as never)} testID="go-home-safe"
      style={{ flexDirection: "row", alignItems: "center", gap: 12, minHeight: 56, paddingVertical: 6, paddingHorizontal: 12, borderRadius: 16, backgroundColor: c["surface-2"] }}>
      <IconTile icon="moon-stars" />
      <View style={{ flex: 1 }}>
        <Text variant="label">Home safe, 999 and 112</Text>
        <Text variant="caption" color="muted">{detail}</Text>
      </View>
      <Icon name="caret-right" size={18} color={c["text-muted"]} />
    </Pressable>
  );
}

const NO_ACCESS = { title: "This plan isn't open to you", body: "It may have ended, or you're not in it. Ask the organiser for the link." };
const OFFLINE = "You're offline, and this plan wasn't saved on this phone yet. Open it once with a connection and it will open offline next time.";

/** No answer came at all. `usePlan` gives only the sentence: this is the one it keeps then. */
const unreached = (n: UseNight): boolean => n.q.error === messageFor(new ApiCallError(0, "network", ""));

/** What a page says while it has no card: signed out, not found, could not be read, or still being read. */
export function NoCard({ n, skeleton }: { n: UseNight; skeleton?: ReactNode }) {
  const router = useRouter();
  const s = useSession();
  const { kv } = useShell();
  const path = usePathname();
  if (s.status === "signedOut")
    return (
      <PlanEmpty title="Sign in to see this plan" body="Plans are for the people in them. Sign in with your phone number to see yours." action="Sign in" onAction={() => {
        // Signing in comes back here.
        void keepReturn(kv, path);
        router.push("/welcome");
      }} />
    );
  if (n.q.notFound) return <PlanEmpty {...NO_ACCESS} action="Your plans" onAction={() => router.replace("/plans")} />;
  if (!n.loading && n.q.error)
    return n.q.offline
      ? <Notice tone="warning" icon="wifi-slash">{OFFLINE}</Notice>
      : (
        <View testID="load-failed">
          {unreached(n) ? (
            // The phone says it has internet, but no answer came: that is not "our side" breaking.
            <View testID="night-unreached"><PageError title="We can't reach Plansy right now" body="This plan wasn't saved on this phone yet. Check your connection and try again." onRetry={() => void n.q.refresh()} /></View>
          ) : <PageError title="We couldn't load this plan" onRetry={() => void n.q.refresh()} />}
        </View>
      );
  return <>{skeleton ?? <NightCardSkeleton />}</>;
}

/** The same for the night page, in the room of the two buttons that can't be used yet, so what stands under it stays. "Try again" is there at once. */
function Waiting({ n }: { n: UseNight }) {
  const safe = useSafeLine();
  const [high, onHigh] = useHeight();
  // With large letters the words make this part higher, and the button moves.
  const held = useHeld(high);
  const failed = !n.loading && !!n.q.error;
  const words = failed
    ? n.q.offline ? { title: null, body: OFFLINE }
      // No longer than the other title, so the way to Home safe under it stays where it is. The rest is said below that way.
      : { title: unreached(n) ? "We can't reach Plansy" : "We couldn't load this plan", body: safe ?? "Try again in a moment." }
    : n.slowNone ? { title: "Still opening your night", body: "Your connection may be weak. We keep trying." } : null;
  return (
    <View {...onHigh} pointerEvents={held ? "none" : undefined} style={{ minHeight: TWO_BUTTONS, marginBottom: 8, flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 12 }} testID="night-wait">
      <View accessible={!!words} role={failed ? "alert" : undefined} style={{ flexGrow: 1, flexShrink: 1, flexBasis: 150, gap: 4 }} testID={failed ? "load-failed" : undefined}>
        {words ? (
          <>
            {words.title ? <Text variant="label">{words.title}</Text> : null}
            <Text variant="caption" color="text-2">{words.body}</Text>
          </>
        ) : <><Skeleton width="80%" height={16} radius={4} /><Skeleton width="60%" height={12} radius={4} /></>}
      </View>
      <Button size="sm" variant="secondary" onPress={() => void n.q.refresh()} testID="try-load-again">Try again</Button>
    </View>
  );
}

/** Signed out, not found, error, loading; otherwise the card (live or the saved copy). */
export function NightFrame({ n, back, title, testID, skeleton, help, onHelp, children }: { n: UseNight; back: string; title: string; testID: string; /** The shape of this screen while the plan is read. Default: the plan card. */ skeleton?: ReactNode; /** The way to Home safe, in every state that has no card, in the place where the page itself has it. */ help?: ReactNode; /** Told how far down that way stands. */ onHelp?: (at: number | null) => void; children: (card: NightCard) => ReactNode }) {
  const s = useSession();
  const goBack = useBack(back);
  const lines = useLinesAbove();
  const [head, onHead] = useHeight();
  const [wait, onWait] = useHeight();
  const shown = !!n.card && !n.loading;
  // Still being read, or it could not be.
  const waits = !!help && s.status !== "signedOut" && !n.q.notFound;
  const at = below(head, waits ? wait : 0);
  const held = useHeld(at, `${waits}`);
  useEffect(() => {
    if (!shown) onHelp?.(at);
  }, [shown, at, onHelp]);
  if (shown) return <>{children(n.card!)}</>;
  return (
    <Screen testID={testID}>
      <View {...onHead}><PlanHeader title={title} sub={help ? NO_SUB : null} onBack={goBack} /></View>
      {waits ? <View {...onWait}><Waiting n={n} /></View> : null}
      {help ? <Held held={held} style={{ marginBottom: 8 }} testID="night-way">{help}</Held> : null}
      {waits && !n.loading && !n.q.offline && unreached(n) ? (
        <View testID="night-unreached">
          <Text variant="caption" color="text-2">We can't reach Plansy right now, and this plan wasn't saved on this phone yet. Check your connection and try again.</Text>
        </View>
      ) : null}
      {waits ? (n.loading ? skeleton ?? <NightCardSkeleton /> : null) : help ? <Settle ms={TELLS_MS} what={`${lines}`}><NoCard n={n} skeleton={skeleton} /></Settle> : <NoCard n={n} skeleton={skeleton} />}
    </Screen>
  );
}

/** The line under the header when the card is the saved copy. */
export function SavedCopyNotice({ n, now }: { n: UseNight; now: number }) {
  if (!n.fromCache || !n.card) return null;
  return (
    <View testID="saved-copy" style={{ marginBottom: 12 }}>
      <Notice tone="plain" icon="wifi-slash">
        {`Saved on this phone ${savedAgo(n.card.savedAt, now)}. ${n.q.offline ? "You're offline, so" : n.slow ? "Plansy's answer is slow, so" : "We can't reach Plansy right now, so"} changes since then don't show.`}
      </Notice>
    </View>
  );
}

/** A square action under the card: Directions, Ride, Call, Share. */
export function ActionTile({ icon, label, onPress, testID, disabled, held }: { icon: IconName; /** Another tile stood here a moment ago: it takes no press. */ held?: boolean; label: string; onPress: () => void; testID?: string; disabled?: boolean }) {
  const c = useTheme().colors;
  return (
    <Pressable role="button" aria-label={label} aria-disabled={disabled} disabled={disabled} onPress={onPress} testID={testID}
      style={{ ...(held ? { pointerEvents: "none" as const } : null), flexGrow: 1, flexBasis: "auto", minWidth: "21%", alignItems: "center", gap: 6, paddingVertical: 12, minHeight: 64, borderRadius: 16, backgroundColor: c["surface-2"] }}>
      {/* Off is grey words, not faded ones: they stay readable. */}
      <Icon name={icon} size={22} color={disabled ? c["text-muted"] : c["primary-text"]} />
      <Text variant="caption" weight={disabled ? 500 : 700} color={disabled ? "muted" : "text"}>{label}</Text>
    </Pressable>
  );
}

/** One line of a timeline: done (tick), next (filled) or later (outline). */
export function TimelineRow({ title, detail, when, state, testID }: { title: string; detail: string; when: string; state: "past" | "next" | "later"; testID?: string }) {
  const c = useTheme().colors;
  const dot = state === "past" ? c.success : state === "next" ? c.primary : "transparent";
  return (
    <View testID={testID} accessible aria-label={`${title}, ${when}, ${state === "past" ? "time passed" : state === "next" ? "next" : "later"}`}
      style={{ flexDirection: "row", gap: 12, paddingVertical: 8 }}>
      <View style={{ width: 22, alignItems: "center", paddingTop: 2 }}>
        <View style={{ width: 16, height: 16, borderRadius: 8, borderWidth: 2, borderColor: state === "later" ? c.line : dot, backgroundColor: dot, alignItems: "center", justifyContent: "center" }}>
          {state === "past" ? <Icon name="check" size={10} color={c.surface} /> : null}
        </View>
      </View>
      <View style={{ flex: 1 }}>
        <View style={{ flexDirection: "row", justifyContent: "space-between", gap: 8 }}>
          <Text variant="label" style={{ flex: 1 }}>{title}</Text>
          <Text variant="caption" color={state === "next" ? "primary" : "muted"} weight={700}>{when}</Text>
        </View>
        <Text variant="caption" color="muted">{detail}</Text>
      </View>
    </View>
  );
}

/** Five tappable stars for the morning-after prompt (one tap opens the Take with that rating). */
export function StarPicker({ onPick, label }: { onPick: (n: number) => void; label: string }) {
  const c = useTheme().colors;
  return (
    <View role="radiogroup" aria-label={label} style={{ flexDirection: "row", justifyContent: "center", gap: 6 }}>
      {[1, 2, 3, 4, 5].map((n) => (
        <Pressable key={n} role="radio" aria-checked={false} aria-label={`${n} star${n === 1 ? "" : "s"}`} onPress={() => onPick(n)} testID={`star-${n}`} haptic="selection"
          hitSlop={4} style={{ width: 48, height: 48, alignItems: "center", justifyContent: "center" }}>
          <Icon name="star" size={34} color={c["primary-text"]} />
        </Pressable>
      ))}
    </View>
  );
}
