import { ApiCallError } from "@tonightly/contracts";
import { Icon, Notice, Text, useTheme, type IconName } from "@tonightly/ui-native";
import { usePathname, useRouter } from "expo-router";
import type { ReactNode } from "react";
import { View } from "react-native";
import { messageFor } from "@/src/shell/api";
import { keepReturn } from "@/src/shell/arrival";
import { Screen } from "@/src/shell/Screen";
import { useSession, useShell } from "@/src/shell/Shell";
import { Pressable } from "@/src/ui";
import { Button } from "../../plan/ui/Button";
import { LoadFailed } from "../../plan/ui/LoadFailed";
import { PlanEmpty, PlanHeader, useBack } from "../../plan/ui/parts";
import type { UseNight } from "../data/useNight";
import type { NightCard } from "../logic/card";
import { NightCardSkeleton } from "./skeletons";

export { PlanHeader, SectionLabel, Row, IconTile, useBack } from "../../plan/ui/parts";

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
const NO_SUB = "\u00a0";

/** Signed out, not found, error, loading; otherwise the card (live or the saved copy). */
export function NightFrame({ n, back, title, testID, skeleton, always, children }: { n: UseNight; back: string; title: string; testID: string; /** The shape of this screen while the plan is read. Default: the plan card. */ skeleton?: ReactNode; /** Right under the header in every state that has no card: nothing here may wait for one, or move when it comes. */ always?: ReactNode; children: (card: NightCard) => ReactNode }) {
  const router = useRouter();
  const s = useSession();
  const { kv } = useShell();
  const path = usePathname();
  const goBack = useBack(back);
  // `usePlan` gives only the sentence: this is the one it keeps when Plansy couldn't be reached at all.
  const unreached = n.q.error === messageFor(new ApiCallError(0, "network", ""));
  if (s.status === "signedOut") {
    return (
      <Screen testID={testID}>
        <PlanHeader title={title} sub={always ? NO_SUB : null} onBack={goBack} />
        {always}
        <PlanEmpty title="Sign in to see this plan" body="Plans are for the people in them. Sign in with your phone number to see yours." action="Sign in" onAction={() => {
          // Signing in comes back here.
          void keepReturn(kv, path);
          router.push("/welcome");
        }} />
      </Screen>
    );
  }
  if (n.card && !n.loading) return <>{children(n.card)}</>;
  if (n.q.notFound) {
    return (
      <Screen testID={testID}>
        <PlanHeader title={title} sub={always ? NO_SUB : null} onBack={goBack} />
        {always}
        <PlanEmpty title="This plan isn't open to you" body="It may have ended, or you're not in it. Ask the organiser for the link." action="Your plans" onAction={() => router.replace("/plans")} />
      </Screen>
    );
  }
  if (!n.loading && n.q.error) {
    return (
      <Screen testID={testID}>
        <PlanHeader title={title} sub={always ? NO_SUB : null} onBack={goBack} />
        {always}
        {n.q.offline ? (
          <View style={{ gap: 12 }}>
            <Notice tone="warning" icon="wifi-slash">You're offline, and this plan wasn't saved on this phone yet. Open it once with a connection and it will open offline next time.</Notice>
          </View>
        ) : unreached ? (
          // The phone says it has internet, but no answer came: that is not "our side" breaking.
          <View style={{ gap: 12 }} testID="night-unreached">
            <Notice tone="warning" icon="wifi-slash">{"We can't reach Plansy right now, and this plan wasn't saved on this phone yet. Check your connection and try again."}</Notice>
            <Button size="sm" variant="secondary" onPress={() => void n.q.refresh()} testID="night-unreached-retry">Try again</Button>
          </View>
        ) : (
          <LoadFailed title="We couldn't load this plan" offline={false} onRetry={() => void n.q.refresh()} />
        )}
      </Screen>
    );
  }
  return (
    <Screen testID={testID}>
      <PlanHeader title={title} sub={always ? NO_SUB : null} onBack={goBack} />
      {always}
      {skeleton ?? <NightCardSkeleton />}
    </Screen>
  );
}

/** The line under the header when the card is the saved copy. */
export function SavedCopyNotice({ n, now }: { n: UseNight; now: number }) {
  if (!n.fromCache || !n.card) return null;
  return (
    <View testID="saved-copy" style={{ marginBottom: 12 }}>
      <Notice tone="plain" icon="wifi-slash">
        {`Saved on this phone ${savedAgo(n.card.savedAt, now)}. ${n.q.offline ? "You're offline, so" : "We can't reach Plansy right now, so"} changes since then don't show.`}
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
