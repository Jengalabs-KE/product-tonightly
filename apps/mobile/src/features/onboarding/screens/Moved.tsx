import { Button, Icon, Notice, radius, space, Text, useTheme } from "../../me/kit";
import { phoneKindName } from "../phoneKept";
import { useLocalSearchParams } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { View } from "react-native";
import { Screen } from "@/src/shell/Screen";
import { useSession, useShell } from "@/src/shell/Shell";
import { keptTitle, keptWhen } from "../../plan/ui/kept";
import { useFinish } from "../finish";
import { leftOnPhone } from "../leftOnPhone";
import { ALL_MOVED, anyNotMoved, type NotMoved } from "../moveIn";
import { useOnboarding } from "../Onboarding";
import { useSignedInGuard, useStepNote } from "./useStep";

/**
 * Prototype v3 `move-done`: what was kept on this phone is now in the account, listed plainly. The end
 * of sign-up, and (`back=1`) the "Welcome back" stop after signing in on a phone that had saves.
 */
export function MovedScreen() {
  const c = useTheme().colors;
  const s = useSession();
  const { moved, movedPlans, notMoved } = useOnboarding();
  // Plans first, as they moved first.
  const rows = [
    ...movedPlans.map((m) => ({ icon: "calendar-check" as const, title: keptTitle(m.plan), sub: m.pitchMissing ? `Plan · ${keptWhen(m.plan, new Date(0))} · its first pick is no longer listed` : `Plan · ${keptWhen(m.plan, new Date(0))}` })),
    ...moved.map((m) => ({ icon: "heart" as const, title: m.name ?? phoneKindName(m.target), sub: "Saved · Want to go" })),
  ];
  const count = [
    movedPlans.length ? (movedPlans.length === 1 ? "1 plan" : `${movedPlans.length} plans`) : null,
    moved.length ? (moved.length === 1 ? "1 save" : `${moved.length} saves`) : null,
  ].filter(Boolean).join(", ");
  const params = useLocalSearchParams<{ back?: string; skipped?: string }>();
  const back = params.back === "1";
  // "Welcome back" is a sign-in, not a step of sign-up.
  useStepNote(back ? null : "moved");
  const finish = useFinish();
  const [busy, setBusy] = useState(false);
  const once = useRef(false);
  useSignedInGuard();
  const name = s.status === "signedIn" ? s.user.firstName : null;
  const title = back ? `Welcome back${name ? `, ${name}` : ""}.` : `You're set${name ? `, ${name}` : ""}.`;
  // Nothing in memory, as when the page is opened again after closing: what is still on the phone says what did not move.
  const { kv } = useShell();
  const nothing = rows.length === 0 && !anyNotMoved(notMoved);
  const [onPhone, setOnPhone] = useState<NotMoved | null>(null);
  useEffect(() => {
    if (!nothing) return;
    let live = true;
    // A look that fails leaves the page saying only that the account is ready.
    void leftOnPhone(kv).then((n) => live && setOnPhone(n), () => undefined);
    return () => {
      live = false;
    };
  }, [kv, nothing]);
  const left = nothing ? onPhone ?? ALL_MOVED : notMoved;
  const lead = rows.length > 0
    ? anyNotMoved(left) ? "We moved some of what you had on this phone into your account." : "We moved what you had on this phone into your account."
    : nothing && onPhone && !anyNotMoved(onPhone)
      ? "Your account is ready. Saves and plans now go with you to any phone."
      : "Your account is ready.";

  return (
    <Screen testID="moved" bottom={
      <Button full loading={busy} disabled={busy} testID="go-today" onPress={() => {
        if (once.current) return;
        once.current = true;
        setBusy(true);
        void finish({ skipped: Number(params.skipped ?? 0) || 0 });
      }}>Go to Today</Button>
    }>
      <View style={{ alignItems: "center", marginTop: space[8] }}>
        <View style={{ width: space[12] + space[2], height: space[12] + space[2], borderRadius: radius.pill, backgroundColor: c.success, alignItems: "center", justifyContent: "center" }}>
          <Icon name="check" size={28} weight="bold" color={c["on-primary"]} />
        </View>
        {/* A long first name breaks over lines rather than running off both edges. The brand's own letter: the end of sign-up is one of its moments. */}
        <Text variant="display" heading style={{ marginTop: space[4], textAlign: "center", alignSelf: "stretch", ...({ wordBreak: "break-word" } as object) }}>{title}</Text>
        <Text variant="body" color="text-2" style={{ marginTop: space[2], textAlign: "center" }}>{lead}</Text>
      </View>
      {anyNotMoved(left) ? (
        <View style={{ marginTop: space[4], gap: space[2] }} testID="not-moved">
          {notMovedLines(left).map((line, i) => <Notice key={i} tone="warning">{line}</Notice>)}
        </View>
      ) : null}
      {rows.length > 0 ? (
        <View style={{ marginTop: space[6] }} testID="moved-list">
          <Text variant="footnote" color="muted" weight={600} style={{ marginBottom: space[2] }}>{`Moved · ${count}`}</Text>
          <View style={{ borderRadius: radius.lg, backgroundColor: c.card, overflow: "hidden" }}>
            {rows.map((m, i) => (
              <View key={i} style={{ flexDirection: "row", alignItems: "center", gap: space[3], padding: space[3], borderTopWidth: i ? 0.5 : 0, borderTopColor: c.hair }}>
                <View style={{ width: space[8], height: space[8], borderRadius: radius.sm, backgroundColor: c["primary-soft"], alignItems: "center", justifyContent: "center" }}>
                  <Icon name={m.icon} size={16} weight="fill" color={c["primary-text"]} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text variant="label">{m.title}</Text>
                  <Text variant="footnote" color="muted">{m.sub}</Text>
                </View>
              </View>
            ))}
          </View>
        </View>
      ) : null}
    </Screen>
  );
}

/** One line for each thing that is not in the account. */
function notMovedLines(n: NotMoved): string[] {
  const count = (x: number, one: string) => (x > 0 ? `${x} ${one}${x === 1 ? "" : "s"}` : null);
  const still = (x: number) => (x === 1 ? "It is still on this phone." : "They are still on this phone.");
  const stayed = [count(n.plans, "plan"), count(n.saves, "save")].filter(Boolean).join(" and ");
  return [
    ...(stayed ? [`${stayed} didn't move. ${still(n.plans + n.saves)}`] : []),
    ...(n.unsure ? [`We couldn't check that ${count(n.unsure, "plan")} moved. ${still(n.unsure)}`] : []),
    ...n.dropped.map((d) => `${d.name ?? phoneKindName(d.target)} is no longer listed, so it wasn't saved.`),
  ];
}
