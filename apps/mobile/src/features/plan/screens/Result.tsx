/**
 * The deciding moment (screen 29) and It's on (screen 30): the winner, the top reasons in words, the
 * time, runners-up (folded), booking status, and "Can't make it". No vote buttons here (2020 notes).
 */
import { comingGuests, comingOf, eventOffHeadline, eventStatusWord, isMadeUpVenueName, MADE_UP_VENUE, tableSizeOf, placeShutHeadline, placeShutNotice } from "@tonightly/contracts";
import { AvatarStack, Card, GradientFill, Icon, IconButton, Illustration, Mark, Notice, Text, TillyBubble, tokens, useTheme } from "@tonightly/ui-native";
import { Button } from "../ui/Button";
import { Pressable, useHaptics } from "@tonightly/ui-native/v2";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Linking, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { ScrollView } from "react-native";
import { messageFor } from "@/src/shell/api";
import { useApi, useSession } from "@/src/shell/Shell";
import { Settle } from "@/src/ui";
import { Appear } from "@/src/ui/motion";
import { BookingSheetHost, openBookingSheet, type BookingItem } from "../booking";
import { Reach } from "../booking/Reach";
import { bookingWay, noFormLine, ORGANISER_BOOKS } from "../booking/takes";
import { useBookingWords, useTillyAsks } from "../booking/words";
import { artFor, pitchMeta } from "../logic/huddle";
import { loopResultOf } from "../logic/flow";
import { isDecided, isOpen, tallyText } from "../logic/rules";
import { dayText, deadlineUntil, windowText } from "../logic/time";
import type { Pitch, Place, Result } from "../logic/types";
import { usePlan, type PlanBundle, type UsePlan } from "../data/usePlan";
import { useBooking } from "../data/bookingPort";
import { currentBooking, planMovedOn } from "../data/booking";
import { useSavedNight } from "../data/useSavedNight";
import { useNightStage } from "../data/useNightStage";
import { isPast, stillOut } from "../../night/logic/stage";
import { ResultSkeleton } from "../ui/skeletons";
import { everyoneWhoVoted } from "../ui/deck";
import { CantMakeIt, NoteLine, PlanFrame, SECTION, nameOf, useBack } from "../ui/parts";

export function PlanResultScreen() {
  const { planId, deciding } = useLocalSearchParams<{ planId: string; deciding?: string }>();
  const q = usePlan(planId);
  const router = useRouter();
  const night = useSavedNight(q, planId);
  const way = (variant: "primary" | "white") => (night ? <Button variant={variant} full onPress={() => router.push(`/plan/${planId}/directions` as never)} testID="open-night">Open the night</Button> : undefined);
  return (
    <PlanFrame q={q} back={`/plan/${planId}`} title="It's on" testID="plan-result" bottom={way("primary")} page={(close) => <ResultLoading onClose={close} way={way("white")} />}>
      {(d) => <ItsOn q={q} d={d} deciding={deciding === "1"} />}
    </PlanFrame>
  );
}

/** The page while the plan is read: dark from the first drawing, with the way out where it stays (F20). */
function ResultLoading({ onClose, way }: { onClose: () => void; /** The way to a night that is on, from what the phone has. */ way?: ReactNode }) {
  const insets = useSafeAreaInsets();
  return (
    <View style={{ flex: 1 }} testID="plan-result">
      <GradientFill name="night" />
      <View style={{ paddingTop: insets.top + 6, paddingHorizontal: 24 }}>
        <View style={{ flexDirection: "row" }}><IconButton icon="x" label="Close" variant="glass" size={44} onPress={onClose} /></View>
        <ResultSkeleton />
      </View>
      {way ? <View style={{ position: "absolute", left: 24, right: 24, bottom: insets.bottom + 24 }}>{way}</View> : null}
    </View>
  );
}

/** Only while the result is on its way (M8-03): no pulse, no forced wait, and always a way out. */
function Deciding({ onClose, offline }: { onClose: () => void; offline: boolean }) {
  const insets = useSafeAreaInsets();
  const white = { color: "#FFFFFF" };
  return (
    <View style={{ flex: 1, paddingTop: insets.top + 6, paddingHorizontal: 24, paddingBottom: insets.bottom + 24 }}>
      <View style={{ flexDirection: "row" }}>
        <IconButton icon="x" label="Close" variant="glass" size={44} onPress={onClose} />
      </View>
      <View style={{ flex: 1, alignItems: "center", justifyContent: "center", gap: 18 }}>
        <View style={{ alignItems: "center", gap: 18 }} testID="deciding" accessible role="alert" aria-label="Deciding">
          <Mark size={96} dark label={null} />
          <Text variant="title-2" heading color="inherit" style={white}>Deciding…</Text>
          <Text variant="body" color="inherit" style={{ color: "#FFFFFFCC" }}>Counting every vote the same.</Text>
        </View>
        {offline ? <Text variant="caption" color="inherit" style={white} testID="deciding-offline">{"You're offline. The result shows when you're back."}</Text> : null}
      </View>
    </View>
  );
}

function headline(r: Result | null, winner: Pitch | null): { over: string; title: string } {
  if (!r || r.status !== "decided" || !winner) return { over: "The Huddle closed", title: "No winner yet." };
  // The group loop says why with its lock reason; these three are always the organiser's tap.
  const byHost = ["organiser", "organiser_pick", "early_agree", "outside"].includes(r.lockedHow);
  const over = r.lockedHow === "all_voted" ? "Everyone voted" : byHost ? "Locked by the organiser" : r.lockedHow === "extension" ? "Decided after the extra time" : "The Huddle closed";
  return { over, title: "It's on." };
}

function ItsOn({ q, d, deciding }: { q: UsePlan; d: PlanBundle; deciding: boolean }) {
  const api = useApi();
  const router = useRouter();
  const c = useTheme().colors;
  const insets = useSafeAreaInsets();
  const back = useBack(`/plan/${d.plan.id}`);
  const plan = d.plan;
  // From 6am the next morning, or the planned end of a plan that ends in the day, the page speaks of what was.
  const stage = useNightStage(d);
  const on = stillOut(stage);
  const over = isPast(stage);
  // The answer to a tap here, until the plan was read after it (`from`: the first read did not bring a result, a later one may).
  const [tapped, setTapped] = useState<{ result: Result | null; from: number | null } | null>(null);
  const changed = tapped && !(tapped.from !== null && d.result && d.at > tapped.from) ? tapped.result : null;
  // Open again (a quick re-vote after the venue said no): the old result no longer stands. Just
  // after a lock the copy on screen can still say "voting" until the first refresh lands.
  const [mountedAt] = useState(() => Date.now());
  const reopened = isOpen(plan.status) && (!deciding || d.at >= mountedAt);
  const result = reopened ? null : changed ?? d.result;
  const [runners, setRunners] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const stored = useBooking(plan.id);
  // With the booking switch off Tilly asks no venue: offer only "book it myself".
  const tillyBooks = useTillyAsks();
  const words = useBookingWords();
  // Straight from the lock: the deciding words stay only until the result is known.
  const waiting = deciding && !result && !reopened && (isOpen(plan.status) || isDecided(plan.status));
  // The result can lag the lock by a moment: ask again until it's there.
  useEffect(() => {
    if (!waiting && (result || !isDecided(plan.status))) return;
    const t = setInterval(() => void q.refresh(), 2000);
    return () => clearInterval(t);
  }, [waiting, result, plan.status, q]);

  const byId = new Map(d.pitches.map((p) => [p.id, p]));
  const winner = result?.winningPitchId ? byId.get(result.winningPitchId) ?? null : null;
  // A booking that ended before this decision (a re-vote came after it) is not this plan's booking.
  const booking = currentBooking(stored, result?.lockedAt);
  const winScore = result?.scores.find((s) => s.pitchId === result.winningPitchId);
  // A group-loop result carries counts instead of scores.
  const winCount = result?.counts?.find((x) => x.pitchId === result.winningPitchId);
  // The winner's own warnings too: a group-loop result carries no scores to hold them.
  const flags = [...new Set([...(winScore?.flags ?? []), ...(winner?.flags ?? [])])];
  // The address and the way there, as the web shows them. A failed read leaves the card as it was.
  const [loaded, setLoaded] = useState<{ id: string; place: Place | null } | null>(null);
  useEffect(() => {
    if (!winner?.placeId) return;
    const id = winner.placeId;
    let live = true;
    api.call("getPlace", { params: { placeId: id } }).then((x) => live && setLoaded({ id, place: x.place })).catch(() => live && setLoaded((was) => (was?.id === id && was.place ? was : { id, place: null })));
    return () => {
      live = false;
    };
  }, [api, winner?.placeId]);
  const placeRead = !!loaded && loaded.id === winner?.placeId;
  const place = placeRead ? loaded.place : null;
  // Only a place that takes bookings gets a "Book" here; the others say how it is (`takes.ts`).
  const noForm = place ? place.bookingNote ?? noFormLine(place, winner?.target?.name ?? place.name) : null;
  const ownSite = !!place && !place.bookingNote && bookingWay(place.bookingMethod) === "own_site";
  // "Open again" is true only after the organiser opened it again; the plan's own messages say so.
  const [again, setAgain] = useState(false);
  useEffect(() => {
    if (!reopened) return;
    let live = true;
    api.call("listMessages", { params: { planId: plan.id } }).then((x) => live && setAgain(x.messages.some((m) => m.kind === "reopened"))).catch(() => undefined);
    return () => {
      live = false;
    };
  }, [api, plan.id, reopened]);
  const winVotes = winScore?.votes ?? (winCount ? { love: 0, in: winCount.in, maybe: winCount.maybe, pass: winCount.pass } : null);
  const iOrganise = plan.myRole === "organiser";
  const loopRes = loopResultOf(plan);
  const loopRunnerUp = result && !result.runnerUpIds.length ? loopRes?.runnerUp ?? null : null;
  const h = !reopened ? headline(result, winner) : again ? { over: "Voting is open again", title: "Back to the Huddle." } : { over: "The Huddle is open", title: "Still voting." };
  const day = plan.planDate;
  const window = plan.agreedWindow ?? plan.proposedWindow;
  const going = plan.members.filter((m) => m.joinApproved && (m.state === "in" || m.state === "maybe"));
  const coming = comingOf(plan);
  // M7-04: the vote screen often hands over before anyone sees it there.
  const same = winVotes ? winVotes.in + winVotes.love : 0;
  const everyonePicked = result?.status === "decided" && result.lockedHow === "all_voted" && !!winVotes && !winVotes.maybe && !winVotes.pass && same >= 2 && d.totals?.voters === same;
  const eventNews = eventStatusWord(winner?.target?.eventStatus);
  const placeStatus = !winner?.placeId || plan.status === "happened" ? null : winner.target?.placeStatus;
  const host = plan.members.find((m) => m.role === "organiser");
  const closed = placeShutNotice(winner?.target?.name ?? "The place", placeStatus, iOrganise ? undefined : host ? nameOf(host) : "the organiser");
  const offTitle = eventOffHeadline(winner?.target?.eventStatus) ?? placeShutHeadline(placeStatus);

  const act = async (what: "confirm" | "other" | "reopen") => {
    setBusy(what);
    setErr(null);
    try {
      let answer: Result | null = null;
      if (what === "confirm") answer = (await api.call("confirmResult", { params: { planId: plan.id } })).result;
      else if (what === "other") answer = (await api.call("pickOtherWinner", { params: { planId: plan.id } })).result;
      else {
        await api.call("reopenPlan", { params: { planId: plan.id }, body: {} });
        await q.refresh();
        router.replace(`/plan/${plan.id}` as never);
        return;
      }
      // The plan's own copy has it now, and any later change too: this answer must not stay over that.
      setTapped({ result: answer, from: null });
      const read = await q.refresh();
      setTapped(read?.result ? null : { result: answer, from: Date.now() });
    } catch (e) {
      setErr(messageFor(e));
    } finally {
      setBusy(null);
    }
  };

  const bookingLine = over ? (booking?.state === "confirmed" || (!booking && plan.status === "booked") ? "You had a table." : null) : booking
    ? planMovedOn(booking) && booking.state !== "confirmed" ? "Nothing is booked. An earlier request is still open." : booking.state === "confirmed" ? "You're booked." : booking.on === "no_show" ? null : booking.state === "no_reply" || (booking.on === "send_failed" && !booking.handoff?.withDesk) || booking.on === "released" ? "There's no table yet. Let's re-plan." : booking.state === "declined" ? "The venue couldn't take it. Let's re-plan." : ["withdrawn", "cancelled_by_user"].includes(booking.state) ? null : "Booking in progress."
    : plan.status === "booked" ? "You're booked." : plan.status === "booking" ? "Booking in progress." : null;
  const people = tableSizeOf(plan);
  const timeText = day && window ? windowText(window, day) : "";
  const session = useSession();
  // "Book it, Tilly" and "I'll book myself" open the booking sheet filled in with the winner and its two reasons.
  const openBooking = (self: boolean) => {
    if (!winner) return;
    const me = session.status === "signedIn" ? session.user : null;
    const item: BookingItem = {
      from: "its_on", venue: winner.target?.name ?? "the venue", placeId: winner.placeId, category: winner.target?.category,
      reasons: (result?.reasons ?? []).slice(0, 2).map((r) => r.charAt(0).toUpperCase() + r.slice(1)),
      plan: {
        id: plan.id, pitchId: winner.id, decision: result?.lockedAt ?? null, organiser: iOrganise, day: plan.planDate ?? "", window,
        size: people, name: me?.firstName ?? going.find((m) => m.userId === q.myId)?.firstName ?? "",
      },
      self,
    };
    openBookingSheet(item);
  };

  // The reveal: one success tap, once, as the winner lands in front of the people who were waiting for it.
  const play = useHaptics();
  const felt = useRef(false);
  const revealed = deciding && !reopened && result?.status === "decided" && !!winner && !offTitle && plan.status !== "cancelled";
  useEffect(() => {
    if (!revealed || felt.current) return;
    felt.current = true;
    play("success");
  }, [revealed, play]);

  const white = { color: "#FFFFFF" };
  const column = { alignSelf: "stretch", alignItems: "center" } as const;
  // Called off: whatever was decided no longer stands, and the server refuses to open it again.
  if (plan.status === "cancelled") {
    return (
      <View style={{ flex: 1 }} testID="plan-result">
        <GradientFill name="night" />
        <ScrollView contentContainerStyle={{ paddingTop: insets.top + 6, paddingHorizontal: 24, paddingBottom: insets.bottom + 24, alignItems: "center" }}>
          <View style={{ alignSelf: "stretch", flexDirection: "row" }}>
            <IconButton icon="x" label="Close" variant="glass" size={44} onPress={back} />
          </View>
          <View style={{ marginTop: 4 }}><Mark size={150} dark label={null} /></View>
          <Text variant="display-xl" heading color="inherit" style={[white, { marginTop: 8 }]} testID="headline">Called off</Text>
          <Text variant="body" color="inherit" style={[white, { marginTop: 8, textAlign: "center" }]}>{iOrganise ? "You called this plan off." : "The organiser called this plan off."}</Text>
          <View style={{ alignSelf: "stretch", marginTop: 20 }}>
            <Button variant="white" full onPress={() => router.replace(`/plan/${plan.id}` as never)} testID="see-plan">See the plan</Button>
          </View>
        </ScrollView>
      </View>
    );
  }
  const page = (
    <>
          <View style={{ marginTop: 4 }}><Mark size={150} dark label={null} /></View>
          <Text variant="caption" weight={600} color="inherit" style={{ ...SECTION, color: tokens.color.brand["glow-300"], marginTop: 8 }}>{h.over}</Text>
          <Text variant="display-xl" heading color="inherit" style={[white, { marginTop: 4 }]} testID="headline">{offTitle ?? (over && h.title === "It's on." ? (stage === "over" ? "That's a wrap." : "It was on.") : h.title)}</Text>
          {everyonePicked && !offTitle ? <Text variant="body" color="inherit" style={[white, { marginTop: 4 }]} testID="all-picked">{everyoneWhoVoted(winner?.target?.name ?? "one place")}</Text> : null}

          {eventNews ? <View style={{ alignSelf: "stretch", marginTop: 16 }} testID="event-changed"><Notice tone="warning">{`${eventNews}. The event page says so now. Check before you go.`}</Notice></View> : null}
          {closed ? <View style={{ alignSelf: "stretch", marginTop: 16 }} testID="place-closed"><Notice tone="warning">{closed}</Notice></View> : null}
          {winner ? (
            <Card style={{ alignSelf: "stretch", marginTop: 20, overflow: "hidden" }}>
              <Illustration kind={artFor(winner.target?.category, winner.id).kind} variant={artFor(winner.target?.category, winner.id).variant} style={{ height: 110 }} />
              <View style={{ padding: 16 }}>
                <Text variant="title-2" testID="winner">{winner.target?.name ?? "No longer listed"}</Text>
                {isMadeUpVenueName(winner.target?.name) ? <Text variant="caption" color="text-2" testID="made-up">{MADE_UP_VENUE}</Text> : null}
                <Text variant="body" color="text-2">{[day ? dayText(day) : null, timeText, pitchMeta(winner, true)].filter(Boolean).join(" · ")}</Text>
                <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginTop: 12 }}>
                  <AvatarStack people={[...going.map(nameOf), ...comingGuests(coming)].map((name) => ({ name }))} size={28} />
                  {winVotes ? <Text variant="caption" color="muted" testID="win-tally">{tallyText(winVotes)}</Text> : null}
                </View>
                {result?.reasons.length ? (
                  <View style={{ marginTop: 12, gap: 6 }} testID="reasons">
                    {result.reasons.slice(0, 2).map((r) => (
                      <View key={r} style={{ flexDirection: "row", gap: 6, alignItems: "flex-start" }}>
                        <Icon name="check-circle" size={16} weight="fill" color={c.success} />
                        <Text variant="caption" style={{ flex: 1 }}>{r.charAt(0).toUpperCase() + r.slice(1)}</Text>
                      </View>
                    ))}
                  </View>
                ) : null}
                {loopRes?.reason && !result?.reasons.length ? <Text variant="caption" color="text-2" style={{ marginTop: 12 }} testID="loop-reason">{loopRes.reason}</Text> : null}
                {flags.length ? <View testID="winner-flags">{flags.map((f) => <Text key={f} variant="caption" color="warning" style={{ marginTop: 6 }}>{f}</Text>)}</View> : null}
                {place ? (
                  <View style={{ marginTop: 12, gap: 8 }}>
                    {place.address ? <Text variant="caption" color="text-2">{place.address}</Text> : null}
                    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
                      <Button size="sm" variant="secondary" icon="map-pin" testID="directions"
                        onPress={() => void Linking.openURL(`https://www.openstreetmap.org/directions?to=${place.location.lat}%2C${place.location.lng}`).catch(() => setErr("The map didn't open on this phone."))}>Directions</Button>
                      <Button size="sm" variant="ghost" onPress={() => router.push(`/place/${place.id}` as never)} testID="see-place">See the place</Button>
                    </View>
                  </View>
                ) : null}
              </View>
            </Card>
          ) : reopened ? (
            <Card style={{ alignSelf: "stretch", marginTop: 20, padding: 16, gap: 10 }}>
              <Text variant="body">{`The crew is ${again ? "voting again" : "still voting"}${plan.deadline ? `, until ${deadlineUntil(plan.deadline, new Date())}` : ""}. Your vote counts.`}</Text>
              <Button onPress={() => router.replace(`/plan/${plan.id}/vote` as never)} testID="vote-again">Vote</Button>
            </Card>
          ) : (
            <Card style={{ alignSelf: "stretch", marginTop: 20, padding: 16, gap: 10 }}>
              <Text variant="body">{result?.help ?? result?.summary ?? "Nothing could win this time."}</Text>
              {iOrganise ? <Button loading={busy === "reopen"} onPress={() => void act("reopen")} testID="reopen">Open the plan again</Button> : <Text variant="caption" color="muted">The organiser can open the plan again.</Text>}
            </Card>
          )}

          {result?.tieMessage ? (
            <View style={{ alignSelf: "stretch", marginTop: 12, gap: 8 }}>
              <Notice tone="dusk" icon="info">{result.tieMessage}</Notice>
              {iOrganise && result.canPickOther ? <Button variant="white" size="sm" loading={busy === "other"} onPress={() => void act("other")} testID="pick-other">Pick the other one</Button> : null}
            </View>
          ) : null}
          {result?.needsOrganiserConfirm && !result.organiserConfirmed ? (
            <View style={{ alignSelf: "stretch", marginTop: 12, gap: 8 }}>
              <Notice tone="warning">Not many votes came in, so the organiser confirms this one.</Notice>
              {iOrganise ? <Button variant="white" size="sm" loading={busy === "confirm"} onPress={() => void act("confirm")} testID="confirm-result">Confirm it</Button> : null}
            </View>
          ) : null}

          {result && result.runnerUpIds.length ? (
            <View style={{ alignSelf: "stretch", marginTop: 14 }}>
              <Pressable role="button" feedback="dim" aria-expanded={runners} onPress={() => setRunners((v) => !v)} style={{ minHeight: 44, flexDirection: "row", alignItems: "center", gap: 6 }} testID="runners-toggle">
                <Icon name={runners ? "caret-left" : "caret-right"} size={16} color="#FFFFFF" />
                <Text variant="label" color="inherit" style={white}>{`Runners-up · ${result.runnerUpIds.length}`}</Text>
              </Pressable>
              {runners ? result.runnerUpIds.map((id) => (
                <Text key={id} variant="body" color="inherit" style={[white, { paddingVertical: 4 }]}>{byId.get(id)?.target?.name ?? "No longer listed"}</Text>
              )) : null}
            </View>
          ) : null}

          {loopRunnerUp ? <Text variant="caption" color="inherit" style={[white, { alignSelf: "stretch", marginTop: 12 }]} testID="loop-runner-up">{`Runner-up: ${loopRunnerUp.name}`}</Text> : null}
          {q.note ? <View style={{ alignSelf: "stretch", marginTop: 12 }}><NoteLine q={q} /></View> : null}
          {err ? <View style={{ alignSelf: "stretch", marginTop: 12 }}><Notice tone="error">{err}</Notice></View> : null}

          {winner && result?.status === "decided" ? (
            <View style={{ alignSelf: "stretch", marginTop: 16, gap: 8 }}>
              {/* While the night is on, the way to it comes first. */}
              {on ? <Button variant="white" full onPress={() => router.push(`/plan/${plan.id}/directions` as never)} testID="open-night">Open the night</Button> : null}
              {bookingLine ? (
                <Notice tone={bookingLine.startsWith("You") ? "success" : "dusk"}>{bookingLine}</Notice>
              ) : null}
              {iOrganise && winner.placeId && !over && stage !== "late" && plan.status !== "happened" && (!booking || ["withdrawn", "cancelled_by_user"].includes(booking.state)) && plan.status !== "booked" && plan.status !== "booking" ? (
                <>
                  {closed ? (
                    // One booked by hand can still be saved, as on the web.
                    // The booking page, not the sheet: the sheet writes to the venue, and this one is shut.
                    <Button variant="white" full onPress={() => router.push(`/plan/${plan.id}/booking` as never)} testID="book-self">Booked it? Save it here</Button>
                  ) : !placeRead ? (
                    // Until the place is read, nothing is offered that may not be so. The room is kept.
                    <View style={{ height: 52 }} role="progressbar" aria-label="Checking how they take bookings" testID="book-checking" />
                  ) : noForm ? (
                    <>
                      <View testID="how-they-book"><Notice tone="dusk" icon="info">{noForm}</Notice></View>
                      {place && !ownSite ? <Reach place={place} /> : null}
                      {place?.bookingNote ? null : ownSite ? (
                        <Button variant="white" full onPress={() => openBooking(true)} testID="book-self">Book it myself</Button>
                      ) : (
                        <Button variant="white" full onPress={() => router.push(`/plan/${plan.id}/booking` as never)} testID="save-table">Booked it? Save it here</Button>
                      )}
                    </>
                  ) : !place ? (
                    // The place could not be read, so how it books is not known here: the sheet reads it again.
                    <Button variant="white" full onPress={() => openBooking(true)} testID="book-self">See how to book</Button>
                  ) : tillyBooks ? (
                    <>
                      <TillyBubble showName={false}>{`Want me to ask ${winner.target?.name ?? "them"} for a table for ${people}${timeText ? ` in your ${timeText} window` : ""}? I'll show you every detail before anything is sent.`}</TillyBubble>
                      <Button variant="glow" full icon="sparkle" onPress={() => openBooking(false)} testID="book-tilly">Book it, Tilly</Button>
                      <Button variant="white" full onPress={() => openBooking(true)} testID="book-self">I'll book myself</Button>
                    </>
                  ) : (
                    <>
                      <TillyBubble showName={false}>{words.bookLine(people, winner.target?.name ?? "the venue", place)}</TillyBubble>
                      {!place.phone && !place.whatsapp ? <Reach place={place} /> : null}
                      <Button variant="glow" full onPress={() => openBooking(true)} testID="book-self">Book it myself</Button>
                    </>
                  )}
                </>
              ) : booking || plan.status === "booking" || plan.status === "booked" ? (
                <Button key="booking" variant={on ? "secondary" : "white"} full onPress={() => router.push(`/plan/${plan.id}/booking` as never)} testID="see-booking">See the booking</Button>
              ) : winner.eventId ? (
                <Button key="event" variant={on ? "secondary" : "white"} full icon="ticket" onPress={() => router.push(`/event/${winner.eventId}` as never)}>See the event and tickets</Button>
              ) : !iOrganise ? (
                !closed && placeRead && !over && stage !== "late" && plan.status !== "happened" ? <Text variant="caption" color="inherit" style={[white, { textAlign: "center" }]} testID="member-booking">{noForm ?? ORGANISER_BOOKS}</Text> : null
              ) : null}
            </View>
          ) : null}
          {stage === "day" || stage === "over" ? <View style={{ alignSelf: "stretch", marginTop: 8 }}><Button variant="secondary" full onPress={() => router.push(`/plan/${plan.id}/directions` as never)} testID="open-night">Open the night</Button></View> : null}
          {over ? null : <CantMakeIt plan={plan} light onChanged={() => void q.refresh()} />}
    </>
  );
  return (
    <View style={{ flex: 1 }} testID="plan-result">
      <GradientFill name="night" />
      {waiting ? <Deciding onClose={back} offline={q.offline} /> : (
        <ScrollView contentContainerStyle={{ paddingTop: insets.top + 6, paddingHorizontal: 24, paddingBottom: insets.bottom + 24, alignItems: "center" }}>
          <View style={{ alignSelf: "stretch", flexDirection: "row" }}>
            <IconButton icon="x" label="Close" variant="glass" size={44} onPress={back} />
          </View>
          {/* The card grows when the place answers, and what is under it moves: a tap on its way falls on nothing else. */}
          {deciding ? <Appear rise={24} style={column} testID="reveal">{page}</Appear> : <Settle what={`${placeRead}`} first={false} style={column} testID="result-settle">{page}</Settle>}
        </ScrollView>
      )}
      <BookingSheetHost />
    </View>
  );
}
