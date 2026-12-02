/**
 * The Huddle: vote list (screen 27) and swipe (screen 28). Three votes, In, Maybe and Pass (founder
 * decision 17). Live totals only from 3 voters or after the lock (decision 4); names never shown.
 */
import { Avatar, Badge, Button, Card, HuddleVote, IconButton, Illustration, Notice, RoundVoteButtons, Sheet, SwipeCard, Text, TillyAvatar, useTheme } from "@tonightly/ui-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useEffect, useMemo, useRef, useState } from "react";
import { View } from "react-native";
import { messageFor } from "@/src/shell/api";
import { Screen } from "@/src/shell/Screen";
import { useAnalytics, useApi } from "@/src/shell/Shell";
import { activePitches, artFor, pitchMeta, pitchReasons, swipeQueue, type AppVote } from "../logic/huddle";
import { isDecided, isOpen } from "../logic/rules";
import { deadlineText } from "../logic/time";
import type { Pitch } from "../logic/types";
import { usePlan, type PlanBundle, type UsePlan } from "../data/usePlan";
import { CantMakeIt, PlanFrame, PlanHeader, QueueNotice, SmallPlanNotice, TotalsLine, nameOf, useBack } from "../ui/parts";
import { planTitle } from "./Plans";
import { yourSayLine } from "../logic/copy";
import { JustPickSheet } from "../ui/cards";
import { leader as leaderOf } from "../logic/loop";

export function PlanVoteScreen() {
  const { planId, mode } = useLocalSearchParams<{ planId: string; mode?: string }>();
  const q = usePlan(planId);
  return (
    <PlanFrame q={q} back={`/plan/${planId}`} title="Huddle" testID="plan-vote">
      {(d) => <Huddle q={q} d={d} startSwipe={mode === "swipe"} />}
    </PlanFrame>
  );
}

function Huddle({ q, d, startSwipe }: { q: UsePlan; d: PlanBundle; startSwipe: boolean }) {
  const api = useApi();
  const analytics = useAnalytics();
  const router = useRouter();
  const c = useTheme().colors;
  const back = useBack(`/plan/${d.plan.id}`);
  const plan = d.plan;
  const [swipe, setSwipe] = useState(startSwipe);
  const [err, setErr] = useState<string | null>(null);
  const [lockOpen, setLockOpen] = useState(false);
  const [locking, setLocking] = useState(false);
  const [pickFor, setPickFor] = useState<string | null>(null);
  const pool = activePitches(d.pitches);
  const queue = swipeQueue(d.pitches, d.votes);
  const voters = d.totals?.voters ?? 0;
  const inMembers = plan.members.filter((m) => m.state === "in" || m.state === "maybe").length;
  const open = isOpen(plan.status);
  const totalsBy = useMemo(() => new Map((d.totals?.pitches ?? []).map((t) => [t.pitchId, t])), [d.totals]);
  const names = useMemo(() => new Map(plan.members.map((m) => [m.userId, nameOf(m)])), [plan.members]);

  // The plan locked while we were here: the deciding moment, then It's on.
  const wasOpen = useRef(open);
  useEffect(() => {
    if (wasOpen.current && isDecided(plan.status)) router.replace(`/plan/${plan.id}/result?deciding=1` as never);
    wasOpen.current = isOpen(plan.status);
  }, [plan.status, plan.id, router]);

  const cast = async (p: Pitch, v: AppVote | null, via: "list" | "swipe") => {
    setErr(null);
    const r = await q.vote(p.id, v, via);
    if (!r.ok) setErr(r.message);
    if (via === "swipe" && v) analytics.track("swipe", { value: v }, { planId: plan.id });
  };

  const lock = async () => {
    setLocking(true);
    setErr(null);
    try {
      // My own votes made offline go in before the lock, or they would be refused after it.
      // Waits for any vote still on its way too (same chain); costs nothing when there is none.
      if ((await q.flush()) > 0) {
        // Still waiting (no internet or a busy server): locking now would throw those votes away.
        setErr("Your own votes haven't sent yet. Try again in a moment.");
        setLockOpen(false);
        return;
      }
      await api.call("lockPlan", { params: { planId: plan.id } });
      setLockOpen(false);
      router.replace(`/plan/${plan.id}/result?deciding=1` as never);
    } catch (e) {
      setErr(messageFor(e));
      setLockOpen(false);
    } finally {
      setLocking(false);
    }
  };

  const justPick = async (pitchId: string) => {
    setLocking(true);
    setErr(null);
    try {
      if ((await q.flush()) > 0) throw new Error("Your own votes haven't sent yet. Try again in a moment.");
      await api.call("updatePlan", { params: { planId: plan.id }, body: { lock: { pitchId, how: "pick" } } });
      setPickFor(null);
      router.replace(`/plan/${plan.id}/result?deciding=1` as never);
    } catch (e) {
      setErr(messageFor(e));
      setPickFor(null);
    } finally {
      setLocking(false);
    }
  };
  const lead = leaderOf(d.pitches, d.totals);
  const by = (p: Pitch) => (p.byTilly ? null : p.pitchedBy ? names.get(p.pitchedBy) ?? null : null);
  const voted = pool.filter((p) => d.votes.has(p.id)).length;
  const bottom = !open ? (
    <Button full onPress={() => router.replace(`/plan/${plan.id}/result` as never)}>See what won</Button>
  ) : plan.myRole === "organiser" ? (
    <View style={{ flexDirection: "row", gap: 8 }}>
      <Button variant="secondary" style={{ flex: 1 }} onPress={back} testID="done-voting">Done for now</Button>
      <Button style={{ flex: 1 }} icon="check" onPress={() => setLockOpen(true)} testID="lock-now">Lock it now</Button>
    </View>
  ) : (
    <Button full onPress={back} testID="done-voting">{voted === pool.length && pool.length ? "Done. Votes saved" : "Done for now"}</Button>
  );

  return (
    <Screen testID="plan-vote" bottom={bottom}>
      <PlanHeader title="Huddle" sub={swipe ? `${planTitle(plan)} · ${Math.min(pool.length, pool.length - queue.length + 1)} of ${pool.length}` : planTitle(plan)} onBack={back}
        right={<IconButton icon={swipe ? "list-bullets" : "cards"} label={swipe ? "Show as a list" : "Swipe through"} onPress={() => setSwipe((v) => !v)} />} />
      <Card flat style={{ padding: 14 }}>
        <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
          <Text variant="label" testID="voters">{`${voters} of ${inMembers} voted`}</Text>
          {open && plan.deadline ? <Text variant="caption" color="warning">{`Closes ${deadlineText(plan.deadline, new Date())}`}</Text> : null}
        </View>
        <View style={{ marginTop: 10, height: 6, borderRadius: 3, backgroundColor: c.line, overflow: "hidden" }} aria-hidden>
          <View style={{ width: `${inMembers ? Math.min(100, (voters / inMembers) * 100) : 0}%`, height: 6, backgroundColor: c.accent }} />
        </View>
      </Card>
      <View style={{ marginTop: 10, gap: 8 }}>
        <SmallPlanNotice voters={voters} status={plan.status} />
        <QueueNotice q={q} />
        {err ? <Notice tone="error">{err}</Notice> : null}
        {open && voted > 0 ? <Text variant="caption" color="text-2" testID="your-say">{yourSayLine({ place: lead?.pitch.target?.name ?? null, picks: lead?.picks ?? 0, people: Math.max(inMembers, 1), leading: voters >= 3 ? lead?.pitch.target?.name ?? null : null, simple: false })}</Text> : null}
        {!open ? <Notice tone="plain">Voting has closed.</Notice> : null}
      </View>

      {pool.length === 0 ? (
        <View style={{ marginTop: 18, gap: 12 }}>
          <Text variant="title-3">Blank slate.</Text>
          <Text variant="body" color="text-2">Pitch the first spot.</Text>
          <Button variant="secondary" icon="plus" onPress={() => router.push(`/plan/${plan.id}/pitch` as never)}>Pitch a spot</Button>
        </View>
      ) : swipe ? (
        <View style={{ marginTop: 14, alignItems: "center", gap: 18 }} testID="swipe">
          {queue[0] ? (
            <>
              <View style={{ width: "100%", maxWidth: 353 }}>
                <SwipeCard
                  key={queue[0].id}
                  name={queue[0].target?.name ?? "No longer listed"}
                  meta={pitchMeta(queue[0])}
                  art={artFor(queue[0].target?.category, queue[0].id).kind}
                  artVariant={artFor(queue[0].target?.category, queue[0].id).variant}
                  badge={queue[0].byTilly ? <Badge tone="glow" icon="sparkle">Tilly's pick</Badge> : undefined}
                  reasons={pitchReasons(queue[0])}
                  onVote={(v) => void cast(queue[0]!, v, "swipe")}
                />
              </View>
              <RoundVoteButtons placeName={queue[0].target?.name ?? "this place"} onVote={(v) => void cast(queue[0]!, v, "swipe")} />
            </>
          ) : (
            <View style={{ gap: 12, alignSelf: "stretch" }}>
              <Notice tone="success" icon="check-circle">You've voted on every spot. New pitches show up here.</Notice>
              <Button variant="secondary" icon="list-bullets" onPress={() => setSwipe(false)}>See the list</Button>
            </View>
          )}
        </View>
      ) : (
        <View style={{ marginTop: 12, gap: 12 }}>
          {pool.map((p) => {
            const art = artFor(p.target?.category, p.id);
            const who = by(p);
            const reasons = pitchReasons(p);
            return (
              <Card key={p.id} style={{ padding: 12 }}>
                <View style={{ flexDirection: "row", gap: 12, alignItems: "flex-start" }} testID={`vote-card-${p.id}`}>
                  <Illustration kind={art.kind} variant={art.variant} style={{ width: 64, height: 64, borderRadius: 14 }} />
                  <View style={{ flex: 1 }}>
                    <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
                      <Text variant="label" style={{ fontSize: 15, flex: 1 }}>{p.target?.name ?? "No longer listed"}</Text>
                      {p.byTilly ? <TillyAvatar size={18} /> : who ? <Avatar name={who} size={18} /> : null}
                    </View>
                    <Text variant="caption" color="muted" style={{ marginTop: 2 }}>{pitchMeta(p)}</Text>
                    <Text variant="caption" color={p.flags.length ? "warning" : "text-2"} style={{ marginTop: 2 }}>{reasons[0]!.text}</Text>
                    <TotalsLine t={totalsBy.get(p.id)} voters={voters} status={plan.status} />
                  </View>
                </View>
                {open ? (
                  <View style={{ marginTop: 12 }}>
                    <HuddleVote value={d.votes.get(p.id) ?? null} placeName={p.target?.name ?? "this place"} onChange={(v) => void cast(p, d.votes.get(p.id) === v ? null : v, "list")} />
                    {plan.myRole === "organiser" && plan.loop ? <Button size="sm" variant="ghost" onPress={() => setPickFor(p.id)} testID={`just-pick-${p.id}`}>Just pick</Button> : null}
                  </View>
                ) : null}
              </Card>
            );
          })}
        </View>
      )}
      <CantMakeIt plan={plan} onChanged={() => void q.refresh()} />
      <JustPickSheet open={!!pickFor} onClose={() => setPickFor(null)} leader={lead?.pitch.target?.name ?? null} leaderIn={lead?.picks ?? 0} pick={d.pitches.find((p) => p.id === pickFor)?.target?.name ?? "this place"} busy={locking} onConfirm={() => pickFor && void justPick(pickFor)} />
      <Sheet open={lockOpen} title="Lock it now?" onClose={() => setLockOpen(false)}>
        <View style={{ gap: 12 }}>
          <Text variant="body" color="text-2">{`${voters} of ${inMembers} have voted. The votes so far decide, and nobody can vote after this.`}</Text>
          <Button full loading={locking} onPress={() => void lock()} testID="lock-confirm">Lock and decide</Button>
          <Button variant="ghost" full onPress={() => setLockOpen(false)}>Keep voting</Button>
        </View>
      </Sheet>
    </Screen>
  );
}
