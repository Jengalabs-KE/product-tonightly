/**
 * Plan home (screen 23): status steps, the opening message and time answers (24), private needs (25),
 * who's coming (status only, never a private answer), and the Plan chat.
 */
import { allGoneText, comingGuests, comingOf, placeShutNotice } from "@tonightly/contracts";
import { AvatarStack, Card, Chip, ChipRow, Countdown, Icon, MyBubble, Notice, Sheet, Text, TextField, TillyBubble, TimeRangeSlider, useTheme } from "@tonightly/ui-native";
import { Button, HALF, PAIR } from "../ui/Button";
import { Pressable, useHaptics } from "@tonightly/ui-native/v2";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Share, View } from "react-native";
import { contextFor } from "@/src/features/ask/anywhere";
import { messageFor } from "@/src/shell/api";
import { Screen } from "@/src/shell/Screen";
import { useAnalytics, useApi, useSession } from "@/src/shell/Shell";
import { bestOption, histogram } from "../logic/availability";
import { openingMessage } from "../logic/invite";
import { inJoinAndPitch } from "../logic/flow";
import { BUDGET_CAPS, canBringBack, isDecided, isOpen, money, NOT_TONIGHT, nobodyAnswered, organiserAlone, planSteps, sliderFor, UNDO_CALL_OFF_MS } from "../logic/rules";
import { dayText, rangeText, windowMinutes, windowText, isoAt } from "../logic/time";
import type { Needs, PlanMessage } from "../logic/types";
import { currentBooking, REPLAN } from "../data/booking";
import { useBooking } from "../data/bookingPort";
import { useNightStage } from "../data/useNightStage";
import { isPast, stillOut } from "../../night/logic/stage";
import { usePlan, type PlanBundle, type UsePlan } from "../data/usePlan";
import { CantMakeIt, IconTile, NoteLine, PlanFrame, PlanHeader, QueueNotice, Row, SectionLabel, StatusSteps, nameOf, useBack } from "../ui/parts";
import { NotifyAsk } from "../ui/NotifyAsk";
import { PinnedNote } from "../ui/PinnedNote";
import { planTitle } from "./Plans";
import { useSavedNight } from "../data/useSavedNight";
import { tappedPlanRow } from "../ui/sharedTitle";
import { useReasons } from "../ui/reasons";
import { StillSending } from "../ui/stillSending";
import { Swap } from "../ui/swap";
import { ChatSkeleton, FieldsSkeleton } from "../ui/skeletons";
import { Appear } from "@/src/ui/motion";

export function PlanScreen() {
  const { planId, joined } = useLocalSearchParams<{ planId: string; joined?: string }>();
  const q = usePlan(planId);
  const s = useSession();
  const router = useRouter();
  const known = tappedPlanRow(s.status === "signedIn" ? s.user.id : null, planId);
  const night = useSavedNight(q, planId);
  return (
    <PlanFrame q={q} back="/plans" title="Plan" testID="plan-home" known={known} shared={planId} tillyRow
      bottom={night ? <Button full onPress={() => router.push(`/plan/${planId}/directions` as never)} testID="open-night">Open the night</Button> : undefined}>
      {(d) => <PlanHome q={q} d={d} joined={joined === "1"} />}
    </PlanFrame>
  );
}

function PlanHome({ q, d, joined }: { q: UsePlan; d: PlanBundle; joined: boolean }) {
  const api = useApi();
  const router = useRouter();
  const c = useTheme().colors;
  const back = useBack("/plans");
  const plan = d.plan;
  const day = plan.planDate;
  // The time just confirmed, shown from the tap until the server has spoken. Never in the shared copy.
  const [agreeing, setAgreeing] = useState<Window | null>(null);
  const agreed = agreeing ?? plan.agreedWindow;
  const window = agreed ?? plan.proposedWindow;
  const open = isOpen(plan.status);
  const decided = isDecided(plan.status);
  const pitchCount = d.pitches.filter((p) => p.status === "active").length;
  // Once people are there the plan no longer says if there was a table: the booking does. It also says when an ask is open.
  const table = useBooking(decided ? plan.id : null);
  const stage = useNightStage(d);
  const past = isPast(stage);
  const ask = decided && plan.status !== "booked" ? currentBooking(table, d.result?.lockedAt) : null;
  const askOpen = !!ask && ask.state !== "confirmed" && !REPLAN.includes(ask.state);
  const steps = planSteps(plan, pitchCount, table?.state === "confirmed" || table?.on === "no_show");
  const allGone = allGoneText(plan, d.pitches);
  const iOrganise = plan.myRole === "organiser";
  const organiser = plan.members.find((m) => m.role === "organiser");
  const won = decided && plan.status !== "happened" ? d.pitches.find((p) => p.id === d.result?.winningPitchId) : undefined;
  const closed = won?.placeId ? placeShutNotice(won.target?.name ?? "The place", won.target?.placeStatus, iOrganise ? undefined : organiser ? nameOf(organiser) : "the organiser") : null;
  const [err, setErr] = useState<string | null>(null);
  const [cancelOpen, setCancelOpen] = useState(false);
  // Calling off a saved table: the words the organiser sends the venue (Plansy sends nothing).
  const [venue, setVenue] = useState<string[]>([]);

  const sub = [day ? dayText(day) : null, window && day ? windowText(window, day) : null].filter(Boolean).join(" · ");
  const coming = comingOf(plan);
  const comingLine = `${coming.count} in${coming.maybe ? ` · ${coming.maybe} maybe` : ""}`;
  const invited = plan.members.filter((m) => m.state === "invited").length;

  // Undo for a few seconds right after calling it off; then "Bring it back" (F17). Both use the same route.
  const [undo, setUndo] = useState(false);
  const [restoring, setRestoring] = useState(false);
  const [backOn, setBackOn] = useState<{ bookingStaysCancelled: boolean } | null>(null);
  useEffect(() => {
    if (!undo) return;
    const t = setTimeout(() => setUndo(false), UNDO_CALL_OFF_MS);
    return () => clearTimeout(t);
  }, [undo]);

  const cancel = async () => {
    try {
      const r = await api.call("cancelPlan", { params: { planId: plan.id } });
      q.patch((b) => ({ ...b, plan: r.plan }));
      setVenue((r.toSend ?? []).map((t) => t.messageToSend));
      setCancelOpen(false);
      setBackOn(null);
      setUndo(true);
    } catch (e) {
      setErr(messageFor(e));
    }
  };

  const bringBack = async () => {
    if (restoring) return;
    setRestoring(true);
    setErr(null);
    try {
      const r = await api.call("restorePlan", { params: { planId: plan.id } });
      q.patch((b) => ({ ...b, plan: r.plan }));
      setUndo(false);
      setVenue([]);
      setBackOn({ bookingStaysCancelled: r.restored.bookingStaysCancelled });
      void q.refresh();
    } catch (e) {
      setErr(messageFor(e));
    } finally {
      setRestoring(false);
    }
  };
  const cancelled = plan.status === "cancelled";
  const comeBack = canBringBack(plan);
  const alone = iOrganise && open && pitchCount === 0 && organiserAlone(plan);
  const unheard = iOrganise && open && pitchCount === 0 && !alone && nobodyAnswered(plan);

  const night = (variant: "primary" | "secondary") => <Button key="night" variant={variant} style={HALF} onPress={() => router.push(`/plan/${plan.id}/directions` as never)} testID="open-night">Open the night</Button>;
  const canVote = pitchCount > 0 && !inJoinAndPitch(plan);
  const bottom = open ? (
    <View style={PAIR}>
      {/* The one filled button is what the plan needs now: a place to vote on, then the vote (F23). */}
      <Button variant={canVote ? "secondary" : "primary"} style={HALF} icon="plus" iconWeight="bold" onPress={() => router.push(`/plan/${plan.id}/pitch` as never)} testID="go-pitch">Pitch</Button>
      <Button variant={canVote ? "primary" : "secondary"} style={HALF} disabled={pitchCount === 0} onPress={() => router.push(`/plan/${plan.id}/vote` as never)} testID="go-huddle">
        {inJoinAndPitch(plan) ? "See the places" : "Vote"}
      </Button>
    </View>
  ) : decided ? (
    <View style={PAIR}>
      {/* While the night is on the filled button opens it: who is here, "I'm home safe", the way home. */}
      {stillOut(stage) ? night("primary") : null}
      {askOpen
        ? <Button variant={stillOut(stage) ? "secondary" : "primary"} style={HALF} onPress={() => router.push(`/plan/${plan.id}/booking` as never)} testID="go-booking">See the booking</Button>
        : <Button variant={stillOut(stage) ? "secondary" : "primary"} style={HALF} onPress={() => router.push(`/plan/${plan.id}/result` as never)} testID="go-result">{plan.status === "booked" ? "See the booking" : "See what won"}</Button>}
      {stage === "day" || stage === "over" ? night("secondary") : null}
    </View>
  ) : undefined;
  // What went wrong has one place, above the buttons, so nothing on the page is pushed about (M9-04).
  const said = !!err || q.queued > 0;
  const bar = bottom || said ? (
    <View style={{ gap: 8 }}>
      <QueueNotice q={q} />
      {err ? <Notice tone="error">{err}</Notice> : null}
      {bottom ? <Swap k={open ? "open" : "decided"}>{bottom}</Swap> : null}
    </View>
  ) : undefined;

  return (
    <Screen testID="plan-home" bottom={bar} tilly={contextFor("plan", { name: planTitle(plan), id: plan.id })}>
      <PlanHeader title={planTitle(plan)} sub={sub} shared={plan.id} tag onBack={back} right={open && plan.deadline ? <Countdown to={new Date(plan.deadline)} /> : null} />
      <NoteLine q={q} />
      <StatusSteps steps={steps} />
      {/* What the plan's state says sits together and fades in when that state changes (M6-06). */}
      <Swap k={`${plan.status}:${undo}`}>
      {closed ? <View style={{ marginTop: 14 }} testID="place-closed"><Notice tone="warning">{closed}</Notice></View> : null}
      {cancelled && undo && comeBack ? (
        <View style={{ marginTop: 14, flexDirection: "row", alignItems: "center", gap: 8 }} testID="undo-call-off">
          <View style={{ flex: 1 }}><Notice tone="warning">You called the plan off. Everyone in it was told.</Notice></View>
          <Button variant="ghost" size="sm" loading={restoring} onPress={() => void bringBack()} testID="undo">Undo</Button>
        </View>
      ) : cancelled ? (
        <View style={{ marginTop: 14 }}><Notice tone="warning">{iOrganise ? "You called this plan off." : "The organiser called this plan off."}</Notice></View>
      ) : null}
      {venue.map((words) => (
        <View key={words} style={{ marginTop: 12 }} testID="venue-words">
          <Notice tone="warning">{`Plansy has not told the venue. Send them this, or say it on a call: "${words}"`}</Notice>
          <Button variant="secondary" size="sm" icon="share-fat" onPress={() => void Share.share({ message: words })}>Send these words</Button>
        </View>
      ))}
      {cancelled && comeBack && !undo ? (
        <View style={{ marginTop: 12 }} testID="bring-back-card">
          <Card flat style={{ padding: 14, gap: 10 }}>
            <Text variant="label">Called it off by mistake?</Text>
            <Text variant="caption" color="muted">Bring it back before it starts. Places, votes and people stay as they were, and everyone is told it's back on. A cancelled booking stays cancelled.</Text>
            <Button full loading={restoring} onPress={() => void bringBack()} testID="bring-back">Bring it back</Button>
          </Card>
        </View>
      ) : null}
      {backOn && !cancelled ? (
        <View style={{ marginTop: 14 }} testID="back-on">
          {backOn.bookingStaysCancelled
            ? <Notice tone="warning">It's back on, decided but not booked. The venue booking stays cancelled: book again if you still want the table.</Notice>
            : <Notice tone="success">It's back on. Everyone in the plan was told.</Notice>}
        </View>
      ) : null}
      {alone || unheard ? (
        <View style={{ marginTop: 14 }} testID="alone-hint">
          <Notice tone="plain">{alone ? "It's just you so far. Pitch a place, then lock it. Or invite friends to pitch and vote." : "Nobody has answered yet. Pitch a place, then lock it."}</Notice>
        </View>
      ) : null}
      </Swap>
      <PinnedNote q={q} d={d} organiserName={organiser ? nameOf(organiser) : null} />
      {allGone ? <View style={{ marginTop: 14 }} testID="all-gone"><Notice tone="plain">{allGone}</Notice></View> : null}
      {plan.status === "expired" ? <View style={{ marginTop: 14 }}><Notice tone="warning">This plan ended without a decision.</Notice></View> : null}
      {joined ? <NotifyAsk surface="plan_join" /> : null}

      {open && day && plan.proposedWindow ? (
        <>
          <Text variant="title-3" heading style={{ marginTop: 18 }} testID="time-question">{agreed ? "The time is set" : openingMessage(plan.occasion, day, window)}</Text>
          <TimeAnswer q={q} d={d} agreed={agreed} setAgreeing={setAgreeing} />
        </>
      ) : null}

      <SectionLabel>{past ? "Who was in" : "Who's coming"}</SectionLabel>
      <Pressable role="button" aria-label={past ? `Who was in: ${comingLine}` : `Who's coming: ${comingLine}, ${invited} invited. Invite more`} onPress={() => router.push(`/plan/${plan.id}/members` as never)} testID="who">
        <Card flat style={{ padding: 14, flexDirection: "row", alignItems: "center", gap: 12 }}>
          <AvatarStack people={[...plan.members.filter((m) => m.joinApproved && (m.state === "in" || m.state === "maybe")).map(nameOf), ...comingGuests(coming)].map((name) => ({ name }))} size={30} max={5} />
          <View style={{ flex: 1 }}>
            <Text variant="label">{`${comingLine}${invited && !past ? ` · ${invited} invited` : ""}`}</Text>
            <Text variant="caption" color="muted">{open ? "Invite more or see answers" : past ? "See who was in" : "See who's coming"}</Text>
          </View>
          <Icon name="caret-right" size={18} color={c["text-muted"]} />
        </Card>
      </Pressable>

      {open ? <NeedsCard planId={plan.id} /> : null}

      <SectionLabel>Chat</SectionLabel>
      <Chat q={q} d={d} />

      {past ? null : <CantMakeIt plan={plan} onChanged={() => void q.refresh()} />}
      {iOrganise && (open || (decided && plan.status !== "happened")) ? (
        <Pressable role="button" feedback="dim" haptic="warning" onPress={() => setCancelOpen(true)} style={{ minHeight: 44, alignItems: "center", justifyContent: "center" }} testID="call-off">
          <Text variant="label" color="error">Call the plan off</Text>
        </Pressable>
      ) : null}
      <Sheet open={cancelOpen} title="Call the plan off?" onClose={() => setCancelOpen(false)}>
        <View style={{ gap: 12 }}>
          <Text variant="body" color="text-2">{`Everyone in the plan is told.${open ? " Pitches and votes stop." : " A table you saved is cancelled, and we give you the words for the venue."} You can undo it for a few seconds, or bring it back later, before it starts.`}</Text>
          <Button variant="danger" full onPress={() => void cancel()} testID="call-off-confirm">Call it off</Button>
          <Button variant="ghost" full onPress={() => setCancelOpen(false)}>Keep the plan</Button>
        </View>
      </Sheet>
    </Screen>
  );
}

type Window = NonNullable<PlanBundle["plan"]["agreedWindow"]>;

const sameTime = (a: Window, b: Window) => Date.parse(a.start) === Date.parse(b.start) && Date.parse(a.end) === Date.parse(b.end);
/** Whether the plan has this time answer from me. Nothing when the answers could not be read. */
const holdsAnswer = (b: PlanBundle, me: string | null, answer: string, ranges: Window[]) => {
  if (!b.availability) return undefined;
  const mine = b.availability.answers.find((x) => x.userId === me);
  return mine?.answer === answer && (answer !== "other_time" || (mine.ranges.length === ranges.length && ranges.every((r, i) => sameTime(r, mine.ranges[i]!))));
};

/** Works for me / another time / can't make it (screen 24), and the overlap the organiser confirms. */
function TimeAnswer({ q, d, agreed, setAgreeing }: { q: UsePlan; d: PlanBundle; agreed: Window | null; setAgreeing: (w: Window | null) => void }) {
  const api = useApi();
  const analytics = useAnalytics();
  const plan = d.plan;
  const day = plan.planDate!;
  const proposed = plan.proposedWindow!;
  const s = sliderFor(plan.occasion);
  const min = Math.min(s.min, windowMinutes(proposed, day)[0]);
  const max = Math.max(s.max, windowMinutes(proposed, day)[1]);
  const mine = d.availability?.answers.find((a) => a.userId === q.myId) ?? null;
  const [otherOpen, setOtherOpen] = useState(false);
  const [range, setRange] = useState<[number, number]>(() => (mine?.ranges[0] ? windowMinutes(mine.ranges[0], day) : windowMinutes(proposed, day)));
  // My answer as tapped, shown until the server has spoken (M8-04).
  const [tapped, setTapped] = useState<"works" | "other_time" | "cant" | null>(null);
  const [confirming, setConfirming] = useState(false);
  // The server has not answered the last time answer, or the confirm, yet.
  const [waiting, setWaiting] = useState<{ time?: boolean; confirm?: boolean }>({});
  const why = useReasons();
  const play = useHaptics();
  // This block leaves the page when the plan closes; a reason that comes with that is kept instead.
  const here = (b: PlanBundle) => isOpen(b.plan.status);
  // Answers go in the order they were tapped; only the last one clears what is shown.
  const sending = useRef<Promise<unknown> | undefined>(undefined);
  const taps = useRef(0);
  const hist = useMemo(() => histogram(d.availability, proposed, day, min, max), [d.availability, proposed, day, min, max]);
  const best = bestOption(d.availability);
  const iOrganise = plan.myRole === "organiser";

  const answer = (a: "works" | "other_time" | "cant") => {
    const n = ++taps.current;
    setTapped(a);
    setWaiting((w) => ({ ...w, time: true }));
    setOtherOpen(false);
    why.clear();
    // plan/25: on an "I decide" plan, the version on screen goes with the answer.
    const rev = plan.loop?.iDecide?.rev;
    const ranges = [{ start: isoAt(day, range[0]), end: isoAt(day, range[1]) }];
    const before = sending.current;
    const newest = () => n === taps.current;
    const send = async () => {
      const r = await q.ask({
        about: "time", lost: "Your time answer wasn't saved.", unsure: "We couldn't check if your time answer was saved.",
        after: before, here, held: (b) => holdsAnswer(b, q.myId, a, a === "other_time" ? ranges : []),
        onHeld: () => why.takeBack("time"), onKnown: (message) => why.say("time", { message, unsure: "Your time answer wasn't saved." }),
      }, () => api.call("putAvailability", {
        params: { planId: plan.id },
        body: { ...(a === "other_time" ? { answer: a, ranges } : { answer: a }), ...(rev === undefined ? {} : { rev }) },
      }));
      if (newest()) setWaiting((w) => ({ ...w, time: false }));
      if (r.ok) {
        analytics.track("availability_answered", { answer: a }, { planId: plan.id });
        // Saved, so it stands also when the read after it fails.
        const saved = r.value?.availability;
        if (saved) q.patch((b) => ({ ...b, availability: { ...(b.availability ?? { options: [] }), answers: [...(b.availability?.answers ?? []).filter((x) => x.userId !== saved.userId), saved] } }));
        // Not waited for here: the next answer goes now.
        void q.settle().then(() => { if (newest()) setTapped(null); });
      } else if (newest()) {
        setTapped(null);
        if (r.here) {
          why.say("time", r);
          play("error");
        }
      }
    };
    sending.current = send();
  };
  const confirm = async () => {
    if (!best || confirming) return;
    setConfirming(true);
    why.clear();
    setAgreeing(best.range);
    setWaiting((w) => ({ ...w, confirm: true }));
    const r = await q.ask({
      about: "confirm", lost: "The time wasn't confirmed.", unsure: "We couldn't check if the time was confirmed.",
      here, held: (b) => !!b.plan.agreedWindow && sameTime(b.plan.agreedWindow, best.range),
      onHeld: () => why.takeBack("confirm"), onKnown: (message) => why.say("confirm", { message, unsure: "The time wasn't confirmed." }),
    }, () => api.call("confirmWindow", { params: { planId: plan.id }, body: best.range }));
    setWaiting((w) => ({ ...w, confirm: false }));
    if (r.ok) {
      const saved = r.value?.plan;
      if (saved) q.patch((b) => ({ ...b, plan: saved }));
      // A read that set out before the answer must not show the question again.
      await q.settle();
    } else if (r.here) {
      why.say("confirm", r);
      play("error");
    }
    setAgreeing(null);
    setConfirming(false);
  };

  const chosen = tapped ?? mine?.answer ?? null;
  return (
    <View style={{ marginTop: 12, gap: 10 }} testID="time-answer">
      <Swap k={agreed ? "agreed" : "asking"}>
      {!agreed ? (
        <View aria-label="Does this time work for you?" style={{ gap: 8 }}>
          <Button variant={chosen === "works" ? "secondary" : "ghost"} full icon="check" label={chosen === "works" ? "Works for me, your answer" : undefined} onPress={() => answer("works")} testID="time-works">Works for me</Button>
          <View style={PAIR}>
            <Button variant={chosen === "other_time" ? "secondary" : "ghost"} size="sm" style={{ ...HALF, paddingHorizontal: 8 }} icon="clock" label={chosen === "other_time" ? "Another time, your answer" : undefined} onPress={() => setOtherOpen(true)} testID="time-other">Another time</Button>
            <Button variant={chosen === "cant" ? "secondary" : "ghost"} size="sm" style={{ ...HALF, paddingHorizontal: 8 }} icon="calendar-x" label={chosen === "cant" ? "Can't make it, your answer" : undefined} onPress={() => answer("cant")} testID="time-cant">Can't make it</Button>
          </View>
        </View>
      ) : (
        <Notice tone="success" icon="check-circle">{`Time agreed: ${windowText(agreed, day)}.`}</Notice>
      )}
      </Swap>
      <StillSending on={!!waiting.time || !!waiting.confirm} />
      {best && !agreed ? (
        <View testID="time-best"><Card flat style={{ padding: 14, gap: 8 }}>
          <Text variant="label">{`${best.most ? "Most of you are free" : "Best time so far:"} ${rangeText(...windowMinutes(best.range, day))}`}</Text>
          <Text variant="caption" color="muted">{[`${best.available} free`, best.notFree ? `${best.notFree} not free then` : "", best.unanswered ? `${best.unanswered} ${best.unanswered === 1 ? "hasn't" : "haven't"} answered` : ""].filter(Boolean).join(" · ")}</Text>
          {iOrganise ? <Button size="sm" variant="secondary" onPress={() => void confirm()} testID="confirm-time">Confirm this time</Button> : null}
        </Card></View>
      ) : null}
      {why.text ? <Notice tone="error">{why.text}</Notice> : null}
      <Sheet open={otherOpen} title="What time works for you?" onClose={() => setOtherOpen(false)}>
        <View style={{ gap: 12 }}>
          <Text variant="title-3" color="primary">{rangeText(range[0], range[1])}</Text>
          <TimeRangeSlider min={min} max={max} value={range} onChange={setRange} histogram={hist} label="Times that work for me" />
          <Text variant="caption" color="muted">The bars show when the crew is free so far.</Text>
          <Button full onPress={() => answer("other_time")} testID="time-other-save">Suggest this time</Button>
        </View>
      </Sheet>
    </View>
  );
}

/** Private needs (screen 25). Only the owner reads them; the shared screens show only the effect. */
function NeedsCard({ planId }: { planId: string }) {
  const api = useApi();
  const [open, setOpen] = useState(false);
  const [needs, setNeeds] = useState<Needs | null | undefined>(undefined);
  const [loadErr, setLoadErr] = useState<string | null>(null);
  useEffect(() => {
    if (!open) return;
    let stale = false;
    // On a failed read, no empty form: saving it would wipe what was saved before.
    api.call("getNeeds", { params: { planId } }).then((r) => { if (!stale) setNeeds(r.needs); }).catch((e) => { if (!stale) setLoadErr(messageFor(e)); });
    return () => { stale = true; };
  }, [api, planId, open]);
  // The form copies what it is given once, so drop the last read before showing the sheet again.
  const show = () => {
    setNeeds(undefined);
    setLoadErr(null);
    setOpen(true);
  };
  return (
    <>
      <SectionLabel>Just for you</SectionLabel>
      <Row left={<IconTile icon="eyes" tone="plain" />} title="Your private needs" detail="Your budget and what's not for tonight. Only you see these." onPress={show} testID="needs" right={<Icon name="caret-right" size={18} />} />
      <Sheet open={open} title="Just for you" onClose={() => setOpen(false)}>
        {loadErr ? <Notice tone="error">{loadErr}</Notice> : needs === undefined ? <FieldsSkeleton label="Loading your needs" testID="needs-skeleton" /> : <Appear><NeedsForm planId={planId} initial={needs} onDone={() => setOpen(false)} /></Appear>}
      </Sheet>
    </>
  );
}

function NeedsForm({ planId, initial, onDone }: { planId: string; initial: Needs | null; onDone: () => void }) {
  const api = useApi();
  const [cap, setCap] = useState<number | null>(initial?.budgetCapMinor ?? null);
  const [items, setItems] = useState<string[]>(initial?.notTonight ?? []);
  const [own, setOwn] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const toggle = (t: string) => setItems((xs) => (xs.includes(t) ? xs.filter((x) => x !== t) : [...xs, t].slice(0, 20)));

  const save = async () => {
    setBusy(true);
    setErr(null);
    try {
      const extra = own.trim() ? [own.trim().slice(0, 40)] : [];
      // The contract takes at most 20.
      const notTonight = [...new Set([...items, ...extra])].slice(0, 20);
      await api.call("putNeeds", { params: { planId }, body: { budgetCapMinor: cap, currency: cap === null ? null : "KES", notTonight } });
      onDone();
    } catch (e) {
      setErr(messageFor(e));
    } finally {
      setBusy(false);
    }
  };
  const clear = async () => {
    setBusy(true);
    try {
      await api.call("deleteNeeds", { params: { planId } });
      onDone();
    } catch (e) {
      setErr(messageFor(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={{ gap: 12 }} testID="needs-form">
      <Notice tone="dusk" icon="eyes">Nobody else sees these. The crew only sees "Some places were hidden to fit everyone".</Notice>
      <Text variant="label">Most I'll spend a head</Text>
      <ChipRow label="Budget cap">
        <Chip size="sm" selected={cap === null} onPress={() => setCap(null)}>No cap</Chip>
        {BUDGET_CAPS.map((b) => (
          <Chip key={b} size="sm" selected={cap === b * 100} onPress={() => setCap(b * 100)}>{money(b * 100)!}</Chip>
        ))}
      </ChipRow>
      <Text variant="label">Not tonight</Text>
      <ChipRow label="Not tonight">
        {[...new Set([...NOT_TONIGHT, ...items])].map((t) => (
          <Chip key={t} size="sm" selected={items.includes(t)} onPress={() => toggle(t)}>{t}</Chip>
        ))}
      </ChipRow>
      <TextField label="Something else" value={own} onChangeText={setOwn} placeholder="No karaoke" maxLength={40} />
      {err ? <Notice tone="error">{err}</Notice> : null}
      <Button full loading={busy} onPress={() => void save()} testID="needs-save">Save for this plan</Button>
      {initial ? <Button variant="ghost" full onPress={() => void clear()}>Clear mine</Button> : null}
    </View>
  );
}

function Chat({ q, d }: { q: UsePlan; d: PlanBundle }) {
  const api = useApi();
  const [msgs, setMsgs] = useState<PlanMessage[] | null>(null);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const planId = d.plan.id;
  const names = useMemo(() => new Map(d.plan.members.map((m) => [m.userId, nameOf(m)])), [d.plan.members]);
  const load = useCallback(() => {
    api.call("listMessages", { params: { planId }, query: { limit: 30 } }).then((r) => setMsgs(r.messages.slice().reverse())).catch(() => setMsgs((m) => m ?? []));
  }, [api, planId]);
  useEffect(load, [load, d.at]);
  const send = async () => {
    const body = text.trim();
    if (!body) return;
    setBusy(true);
    setErr(null);
    try {
      const r = await api.call("postMessage", { params: { planId }, body: { body } });
      setMsgs((m) => [...(m ?? []), r.message]);
      setText("");
    } catch (e) {
      setErr(messageFor(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <View style={{ gap: 10 }} testID="chat">
      {msgs === null ? <ChatSkeleton /> : null}
      {msgs && msgs.length === 0 ? <Text variant="caption" color="muted">No messages yet. Say hi to the crew.</Text> : null}
      {(msgs ?? []).map((m) =>
        m.authorKind === "user" && m.authorId === q.myId ? (
          <MyBubble key={m.id}>{m.body ?? ""}</MyBubble>
        ) : m.authorKind === "user" ? (
          <View key={m.id} style={{ gap: 2 }}>
            <Text variant="caption" color="muted">{names.get(m.authorId ?? "") ?? "Someone who left"}</Text>
            <Card flat style={{ padding: 12, alignSelf: "flex-start", maxWidth: "85%" }}><Text variant="body">{m.body ?? ""}</Text></Card>
          </View>
        ) : m.authorKind === "tilly" ? (
          <TillyBubble key={m.id}>{m.body ?? ""}</TillyBubble>
        ) : (
          <Text key={m.id} variant="caption" color="muted" style={{ textAlign: "center", paddingHorizontal: 12 }}>{m.body ?? ""}</Text>
        ),
      )}
      {isOpen(d.plan.status) || isDecided(d.plan.status) ? (
        <View style={{ flexDirection: "row", gap: 8, alignItems: "flex-end" }}>
          <View style={{ flex: 1 }}>
            <TextField label="Message the crew" hideLabel value={text} onChangeText={setText} placeholder="Message the crew" maxLength={2000} onSubmitEditing={() => void send()} testID="chat-input" />
          </View>
          <Button size="sm" variant="secondary" disabled={!text.trim()} loading={busy} onPress={() => void send()} testID="chat-send">Send</Button>
        </View>
      ) : null}
      {err ? <Notice tone="error">{err}</Notice> : null}
    </View>
  );
}
