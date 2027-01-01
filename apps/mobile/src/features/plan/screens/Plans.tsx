/** The Plan tab: plans happening and past, your Crews, start a plan, join with a code. */
import { Card, Icon, Notice, SegmentedControl, Sheet, Text, TextField, useTheme } from "@tonightly/ui-native";
import { Button } from "../ui/Button";
import { Pressable } from "@tonightly/ui-native/v2";
import { useFocusEffect, useRouter } from "expo-router";
import { useCallback, useRef, useState } from "react";
import { useWindowDimensions, View } from "react-native";
import { messageFor } from "@/src/shell/api";
import { Screen } from "@/src/shell/Screen";
import { useAnalytics, useApi, useSafeLine, useSession, useShell } from "@/src/shell/Shell";
import { isNetworkError } from "@/src/shell/api";
import { useOffline } from "@/src/shell/OfflineBanner";
import { occasionLabel, planTag, ENDED } from "../logic/rules";
import { dayText } from "../logic/time";
import type { CrewSummary, PlanSummary } from "../logic/types";
import { KeptPlanList, usePhonePlans } from "../ui/kept";
import { LoadFailed } from "../ui/LoadFailed";
import { IconTile, PlanEmpty, PlanTag, Row, SectionLabel } from "../ui/parts";
import { movePhonePlans } from "../../onboarding/phonePlans";
import { rememberPlanRow, SharedTitle } from "../ui/sharedTitle";
import { nightIsOn, nightStage } from "../../night/logic/stage";
import { PlanCardsSkeleton, RowsSkeleton } from "../ui/skeletons";
import { Swap } from "../ui/swap";

export const NEW_PLAN_PATH = "/crew/pick/new-plan";

export function planTitle(p: { title: string | null; occasion: PlanSummary["occasion"]; planDate: string | null }): string {
  if (p.title) return p.title;
  return p.planDate ? `${occasionLabel(p.occasion)}, ${dayText(p.planDate)}` : occasionLabel(p.occasion);
}

function PlanRow({ p, onPress }: { p: PlanSummary; onPress: () => void }) {
  const c = useTheme().colors;
  const tag = planTag(p);
  const { fontScale } = useWindowDimensions();
  const line = [p.planDate ? dayText(p.planDate) : null, `${p.memberCount} ${p.memberCount === 1 ? "person" : "people"}`, p.myState === "out" ? "You can't make it" : null].filter(Boolean).join(" · ");
  return (
    <Pressable role="button" aria-label={`${planTitle(p)}. ${tag.text}. ${line}`} onPress={onPress} testID={`plan-row-${p.id}`}>
      {/* Two lines, one tag (F14): the name and the tag, then the day and how many. */}
      <Card style={{ paddingVertical: 12, paddingLeft: 16, paddingRight: 12, flexDirection: "row", alignItems: "center", gap: 8 }}>
        <View style={{ flex: 1, gap: 2 }}>
          <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", columnGap: 8, rowGap: 2 }}>
            <View style={{ flexGrow: 1, flexShrink: 1, flexBasis: 140 * Math.max(1, fontScale) }}><SharedTitle planId={p.id}><Text variant="title-3" lines={2}>{planTitle(p)}</Text></SharedTitle></View>
            <PlanTag text={tag.text} tone={tag.tone} />
          </View>
          <Text variant="caption" color="muted" style={{ fontSize: 13, lineHeight: 18 }}>{line}</Text>
        </View>
        <View aria-hidden><Icon name="caret-right" size={18} color={c["text-muted"]} /></View>
      </Card>
    </Pressable>
  );
}

export function PlansScreen() {
  const api = useApi();
  const analytics = useAnalytics();
  const router = useRouter();
  const s = useSession();
  const safe = useSafeLine();
  const [tab, setTab] = useState<"plans" | "crews">("plans");
  const [plans, setPlans] = useState<PlanSummary[] | null>(null);
  const [crews, setCrews] = useState<CrewSummary[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  // The last read of the plans failed, so nothing may be said about having none.
  const [plansFailed, setPlansFailed] = useState(false);
  const [crewsFailed, setCrewsFailed] = useState(false);
  const [noNet, setNoNet] = useState(false);
  const offline = useOffline();
  const [joinOpen, setJoinOpen] = useState(false);
  const [code, setCode] = useState("");
  const [joinErr, setJoinErr] = useState<string | null>(null);
  const [joining, setJoining] = useState(false);
  const signedIn = s.status === "signedIn";
  // Plans kept on this phone from before there was an account (or that did not move at sign-in).
  const { kv } = useShell();
  const kept = usePhonePlans();
  const [adding, setAdding] = useState<string | null>(null);
  const [ask, setAsk] = useState<string | null>(null);

  // Only the read that set out last is drawn: an older one could bring back a table that is gone.
  const reads = useRef(0);
  const load = useCallback(() => {
    if (!signedIn) return;
    const n = ++reads.current;
    setError(null);
    setPlansFailed(false);
    setCrewsFailed(false);
    const mine = api.call("listPlans", {}).then((r) => { if (n === reads.current) setPlans(r.plans); }, (e) => {
      if (n === reads.current) setPlansFailed(true);
      throw e;
    });
    const theirs = api.call("listCrews").then((r) => setCrews(r.crews), (e) => {
      if (n === reads.current) setCrewsFailed(true);
      throw e;
    });
    void Promise.all([mine, theirs]).catch((e) => {
      if (n === reads.current) setNoNet(offline && isNetworkError(e));
    });
  }, [api, signedIn, offline]);
  useFocusEffect(load);

  const open = (p: PlanSummary) => {
    // The page draws the title at once, so it can move there from the row (M6-06).
    rememberPlanRow(s.status === "signedIn" ? s.user.id : null, { planId: p.id, title: planTitle(p), sub: p.planDate ? dayText(p.planDate) : null, on: nightIsOn(nightStage(p)) });
    router.push(`/plan/${p.id}${p.status === "locked" || p.status === "booking" || p.status === "booked" ? "/result" : ""}` as never);
  };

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
    const here = kept.plans ?? [];
    return (
      <Screen testID="plans">
        <View style={{ flexDirection: "row", flexWrap: "wrap", columnGap: 8, justifyContent: "space-between", alignItems: "center", marginTop: 4 }}>
          <Text variant="title-1" heading>Plans</Text>
          {here.length ? <Button size="sm" icon="plus" iconWeight="bold" onPress={() => router.push(NEW_PLAN_PATH as never)} testID="start-plan">Start a plan</Button> : null}
        </View>
        <View style={{ marginTop: 14 }}>
          <Card style={{ padding: 16 }}>
            <Text variant="label">{here.length ? "On this phone only" : "Plan this with friends?"}</Text>
            <Text variant="caption" color="muted" style={{ marginTop: 4 }}>{here.length ? "Make an account to keep these and plan with friends." : "An account lets you plan with friends, vote and book. It takes a phone number and a code."}</Text>
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 12 }}>
              <Button size="sm" variant="secondary" onPress={() => router.push("/phone")} testID="plans-create-account">Create account</Button>
              <Button size="sm" variant="ghost" onPress={() => router.push("/sign-in")} testID="plans-sign-in">Sign in</Button>
            </View>
          </Card>
        </View>
        <KeptPlanList plans={here} header="Kept here" onChange={kept.reload} />
        {kept.plans && here.length === 0 ? (
          <View style={{ marginTop: 18 }}>
            <PlanEmpty title="No plans on this phone" body="Start one now. You can keep it here without an account." onAction={() => router.push(NEW_PLAN_PATH as never)} />
          </View>
        ) : null}
      </Screen>
    );
  }

  const addKept = async (id: string, again = false) => {
    setAdding(id);
    setError(null);
    const { moved, already, unsure, left } = await movePhonePlans(api, kv, id, new Date(), again);
    setAdding(null);
    await kept.reload();
    if (moved[0]) return router.push(`/plan/${moved[0].planId}` as never);
    if (already.length) return setAsk(id);
    if (unsure.length) {
      // So the list they are told to check is current. Quietly: a failed read must not replace this notice.
      const n = ++reads.current;
      void api.call("listPlans", {}).then((r) => { if (n === reads.current) setPlans(r.plans); }, () => undefined);
      return setError("We couldn't tell if that plan was added. Check your plans first.");
    }
    if (left.length) setError("That plan couldn't be added. It's still on this phone. Try again in a moment.");
  };

  // "Happened" starts with the first "We're here": until 6am that night is on, and its row stays on top.
  const ended = (p: PlanSummary) => ENDED.includes(p.status) && !nightIsOn(nightStage(p));
  const happening = (plans ?? []).filter((p) => !ended(p));
  const past = (plans ?? []).filter(ended);

  const nonePlanned = tab === "plans" && plans !== null && !plansFailed && happening.length === 0;
  // Nothing to show for this tab, because its read failed.
  const failed = tab === "plans" ? plansFailed : crewsFailed;
  const failedHere = failed && (tab === "plans" ? plans : crews) === null;
  const stale = failed && !failedHere;

  return (
    <Screen testID="plans">
      <View style={{ flexDirection: "row", flexWrap: "wrap", columnGap: 8, justifyContent: "space-between", alignItems: "center", marginTop: 4, minHeight: 44 }}>
        <Text variant="title-1" heading>Plans</Text>
        {/* Once on a page (F24): an empty list has it in the middle. A list that failed keeps "Try again" as the main button. */}
        {nonePlanned ? null : <Button variant={failedHere ? "secondary" : "primary"} size="sm" icon="plus" iconWeight="bold" onPress={() => router.push(NEW_PLAN_PATH as never)} testID="start-plan">Start a plan</Button>}
      </View>
      <View style={{ marginTop: 14 }}>
        <SegmentedControl label="Show" value={tab} onChange={(v) => setTab(v as "plans" | "crews")} options={[{ value: "plans", label: "Plans" }, { value: "crews", label: "Crews" }]} />
      </View>
      {error ? (
        <View style={{ marginTop: 14, gap: 12 }}>
          <Notice tone="error">{error}</Notice>
        </View>
      ) : failedHere ? (
        <LoadFailed title={tab === "plans" ? "We couldn't load your plans" : "We couldn't load your crews"} offline={noNet} onRetry={load} />
      ) : stale ? (
        <View style={{ marginTop: 14, gap: 12 }} testID="plans-stale">
          <Notice tone="error">{[`We couldn't refresh your ${tab}.`, safe].filter(Boolean).join(" ")}</Notice>
          <Button size="sm" variant="secondary" onPress={load} testID="plans-retry">Try again</Button>
        </View>
      ) : null}
      <Swap k={tab === "plans" ? (plans === null ? "loading" : "plans") : crews === null ? "crews-loading" : "crews"}>
      {tab === "plans" ? (
        plans === null && plansFailed ? (
          <KeptPlanList plans={kept.plans ?? []} header="Still on this phone" onChange={kept.reload} onAdd={(p) => void addKept(p.id)} adding={adding} />
        ) : plans === null ? (
          <PlanCardsSkeleton />
        ) : (
          <>
            {happening.length === 0 ? (
              plansFailed ? null : <View style={{ marginTop: 18 }}>
                <PlanEmpty onAction={() => router.push(NEW_PLAN_PATH as never)} />
              </View>
            ) : (
              <>
                <SectionLabel>Happening</SectionLabel>
                <View style={{ gap: 12 }}>
                  {happening.map((p) => <PlanRow key={p.id} p={p} onPress={() => open(p)} />)}
                </View>
              </>
            )}
            <KeptPlanList plans={kept.plans ?? []} header="Still on this phone" onChange={kept.reload} onAdd={(p) => void addKept(p.id)} adding={adding} />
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
          {crews === null && !crewsFailed ? <RowsSkeleton label="Loading your crews" testID="crews-skeleton" lead={40} /> : null}
          {crews && crews.length === 0 ? (
            <Text variant="body" color="text-2">No crews yet. Start a plan and invite your friends by link.</Text>
          ) : null}
          {(crews ?? []).map((c) => (
            <Row key={c.id} left={<IconTile icon="users-three" />} title={c.name} detail={`${c.memberCount} ${c.memberCount === 1 ? "person" : "people"}`}
              label={`Start a plan with ${c.name}`} onPress={() => router.push(`/crew/${c.id}/new-plan` as never)} testID={`crew-${c.id}`}
              right={<Text variant="label" color="primary">Plan</Text>} />
          ))}
        </>
      )}
      </Swap>
      <Sheet open={!!ask} title="It may already be in your plans" onClose={() => setAsk(null)}>
        <View style={{ gap: 12 }}>
          <Text variant="body" color="text-2">Your plans already have one like it on that day. Add it again?</Text>
          <Button full variant="secondary" onPress={() => { const id = ask!; setAsk(null); void addKept(id, true); }} testID="kept-again">Add it again</Button>
          <Button full variant="ghost" onPress={() => setAsk(null)}>{"Don't add"}</Button>
        </View>
      </Sheet>
      {/* The keyboard up and large text put the button below the edge: the sheet then scrolls to it. */}
      <Sheet open={joinOpen} title="Join with a code" onClose={() => setJoinOpen(false)} endOnKeys>
        <View style={{ gap: 12 }}>
          <Text variant="body" color="text-2">Ask the organiser for the 6 letters on their plan.</Text>
          <TextField label="Code" value={code} onChangeText={(t: string) => setCode(t.replace(/[^a-zA-Z]/g, "").slice(0, 6).toUpperCase())} autoCapitalize="characters" autoCorrect={false} placeholder="KPTRWZ" testID="join-code-input" error={joinErr ?? undefined} />
          {/* The app cannot see a browser's guest place, and never guesses one by name: the person moves it there. */}
          <Text variant="caption" color="muted" testID="join-code-link-note">{"Already said you're in from the link in a browser? You'd be counted twice. After you join here, sign in to Plansy in that browser, open the link again and tap \"That's me\"."}</Text>
          <Button full disabled={code.length !== 6} loading={joining} onPress={() => void join()} testID="join-code-go">Join the plan</Button>
        </View>
      </Sheet>
    </Screen>
  );
}
