/**
 * The Huddle: vote list (screen 27) and swipe (screen 28). Three votes, In, Maybe and Pass (founder
 * decision 17). Totals follow the one rule (voteTotalsVisible); names never shown.
 */
import { allGoneText, comingGuests, comingOf, TABLE_STATUS_TEXT, voteTotalsVisible } from "@tonightly/contracts";
import { Avatar, Card, HuddleVote, IconButton, Illustration, Notice, RoundVoteButtons, Sheet, SwipeCard, Text, TillyAvatar, useTheme } from "@tonightly/ui-native";
import { Button, HALF, PAIR } from "../ui/Button";
import { List, useHaptics } from "@tonightly/ui-native/v2";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useEffect, useMemo, useRef, useState } from "react";
import { View } from "react-native";
import { messageFor } from "@/src/shell/api";
import { Tag } from "@/src/ui";
import { Screen } from "@/src/shell/Screen";
import { useAnalytics, useApi } from "@/src/shell/Shell";
import { agreedPitch } from "../logic/agreed";
import { activePitches, artFor, pitchMeta, pitchReasons, swipeQueue, votablePitches, type AppVote } from "../logic/huddle";
import { flowHasMain, inJoinAndPitch } from "../logic/flow";
import { isDecided, isOpen } from "../logic/rules";
import { deadlineIn } from "../logic/time";
import type { Pitch } from "../logic/types";
import { usePlan, type PlanBundle, type UsePlan } from "../data/usePlan";
import { EveryoneIn, NextCard, PEEK } from "../ui/deck";
import { FlowPanel } from "../ui/Flow";
import { CantMakeIt, NoteLine, PlanFrame, PlanHeader, QueueNotice, SmallPlanNotice, TotalsLine, nameOf, useBack } from "../ui/parts";
import { Swap } from "../ui/swap";
import { planTitle } from "./Plans";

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
  const [swipeWanted, setSwipe] = useState(startSwipe);
  const [err, setErr] = useState<string | null>(null);
  const [lockOpen, setLockOpen] = useState(false);
  const [locking, setLocking] = useState(false);
  const play = useHaptics();
  const pool = activePitches(d.pitches);
  // Every option removed or hidden: nothing to swipe or lock, so show the list and say why.
  const allGone = allGoneText(plan, d.pitches);
  // Join and pitch (F20): people add places, nobody votes until the organiser's time.
  const joining = inJoinAndPitch(plan);
  const swipe = swipeWanted && !allGone && !joining;
  const queue = swipeQueue(d.pitches, d.votes);
  const votable = votablePitches(d.pitches);
  const voters = d.totals?.voters ?? 0;
  const inMembers = plan.members.filter((m) => m.state === "in" || m.state === "maybe").length;
  const open = isOpen(plan.status);
  // Before your own vote the API sends no counts, so 0 is not "nobody voted" (GD-10), also on a
  // Plan that ended with no decision.
  const countsKnown = isDecided(plan.status) || voters > 0;
  // My vote on a listed place with no voter counted: these totals are from before I voted. A vote
  // still waiting to send, or a failed read, has its own words on screen.
  const stale = open && voters === 0 && pool.some((p) => d.votes.has(p.id));
  const counts = !d.totals || (stale && (q.offline || q.queued > 0)) ? "none" : stale ? "loading" : "here";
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
    // Shown at once and put back by the plan's store: say why, and let the hand know too.
    if (!r.ok && r.here) {
      setErr(r.message);
      play("error");
    }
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

  const by = (p: Pitch) => (p.byTilly ? null : p.pitchedBy ? names.get(p.pitchedBy) ?? null : null);
  const voted = votable.filter((p) => d.votes.has(p.id)).length;
  // Everyone picked one place (M7-04): only from totals this person may see, with nothing still on its way.
  // Before my own vote there is nothing to see, so for me it has not happened yet (null, not unknown).
  const agreed = !open || joining || !d.totals || d.totals.hidden ? undefined
    : !voteTotalsVisible({ voted: d.votes.size > 0, decided: false, hidden: false }) ? null
    : counts !== "here" || q.queued > 0 ? undefined : agreedPitch({
    totals: d.totals.pitches, voters, mine: d.votes, votable: votable.map((p) => p.id),
    expected: plan.members.filter((m) => m.joinApproved && m.state !== "out").length + comingGuests(comingOf(plan)).length,
  });
  const actions = !open ? (
    <Button full onPress={() => router.replace(`/plan/${plan.id}/result` as never)}>See what won</Button>
  ) : plan.myRole === "organiser" && !allGone && !joining ? (
    <View style={PAIR}>
      <Button variant="secondary" style={{ ...HALF, paddingHorizontal: 14 }} onPress={back} testID="done-voting">Done for now</Button>
      <Button variant={flowHasMain(plan) ? "secondary" : "primary"} style={{ ...HALF, paddingHorizontal: 14 }} onPress={() => setLockOpen(true)} testID="lock-now">Lock it now</Button>
    </View>
  ) : (
    <Button full onPress={back} testID="done-voting">{voted === votable.length && votable.length ? "Done. Votes saved" : "Done for now"}</Button>
  );
  const bottom = (
    <View style={{ gap: 8 }}>
      {/* What went wrong or is waiting has one place, above the buttons (M9-04). */}
      <QueueNotice q={q} />
      {err ? <Notice tone="error">{err}</Notice> : null}
      <EveryoneIn agreed={agreed} name={pool.find((p) => p.id === agreed)?.target?.name ?? "one place"} />
      {actions}
    </View>
  );

  // The list is the page's scroller, so a long one recycles its cards (M5-07). Swiping has no rows.
  const rows = swipe ? [] : pool;
  const card = (p: Pitch) => {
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
            {p.tableStatus ? <Text variant="caption" color="muted" style={{ marginTop: 2 }}>{TABLE_STATUS_TEXT[p.tableStatus]}</Text> : null}
            {/* The line keeps its place, so the card does not grow when your vote brings the totals. */}
            <View style={open && d.totals && !d.totals.hidden ? { minHeight: 18 } : undefined}>
              <TotalsLine t={totalsBy.get(p.id)} counts={counts} voted={d.votes.size > 0} status={plan.status} hidden={d.totals?.hidden} />
            </View>
          </View>
        </View>
        {open && p.target && !joining ? (
          <View style={{ marginTop: 12 }}>
            <HuddleVote value={d.votes.get(p.id) ?? null} placeName={p.target?.name ?? "this place"} onChange={(v) => void cast(p, d.votes.get(p.id) === v ? null : v, "list")} />
          </View>
        ) : null}
      </Card>
    );
  };

  const above = (
    <>
      <PlanHeader title="Huddle" sub={swipe ? `${planTitle(plan)} · ${Math.min(votable.length, votable.length - queue.length + 1)} of ${votable.length}` : planTitle(plan)} onBack={back}
        right={allGone || joining ? null : <IconButton icon={swipe ? "list-bullets" : "cards"} label={swipe ? "Show as a list" : "Swipe through"} onPress={() => setSwipe((v) => !v)} />} />
      <NoteLine q={q} />
      <Card flat style={{ padding: 14 }}>
        <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
          {/* The group loop counts guests' votes too, who are not in the members list: no "of". */}
          {!d.totals ? <Text variant="label" testID="voters">{"Couldn't load the votes"}</Text> : countsKnown ? <Text variant="label" testID="voters">{plan.loop ? `${voters} voted` : `${voters} of ${inMembers} voted`}</Text> : <View />}
          {open && plan.deadline ? <Text variant="caption" color="warning">{Date.parse(plan.deadline) > Date.now() ? `Closes ${deadlineIn(plan.deadline, new Date())}` : "The time to vote is up"}</Text> : null}
        </View>
        {plan.loop || !d.totals || !countsKnown ? null : (
          <View style={{ marginTop: 10, height: 6, borderRadius: 3, backgroundColor: c.line, overflow: "hidden" }} aria-hidden>
            <View style={{ width: `${inMembers ? Math.min(100, (voters / inMembers) * 100) : 0}%`, height: 6, backgroundColor: c.success }} />
          </View>
        )}
      </Card>
      <Swap k={open ? "open" : "closed"} style={{ marginTop: 10, gap: 8 }}>
        {d.totals ? <SmallPlanNotice status={plan.status} hidden={d.totals.hidden} /> : null}
        {!open ? <Notice tone="plain">Voting has closed.</Notice> : null}
        {open ? <FlowPanel q={q} d={d} /> : null}
        {open && d.totals?.hidden ? <Notice tone="plain">Votes are hidden until the vote closes.</Notice> : null}
        {allGone ? (
          <View style={{ gap: 8 }} testID="all-gone">
            <Notice tone="plain">{allGone}</Notice>
            {plan.myState !== "out" && plan.pitchAllowance.left > 0 ? (
              <Button variant="secondary" icon="plus" onPress={() => router.push(`/plan/${plan.id}/pitch` as never)} testID="all-gone-pitch">Pitch a spot</Button>
            ) : null}
          </View>
        ) : null}
      </Swap>

      <Swap k={pool.length === 0 ? "blank" : swipe ? "swipe" : "list"}>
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
              <View style={{ width: "100%", maxWidth: 353, paddingTop: PEEK }}>
                {queue[1] ? <NextCard p={queue[1]} /> : null}
                <SwipeCard
                  key={queue[0].id}
                  name={queue[0].target?.name ?? "No longer listed"}
                  meta={pitchMeta(queue[0])}
                  art={artFor(queue[0].target?.category, queue[0].id).kind}
                  artVariant={artFor(queue[0].target?.category, queue[0].id).variant}
                  badge={queue[0].byTilly ? <Tag kind="tilly">{"Tilly's pick"}</Tag> : undefined}
                  reasons={pitchReasons(queue[0])}
                  onVote={(v) => void cast(queue[0]!, v, "swipe")}
                />
              </View>
              <RoundVoteButtons key={queue[0].id} placeName={queue[0].target?.name ?? "this place"} onVote={(v) => void cast(queue[0]!, v, "swipe")} />
            </>
          ) : (
            <View style={{ gap: 12, alignSelf: "stretch" }}>
              <Notice tone="success" icon="check-circle">You've voted on every spot. New pitches show up here.</Notice>
              <Button variant="secondary" icon="list-bullets" onPress={() => setSwipe(false)}>See the list</Button>
            </View>
          )}
        </View>
      ) : <View style={{ height: 12 }} />}
      </Swap>
    </>
  );

  return (
    <>
      <Screen testID="plan-vote" bottom={bottom} list={(s) => (
        <List {...s} testID="vote-list" data={rows} keyOf={(p: Pitch) => p.id} gap={12} renderItem={card}
          ListFooterComponent={<CantMakeIt plan={plan} onChanged={() => void q.refresh()} />} />
      )}>
        {above}
      </Screen>
      <Sheet open={lockOpen} title="Lock it now?" onClose={() => setLockOpen(false)}>
        <View style={{ gap: 12 }}>
          <Text variant="body" color="text-2">{`${!d.totals ? "Couldn't load how many have voted. " : countsKnown ? `${plan.loop ? `${voters} ${voters === 1 ? "has" : "have"}` : `${voters} of ${inMembers} have`} voted. ` : ""}The votes so far decide, and nobody can vote after this.`}</Text>
          <Button full loading={locking} onPress={() => void lock()} testID="lock-confirm">Lock and decide</Button>
          <Button variant="ghost" full onPress={() => setLockOpen(false)}>Keep voting</Button>
        </View>
      </Sheet>
    </>
  );
}
