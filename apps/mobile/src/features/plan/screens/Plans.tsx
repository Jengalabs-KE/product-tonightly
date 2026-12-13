/** The Plan tab: plans happening and past, your Crews, start a plan, join with a code. */
import { Button, Card, Countdown, EmptyState, Icon, SegmentedControl, Sheet, Text, TextField, useTheme } from "@tonightly/ui-native";
import { useFocusEffect, useRouter } from "expo-router";
import { useCallback, useState } from "react";
import { Pressable, View } from "react-native";
import { isNetworkError, messageFor } from "@/src/shell/api";
import { useOffline } from "@/src/shell/OfflineBanner";
import { TabEmpty, TabError, TabLoading, TabStale } from "../../states";
import { Screen } from "@/src/shell/Screen";
import { useAnalytics, useApi, useSession } from "@/src/shell/Shell";
import { isOpen, occasionLabel, statusBadge, ENDED } from "../logic/rules";
import { dayText } from "../logic/time";
import type { CrewSummary, PlanSummary } from "../logic/types";
import { IconTile, Row, SectionLabel, StatusBadge } from "../ui/parts";

export const NEW_PLAN_PATH = "/crew/pick/new-plan";

export function planTitle(p: { title: string | null; occasion: PlanSummary["occasion"]; planDate: string | null }): string {
  if (p.title) return p.title;
  return p.planDate ? `${occasionLabel(p.occasion)}, ${dayText(p.planDate)}` : occasionLabel(p.occasion);
}

function PlanRow({ p, onPress }: { p: PlanSummary; onPress: () => void }) {
  const c = useTheme().colors;
  const b = statusBadge(p.status);
  const open = isOpen(p.status);
  return (
    <Pressable role="button" aria-label={`${planTitle(p)}. ${b.text}. ${p.memberCount} people`} onPress={onPress} testID={`plan-row-${p.id}`}>
      <Card style={{ padding: 16 }}>
        <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
          <StatusBadge text={b.text} tone={b.tone} />
          {open && p.deadline ? <Countdown to={new Date(p.deadline)} /> : null}
        </View>
        <Text variant="title-3" style={{ marginTop: 10 }}>{planTitle(p)}</Text>
        <Text variant="caption" color="muted">
          {[p.planDate ? dayText(p.planDate) : null, `${p.memberCount} ${p.memberCount === 1 ? "person" : "people"}`, p.myRole === "organiser" ? "You organise" : null].filter(Boolean).join(" · ")}
        </Text>
        {p.myState === "out" ? <Text variant="caption" color="muted" style={{ marginTop: 4 }}>You can't make this one</Text> : null}
        <View style={{ position: "absolute", right: 14, bottom: 16 }} aria-hidden>
          <Icon name="caret-right" size={18} color={c["text-muted"]} />
        </View>
      </Card>
    </Pressable>
  );
}

export function PlansScreen() {
  const api = useApi();
  const analytics = useAnalytics();
  const router = useRouter();
  const s = useSession();
  const [tab, setTab] = useState<"plans" | "crews">("plans");
  const [plans, setPlans] = useState<PlanSummary[] | null>(null);
  const [crews, setCrews] = useState<CrewSummary[] | null>(null);
  const [error, setError] = useState<{ text: string; network: boolean } | null>(null);
  const [savedAt, setSavedAt] = useState<number | null>(null);
  const offline = useOffline();
  const [joinOpen, setJoinOpen] = useState(false);
  const [code, setCode] = useState("");
  const [joinErr, setJoinErr] = useState<string | null>(null);
  const [joining, setJoining] = useState(false);
  const signedIn = s.status === "signedIn";

  const load = useCallback(() => {
    if (!signedIn) return;
    setError(null);
    void Promise.all([api.call("listPlans", {}).then((r) => setPlans(r.plans)), api.call("listCrews").then((r) => setCrews(r.crews))])
      .then(() => setSavedAt(Date.now()), (e) => setError({ text: messageFor(e), network: isNetworkError(e) }));
  }, [api, signedIn]);
  useFocusEffect(load);

  const open = (p: PlanSummary) => router.push(`/plan/${p.id}${p.status === "locked" || p.status === "booking" || p.status === "booked" ? "/result" : ""}` as never);

  const join = async () => {
    setJoining(true);
    setJoinErr(null);
    try {
      const r = await api.call("joinPlan", { body: { keycode: code.trim().toUpperCase() } });
      analytics.track("invite_opened", { channel: "keycode" }, { planId: r.planId });
      setJoinOpen(false);
      setCode("");
      router.push(`/plan/${r.planId}?joined=1` as never);
    } catch (e) {
      setJoinErr(messageFor(e));
    } finally {
      setJoining(false);
    }
  };

  if (!signedIn) {
    return (
      <Screen testID="plans">
        <Text variant="title-1" heading style={{ marginTop: 10 }}>Plans</Text>
        <View style={{ marginTop: 18 }}>
          <EmptyState kind="no-plans" title="Sign in to make plans" body="Start a plan, pitch a spot and vote with your crew." action="Sign in" onAction={() => router.push("/welcome")} />
        </View>
      </Screen>
    );
  }

  const happening = (plans ?? []).filter((p) => !ENDED.includes(p.status));
  const past = (plans ?? []).filter((p) => ENDED.includes(p.status));

  return (
    <Screen testID="plans">
      <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginTop: 4 }}>
        <Text variant="title-1" heading>Plans</Text>
        <Button variant="glow" size="sm" icon="plus" iconWeight="bold" onPress={() => router.push(NEW_PLAN_PATH as never)} testID="start-plan">Start a plan</Button>
      </View>
      <View style={{ marginTop: 14 }}>
        <SegmentedControl label="Show" value={tab} onChange={(v) => setTab(v as "plans" | "crews")} options={[{ value: "plans", label: "Plans" }, { value: "crews", label: "Crews" }]} />
      </View>
      {/* The shared tab states (features/states): a list we kept says it is old; with no list, one error. */}
      {(error || offline) && (plans !== null || crews !== null) ? (
        <View style={{ marginTop: 14 }}><TabStale tab="plans" offline={offline || !!error?.network} savedAt={savedAt} onRetry={load} /></View>
      ) : null}
      {tab === "plans" ? (
        plans === null && error ? (
          <View style={{ marginTop: 18 }}><TabError tab="plans" offline={offline || error.network} message={error.text} onRetry={load} /></View>
        ) : plans === null ? (
          <View style={{ marginTop: 18 }}><TabLoading tab="plans" rows={3} /></View>
        ) : (
          <>
            {happening.length === 0 ? (
              <View style={{ marginTop: 18 }}>
                <TabEmpty tab="plans" onAction={() => router.push(NEW_PLAN_PATH as never)} />
              </View>
            ) : (
              <>
                <SectionLabel>Happening</SectionLabel>
                <View style={{ gap: 12 }}>
                  {happening.map((p) => <PlanRow key={p.id} p={p} onPress={() => open(p)} />)}
                </View>
              </>
            )}
            <SectionLabel>Got a code?</SectionLabel>
            <Row left={<IconTile icon="hand-fist" />} title="Join with a code" detail="6 letters, from a friend's plan" onPress={() => setJoinOpen(true)} testID="join-code"
              right={<Icon name="caret-right" size={18} />} />
            {past.length ? (
              <>
                <SectionLabel>Past</SectionLabel>
                <View style={{ gap: 12 }}>
                  {past.slice(0, 10).map((p) => <PlanRow key={p.id} p={p} onPress={() => open(p)} />)}
                </View>
              </>
            ) : null}
          </>
        )
      ) : (
        <>
          <SectionLabel>Your crews</SectionLabel>
          {crews === null ? (error ? <TabError tab="plans" offline={offline || error.network} message={error.text} onRetry={load} /> : <TabLoading tab="plans" label="Loading your crews" rows={2} />) : null}
          {crews && crews.length === 0 ? (
            <Text variant="body" color="text-2">No crews yet. Start a plan with a few friends and save them as a crew later.</Text>
          ) : null}
          {(crews ?? []).map((c) => (
            <Row key={c.id} left={<IconTile icon="users-three" />} title={c.name} detail={`${c.memberCount} ${c.memberCount === 1 ? "person" : "people"}`}
              label={`Start a plan with ${c.name}`} onPress={() => router.push(`/crew/${c.id}/new-plan` as never)} testID={`crew-${c.id}`}
              right={<Text variant="label" color="primary">Plan</Text>} />
          ))}
        </>
      )}
      <Sheet open={joinOpen} title="Join with a code" onClose={() => setJoinOpen(false)}>
        <View style={{ gap: 12 }}>
          <Text variant="body" color="text-2">Ask the organiser for the 6 letters on their plan.</Text>
          <TextField label="Code" value={code} onChangeText={(t: string) => setCode(t.replace(/[^a-zA-Z]/g, "").slice(0, 6).toUpperCase())} autoCapitalize="characters" autoCorrect={false} placeholder="KPTRWZ" testID="join-code-input" error={joinErr ?? undefined} />
          <Button full disabled={code.length !== 6} loading={joining} onPress={() => void join()} testID="join-code-go">Join the plan</Button>
        </View>
      </Sheet>
    </Screen>
  );
}
