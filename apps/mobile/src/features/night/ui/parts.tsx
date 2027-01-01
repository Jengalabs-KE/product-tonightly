import { Icon, Notice, Text, useTheme, type IconName } from "@tonightly/ui-native";
import { usePathname, useRouter } from "expo-router";
import type { ReactNode } from "react";
import { View } from "react-native";
import { keepReturn } from "@/src/shell/arrival";
import { Screen } from "@/src/shell/Screen";
import { useSession, useShell } from "@/src/shell/Shell";
import { Pressable, Skeleton } from "@/src/ui";
import { Button } from "../../plan/ui/Button";
import { SAFE } from "../../plan/ui/LoadFailed";
import { IconTile, PageError, PlanEmpty, PlanHeader, useBack } from "../../plan/ui/parts";
import type { UseNight } from "../data/useNight";
import type { NightCard } from "../logic/card";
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

/** The room of the line under a page's name, before the line is known. */
export const NO_SUB = "\u00a0";

/** The line under a page's name when it shows the saved copy: beside the way back, where it moves nothing. */
export const copyLine = (savedAt: number, now: number): string => `A copy. Saved ${savedAgo(savedAt, now).replace(" minutes ago", " min ago")}.`;

/** The room of "We're here" and "I'm home safe", the two buttons above the way to Home safe. */
export const TWO_BUTTONS = 112;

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
      : <View testID="load-failed"><PageError title="We couldn't load this plan" onRetry={() => void n.q.refresh()} /></View>;
  return <>{skeleton ?? <NightCardSkeleton />}</>;
}

/** The same for the night page, in the room of the two buttons that can't be used yet, so what stands under it stays. "Try again" is there at once. */
function Waiting({ n }: { n: UseNight }) {
  const failed = !n.loading && !!n.q.error;
  const words = failed
    ? n.q.offline ? { title: null, body: OFFLINE } : { title: "We couldn't load this plan", body: SAFE }
    : n.slowNone ? { title: "Still opening your night", body: "Your connection may be weak. We keep trying." } : null;
  return (
    <View style={{ minHeight: TWO_BUTTONS, marginBottom: 8, flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 12 }} testID="night-wait">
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
export function NightFrame({ n, back, title, testID, skeleton, help, children }: { n: UseNight; back: string; title: string; testID: string; /** The shape of this screen while the plan is read. Default: the plan card. */ skeleton?: ReactNode; /** The way to Home safe, in every state that has no card, in the place where the page itself has it. */ help?: ReactNode; children: (card: NightCard) => ReactNode }) {
  const s = useSession();
  const goBack = useBack(back);
  if (n.card && !n.loading) return <>{children(n.card)}</>;
  // Still being read, or it could not be.
  const waits = !!help && s.status !== "signedOut" && !n.q.notFound;
  return (
    <Screen testID={testID}>
      <PlanHeader title={title} sub={help ? NO_SUB : null} onBack={goBack} />
      {waits ? <Waiting n={n} /> : null}
      {help ? <View style={{ marginBottom: 8 }}>{help}</View> : null}
      {waits ? (n.loading ? skeleton ?? <NightCardSkeleton /> : null) : <NoCard n={n} skeleton={skeleton} />}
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
export function ActionTile({ icon, label, onPress, testID, disabled }: { icon: IconName; label: string; onPress: () => void; testID?: string; disabled?: boolean }) {
  const c = useTheme().colors;
  return (
    <Pressable role="button" aria-label={label} aria-disabled={disabled} disabled={disabled} onPress={onPress} testID={testID}
      style={{ flexGrow: 1, flexBasis: "auto", minWidth: "21%", alignItems: "center", gap: 6, paddingVertical: 12, minHeight: 64, borderRadius: 16, backgroundColor: c["surface-2"] }}>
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
