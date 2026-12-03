/**
 * The group loop on Plan home (plan/12 5.3): who's waiting on whom, your say counted, what changed, the
 * head count line, Simple mode's one-tap options, the plan card for the state the plan is in (every row
 * of section 4 that reaches the phone), the hold sheet, and the night's follow-ups.
 * Only actions this phone can really do are shown; the rest stay hidden until their route exists.
 */
import { Button, Card, Notice, Text } from "@tonightly/ui-native";
import { useRouter } from "expo-router";
import { useEffect, useMemo, useState } from "react";
import { View } from "react-native";
import { messageFor } from "@/src/shell/api";
import { useApi } from "@/src/shell/Shell";
import { useDesk, useBookingView } from "../data/deskPort";
import type { UsePlan, PlanBundle } from "../data/usePlan";
import { cardsFor, type ActionKey, type CardState } from "../logic/cards";
import { changeLine, clockAt, COPY, HOLD_SHEET, headCountLine, holdRef, noVoteLine, waitingLine, yourSayLine, type HoldFacts } from "../logic/copy";
import { firstChange, headCountOf, holdOffer, isRsvp, isSimple, joinedHere, leader, silentMembers, snapshotOf, standings, type Snapshot, MIN } from "../logic/loop";
import { isOpen, statusBadge } from "../logic/rules";
import { windowText } from "../logic/time";
import { HoldSheet, JustPickSheet, PlanCard } from "../ui/cards";
import { SectionLabel, Stepper } from "../ui/parts";

const seen = new Map<string, Snapshot>();

function useNow(everyMs = 30_000): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), everyMs);
    return () => clearInterval(t);
  }, [everyMs]);
  return now;
}

export function LoopSection({ q, d }: { q: UsePlan; d: PlanBundle }) {
  const api = useApi();
  const router = useRouter();
  const desk = useDesk();
  const plan = d.plan;
  const loop = plan.loop ?? null;
  const now = useNow();
  const booking = useBookingView(plan.id);
  const iOrganise = plan.myRole === "organiser";
  const open = isOpen(plan.status);
  const simple = isSimple(plan);
  const pitches = d.pitches;
  const stand = useMemo(() => standings(pitches, d.totals), [pitches, d.totals]);
  const lead = leader(pitches, d.totals);
  const winner = loop?.decidedPitchId ? pitches.find((p) => p.id === loop.decidedPitchId) ?? null : null;
  const venue = winner?.target?.name ?? lead?.pitch.target?.name ?? null;
  const organiser = plan.members.find((m) => m.role === "organiser")?.firstName ?? null;
  const [change, setChange] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState<ActionKey | null>(null);
  const [holdOpen, setHoldOpen] = useState(false);
  const [holdBusy, setHoldBusy] = useState(false);
  const [pickFor, setPickFor] = useState<string | null>(null);
  const [moreOpen, setMoreOpen] = useState(false);
  const [cancelAsk, setCancelAsk] = useState(false);
  const [headOpen, setHeadOpen] = useState(false);
  const [dismissed, setDismissed] = useState<Set<string>>(new Set());
  const [answeredWent, setAnsweredWent] = useState<null | "went" | "no">(null);
  const key = `${q.myId}:${plan.id}`;

  // If this person already answered "Did you go?" (on this phone or another), the card does not come back.
  const nightOpen = ["locked", "booking", "booked"].includes(plan.status);
  useEffect(() => {
    if (!nightOpen) return;
    let live = true;
    api.call("getNight", { params: { planId: plan.id } }).then((v) => { if (live && v.me.went !== null) setAnsweredWent(v.me.went ? "went" : "no"); }, () => undefined);
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [plan.id, nightOpen]);

  // What changed since this phone last looked.
  useEffect(() => {
    const next = snapshotOf({ plan, pitches, totals: d.totals });
    const ch = firstChange(seen.get(key) ?? null, next);
    seen.set(key, next);
    if (!ch) return;
    const to = ch.kind === "status" ? statusBadge(plan.status).text.toLowerCase()
      : ch.kind === "winner" ? pitches.find((p) => p.id === next.winner)?.target?.name ?? null
      : ch.kind === "time" ? (plan.agreedWindow ?? plan.proposedWindow) && plan.planDate ? windowText((plan.agreedWindow ?? plan.proposedWindow)!, plan.planDate) : null
      : ch.kind === "place_added" ? pitches.filter((p) => p.status === "active").slice(-1)[0]?.target?.name ?? null
      : ch.kind === "head_count" ? String(next.head) : null;
    const t = setTimeout(() => setChange(changeLine({ kind: ch.kind, to })), 0);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [d.at]);

  const offer = holdOffer({ plan, now, hasBooking: !!booking && !["released", "declined", "cancelled_by_user", "withdrawn"].includes(booking.state) });
  const iAnswered = d.votes.size > 0 || plan.myState === "in" || plan.myState === "out";
  const silent = silentMembers(plan).map((m) => m.firstName ?? "Someone");
  const statusKind = open ? "open" : plan.status === "locked" ? "locked" : plan.status === "booking" ? "booking" : plan.status === "booked" ? "booked" : "over";
  const cards = cardsFor({
    plan, now, iOrganise, me: { state: plan.myState }, pitches, totals: d.totals, result: d.result, availability: d.availability, booking: booking ?? null,
    venue, walkIns: stand.slice(1, 3).map((s) => s.pitch.target?.name ?? "").filter(Boolean), answeredWent: answeredWent !== null,
  }).filter((c) => !dismissed.has(c.kind));

  const can = new Set<ActionKey>(["lock_leader", "just_pick", "book", "next_place", "self_route", "walk_ins", "call_script", "take_over", "im_in", "keep_table", "go_anyway", "went", "didnt_go", "leave_take", "same_again", "set_head_count"]);
  if (!booking) can.add("cancel");
  if (booking?.state === "held" && desk.available) can.add("stop_hold");
  if (booking && desk.available && booking.state === "handed_off") ["yes", "no"].forEach((a) => can.add(a as ActionKey));

  const lock = async () => {
    await api.call("lockPlan", { params: { planId: plan.id } });
    router.replace(`/plan/${plan.id}/result?deciding=1` as never);
  };
  const run = async (a: ActionKey, card: CardState) => {
    setErr(null);
    setBusy(a);
    try {
      switch (a) {
        case "lock_leader": await q.flush(); await lock(); break;
        case "just_pick": setPickFor(lead?.pitch.id ?? stand[0]?.pitch.id ?? null); break;
        case "book": router.push(`/plan/${plan.id}/booking` as never); break;
        case "next_place": router.push(`/plan/${plan.id}/result` as never); break;
        case "self_route": case "walk_ins": case "call_script": router.push(`/plan/${plan.id}/booking?self=1` as never); break;
        case "take_over": await desk.stopHold(plan.id).catch(() => null); router.push(`/plan/${plan.id}/booking?self=1` as never); break;
        case "im_in": await api.call("setMyState", { params: { planId: plan.id }, body: { state: "in" } }); await q.refresh(); break;
        case "cancel": setCancelAsk(true); break;
        case "stop_hold": await desk.stopHold(plan.id); break;
        case "keep_table": case "go_anyway": setDismissed((s) => new Set(s).add(card.kind)); break;
        case "yes": case "no": await desk.answer(plan.id, a); break;
        case "went": case "didnt_go": {
          // The night route records the answer (and the plan becomes "happened" on a yes); "No" is stored and never counted against anyone.
          await api.call("nightWent", { params: { planId: plan.id }, body: { went: a === "went" } });
          setAnsweredWent(a === "went" ? "went" : "no");
          if (a === "went") await q.refresh();
          break;
        }
        case "leave_take": router.push(`/plan/${plan.id}/take` as never); break;
        case "same_again": router.push(`/crew/${plan.crewId ?? "pick"}/new-plan?again=${plan.id}` as never); break;
        case "set_head_count": setHeadOpen(true); break;
        default: break;
      }
    } catch (e) {
      setErr(messageFor(e));
    } finally {
      setBusy(null);
    }
  };

  const justPick = async (pitchId: string) => {
    setBusy("just_pick");
    try {
      await q.flush();
      await api.call("updatePlan", { params: { planId: plan.id }, body: { lock: { pitchId, how: "pick" } } });
      setPickFor(null);
      router.replace(`/plan/${plan.id}/result?deciding=1` as never);
    } catch (e) {
      setErr(messageFor(e));
      setPickFor(null);
    } finally {
      setBusy(null);
    }
  };
  const openVote = async () => {
    try {
      const r = await api.call("updatePlan", { params: { planId: plan.id }, body: { mode: "open" } });
      q.patch((b) => ({ ...b, plan: r.plan }));
      setMoreOpen(false);
    } catch (e) {
      setErr(messageFor(e));
      setMoreOpen(false);
    }
  };
  const callOff = async () => {
    try {
      const r = await api.call("cancelPlan", { params: { planId: plan.id } });
      q.patch((b) => ({ ...b, plan: r.plan }));
      setCancelAsk(false);
    } catch (e) {
      setErr(messageFor(e));
      setCancelAsk(false);
    }
  };
  const setHead = async (n: number | null) => {
    try {
      const r = await api.call("updatePlan", { params: { planId: plan.id }, body: { headCount: n } });
      q.patch((b) => ({ ...b, plan: r.plan }));
    } catch (e) {
      setErr(messageFor(e));
    }
  };
  const pick = async (pitchId: string) => {
    setErr(null);
    const mine = d.votes.get(pitchId) === "in";
    // One pick: choosing another place first takes the earlier pick back.
    if (!mine) for (const [id, v] of d.votes) if (id !== pitchId && v === "in") await q.vote(id, null);
    const r = await q.vote(pitchId, mine ? null : "in");
    if (!r.ok) setErr(r.message);
  };

  // The hold sheet.
  const holdFacts: HoldFacts | null = offer.ok && lead?.pitch.target ? {
    venue: lead.pitch.target.name, slot: offer.table, headCount: headCountOf(plan), confirmBy: offer.confirmBy, name: organiser ?? "the organiser",
    ref: holdRef(plan.id), laterBy: offer.confirmBy + 30 * MIN,
  } : null;
  const askHold = async () => {
    if (!holdFacts || !lead?.pitch.placeId) return;
    setHoldBusy(true);
    setErr(null);
    try {
      await desk.askHold(plan.id, { placeId: lead.pitch.placeId, venue: holdFacts.venue, slot: new Date(holdFacts.slot).toISOString(), partySize: holdFacts.headCount });
      setHoldOpen(false);
    } catch (e) {
      setErr(messageFor(e));
    } finally {
      setHoldBusy(false);
    }
  };

  const joined = joinedHere(plan.members);
  const total = headCountOf(plan);
  const myVoted = [...d.votes.values()].some((v) => v === "in");
  const cutoffText = loop?.cutoff ? clockAt(Date.parse(loop.cutoff)) : null;

  return (
    <View style={{ marginTop: 14, gap: 10 }} testID="loop-section">
      <Text variant="label" testID="waiting-line">
        {waitingLine({ status: statusKind, iOrganise, iAnswered, silentNames: silent, organiser, venue: booking?.venue ?? venue })}
      </Text>
      {change ? <Notice tone="plain" icon="info" >{`What changed: ${change}`}</Notice> : null}
      {open && cutoffText && lead && !isRsvp(plan) ? <Text variant="caption" color="muted" testID="no-vote-line">{noVoteLine({ leader: lead.pitch.target?.name ?? null, cutoff: cutoffText, organiser, simple })}</Text> : null}
      <Text variant="caption" color="muted" testID="head-count-line">{headCountLine({ total, joined, organiser, booked: plan.status === "booked" })}</Text>
      {iOrganise && open ? <Button size="sm" variant="ghost" onPress={() => setHeadOpen(true)} testID="head-count-set">Set the head count</Button> : null}

      {simple && open && !isRsvp(plan) && stand.length > 0 ? (
        <View style={{ gap: 8 }} testID="simple-options">
          <SectionLabel>Which one works for you?</SectionLabel>
          {stand.map((s) => {
            const name = s.pitch.target?.name ?? "No longer listed";
            const mine = d.votes.get(s.pitch.id) === "in";
            return (
              <View key={s.pitch.id} style={{ gap: 4 }}>
                <Button full variant={mine ? "primary" : "secondary"} icon={mine ? "check-circle" : undefined} onPress={() => void pick(s.pitch.id)} testID={`pick-${s.pitch.id}`}>{mine ? `You picked ${name}` : COPY.imIn(name)}</Button>
                {(myVoted || iOrganise) ? <Text variant="caption" color="muted">{s.picks === 1 ? "1 pick" : `${s.picks} picks`}</Text> : null}
                {iOrganise ? <Button size="sm" variant="ghost" onPress={() => setPickFor(s.pitch.id)} testID={`just-pick-${s.pitch.id}`}>{COPY.justPick}</Button> : null}
              </View>
            );
          })}
          {myVoted ? <Text variant="caption" color="text-2" testID="your-say">{yourSayLine({ place: venue, picks: lead?.picks ?? 0, people: Math.max(total, 1), leading: lead?.pitch.target?.name ?? null, simple: true })}</Text> : null}
          {iOrganise ? <Button size="sm" variant="ghost" onPress={() => setMoreOpen(true)} testID="open-vote">{COPY.moreOptions}</Button> : null}
        </View>
      ) : null}

      {cards.map((c) => (
        <PlanCard key={c.kind} card={c} can={can} busy={busy} onAction={(a) => void run(a, c)} />
      ))}
      {err ? <Notice tone="error">{err}</Notice> : null}

      {iOrganise && offer.ok && desk.available && holdFacts ? (
        <Card flat style={{ padding: 14, gap: 8 }}>
          <Text variant="caption" color="muted">Want a table before the vote closes?</Text>
          <Button variant="secondary" onPress={() => setHoldOpen(true)} testID="hold-open">{HOLD_SHEET.button}</Button>
        </Card>
      ) : null}
      {iOrganise && !offer.ok && (offer.why === "outside_hours" || offer.why === "too_late" || offer.why === "too_close") ? <Text variant="caption" color="muted" testID="hold-why">{(offer.why === "too_late" ? HOLD_SHEET.why.tooLate : offer.why === "too_close" ? HOLD_SHEET.why.tooClose : HOLD_SHEET.why.outsideHours)}</Text> : null}

      {holdFacts ? <HoldSheet open={holdOpen} onClose={() => setHoldOpen(false)} facts={holdFacts} onAsk={() => void askHold()} busy={holdBusy} error={err} testMode={desk.testMode} /> : null}
      <JustPickSheet open={!!pickFor} onClose={() => setPickFor(null)} leader={lead?.pitch.target?.name ?? null} leaderIn={lead?.picks ?? 0} pick={pitches.find((p) => p.id === pickFor)?.target?.name ?? "this place"} busy={busy === "just_pick"} onConfirm={() => pickFor && void justPick(pickFor)} />
      {moreOpen ? (
        <View testID="open-vote-confirm"><Card flat style={{ padding: 14, gap: 8 }}>
          <Text variant="body">{COPY.moreOptionsHint} This can't be undone.</Text>
          <Button onPress={() => void openVote()} testID="open-vote-yes">Open the vote</Button>
          <Button variant="ghost" onPress={() => setMoreOpen(false)}>Not now</Button>
        </Card></View>
      ) : null}
      {cancelAsk ? (
        <View testID="call-off-ask"><Card flat style={{ padding: 14, gap: 8 }}>
          <Text variant="body">Everyone in the plan is told. This can't be undone.</Text>
          <Button variant="danger" onPress={() => void callOff()} testID="call-off-yes">Call it off</Button>
          <Button variant="ghost" onPress={() => setCancelAsk(false)}>Keep the plan</Button>
        </Card></View>
      ) : null}
      {headOpen ? (
        <View testID="head-count-sheet"><Card flat style={{ padding: 14, gap: 8 }}>
          <Text variant="label">How many are coming?</Text>
          <Stepper value={total} min={1} max={40} onChange={(n) => void setHead(n)} noun="person" testID="head-count" />
          <Button variant="ghost" onPress={() => { void setHead(null); setHeadOpen(false); }}>Count everyone who is in</Button>
          <Button onPress={() => setHeadOpen(false)}>Done</Button>
        </Card></View>
      ) : null}
    </View>
  );
}
