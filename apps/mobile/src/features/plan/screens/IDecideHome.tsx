/**
 * The plan page of an "I decide" plan (plan/25): who said yes, what they suggest, and "It's on". The organiser
 * decides; nobody votes. After every change the phone's share sheet opens by itself with the news written.
 */
import { iDecideClosedLine, inWords, isMadeUpVenueName, MADE_UP_VENUE, whenIn, type IDecideView, type ResponseOf } from "@tonightly/contracts";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { Linking, View } from "react-native";
import { messageFor } from "@/src/shell/api";
import { Screen } from "@/src/shell/Screen";
import { useApi } from "@/src/shell/Shell";
import { Button, Chip, ChipRow, Notice, Roll, Sheet, space, Text, useHaptics } from "@/src/ui";
import type { PlanBundle, UsePlan } from "../data/usePlan";
import { iDecideOf, LAST_DAY, peopleWords, sendNow, sendText, suggestionLine, type SendHow } from "../logic/iDecide";
import { whatsappToUrl } from "../logic/invite";
import { canBringBack, isDecided } from "../logic/rules";
import { addDays, dayOf } from "../logic/time";
import type { Plan } from "../logic/types";
import { afterSheet, AskHero, Block, PickRow, PlaceFinder, SendCard, useSend, WhenPicker, whenWords } from "../ui/iDecide";
import { PlanHeader, nameOf, useBack } from "../ui/parts";
import { WordsCard } from "../ui/WordsCard";
import { Chat } from "./PlanHome";

export function IDecideHome({ q, d, view }: { q: UsePlan; d: PlanBundle; view: IDecideView }) {
  const api = useApi();
  const router = useRouter();
  const play = useHaptics();
  const back = useBack("/plans");
  const { send: sendFirst } = useLocalSearchParams<{ send?: string }>();
  const { plan } = d;
  const { news, failed, share, tell, close } = useSend();
  const [confirm, setConfirm] = useState<"cancel" | "leave" | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [edit, setEdit] = useState<"time" | "place" | null>(null);
  const [when, setWhen] = useState(() => whenIn(view.start, view.timeZone));
  const [booking, setBooking] = useState(false);
  const [popped, setPopped] = useState(false);

  const params = { planId: plan.id };
  const organiser = plan.myRole === "organiser";
  const host = view.people !== null; // the organiser and a co-organiser
  const going = view.phase === "asking" || view.phase === "on";
  const what = view.changed === "place" ? "place" : "time";
  const comeBack = canBringBack(plan);
  const canTime = organiser && going && !view.timeFixed;
  const canPlace = organiser && view.phase === "asking";
  const closed = going ? iDecideClosedLine(view) : null;
  const today = dayOf(new Date(d.at), view.timeZone);

  const tellGroup = useCallback((now: Pick<Plan, "linkCode" | "loop">, how: SendHow, venue?: readonly string[]) => {
    const facts = iDecideOf(now);
    if (!facts || !now.linkCode) return;
    tell(how === "ask" ? "Send it to your group" : "Tell your group", sendText(now.linkCode, facts, how), { venue, haptic: how === "on" ? "success" : how === "off" ? "warning" : undefined });
  }, [tell]);
  // Just made: the share sheet opens once, with the ask.
  const asked = useRef(false);
  useEffect(() => {
    if (sendFirst !== "ask" || asked.current || !organiser || view.phase !== "asking") return;
    asked.current = true;
    tellGroup(plan, "ask");
  }, [sendFirst, organiser, view.phase, plan, tellGroup]);

  /** One change at a time. The page shows the plan the API answered with, then the news goes out from it. */
  const act = async (key: string, work: () => Promise<Plan | null>, then?: { how: SendHow; venue?: () => readonly string[]; sheet?: boolean }) => {
    if (busy) return;
    setBusy(key);
    setError(null);
    try {
      const now = await work();
      if (now) q.patch((b) => ({ ...b, plan: now }));
      if (now && then) {
        if (then.sheet) await afterSheet();
        tellGroup(now, then.how, then.venue?.());
      }
      void q.refresh();
    } catch (e) {
      setError(messageFor(e));
      // A refusal means the plan is not as this page shows it.
      await q.refresh();
    } finally {
      setBusy(null);
    }
  };
  const itsOn = () => void act("on", async () => {
    const r = await api.call("confirmIDecide", { params, body: { rev: view.rev } });
    setPopped(true);
    setEdit(null);
    return r.plan;
  }, { how: "on" });
  const take = (suggestionId: string) => void act(suggestionId, async () => (await api.call("takeIDecideSuggestion", { params: { ...params, suggestionId }, body: { rev: view.rev } })).plan, { how: "changed" });
  const moveTime = () => void act("time", async () => {
    const r = await api.call("changeIDecideTime", { params, body: { rev: view.rev, when } });
    setEdit(null);
    return r.plan;
  }, { how: "changed" });
  const movePlace = (placeId: string) => void act(placeId, async () => {
    const r = await api.call("changeIDecidePlace", { params, body: { rev: view.rev, placeId } });
    setEdit(null);
    return r.plan;
  }, { how: "changed" });
  /** The ordinary change, always from how the plan stands: nothing is filled in from a suggestion. */
  const change = (w: "time" | "place") => {
    setError(null);
    if (w === "time") setWhen(whenIn(view.start, view.timeZone));
    setEdit(w);
  };
  const callOff = () => {
    let venue: readonly string[] = [];
    void act("cancel", async () => {
      const r = await api.call("cancelPlan", { params });
      venue = (r.toSend ?? []).map((t) => t.messageToSend);
      setConfirm(null);
      return r.plan;
    }, { how: "off", venue: () => venue, sheet: true });
  };
  const bringBack = () => void act("back", async () => {
    const r = await api.call("restorePlan", { params });
    setBooking(r.restored.bookingStaysCancelled);
    return r.plan;
  }, { how: "back" });
  const say = (state: "in" | "out") => void act(`say-${state}`, async () => { await api.call("setMyState", { params, body: { state, rev: view.rev } }); return null; });
  const leave = async () => {
    if (busy || !q.myId) return;
    setBusy("leave");
    setError(null);
    try {
      await api.call("removeMember", { params: { ...params, userId: q.myId } });
      play("warning");
      setConfirm(null);
      router.replace("/plans");
    } catch (e) {
      setError(messageFor(e));
    } finally {
      setBusy(null);
    }
  };

  const list = view.people ?? [];
  const mine = plan.members.find((m) => m.userId === q.myId);
  // An answer to the old time is not an answer to this one.
  const stale = list.find((p) => p.you)?.beforeChange ?? false;
  const said = stale || !mine ? null : mine.state === "in" ? "in" : mine.state === "out" ? "out" : null;
  const lead = plan.members.find((m) => m.role === "organiser");
  const count = view.inCount === 0 ? "No one is in yet" : inWords(view.inCount);

  return (
    <Screen testID="i-decide-home" style={{ gap: space[4] }}>
      <PlanHeader title={organiser ? "You decide" : "The plan"} onBack={back} />
      <AskHero facts={view} popped={popped} by={organiser ? "You decide" : `${lead ? nameOf(lead) : "The organiser"} decides`} />

      {error && !confirm ? <Notice tone="error">{error}</Notice> : null}
      {news ? <SendCard title={news.title} text={news.text} venue={news.venue} failed={failed} onShare={(m) => void share(m)} onClose={close} /> : null}
      {view.phase === "over" ? <Notice tone="plain">This one is over. No more answers can come in.</Notice> : null}
      {going && view.place.name === null ? <Notice tone="warning">{`This place isn't listed any more. ${host ? (canPlace ? "Change the place, or call it off." : "The organiser can take a suggestion or change the place.") : "The organiser can pick another."}`}</Notice> : null}
      {closed && !host ? <Notice tone="warning">{`${closed} The organiser decides.`}</Notice> : null}
      {booking && view.phase === "on" ? <Notice tone="warning">The venue booking stays cancelled. Book again if you still want the table.</Notice> : null}

      <Block testID="answers">
        <View aria-live="polite" testID="in-count" accessible aria-label={count}><Roll value={count}><Text variant="title-2" heading>{count}</Text></Roll></View>
        {view.inBeforeChange > 0 ? <Text variant="body" color="text-2">{`${peopleWords(view.inBeforeChange)} said yes before the ${what} changed, and ${view.inBeforeChange === 1 ? "hasn't" : "haven't"} answered since.`}</Text> : null}
        {host ? list.map((p, i) => (
          <View key={i} accessible style={{ flexDirection: "row", justifyContent: "space-between", gap: space[3] }}>
            <View style={{ flex: 1 }}><Text variant="body-lg">{p.you ? `${p.name} (you)` : p.name}</Text></View>
            <Text variant="body" color="text-muted">{p.state === "invited" ? "No answer yet" : `${p.state === "in" ? "Yes" : "No"}${p.beforeChange ? `, before the ${what} changed` : ""}`}</Text>
          </View>
        )) : null}
        {going ? (
          <ChipRow label="Your own answer">
            <Chip selected={said === "in"} onPress={() => say("in")}>I&apos;m in</Chip>
            <Chip selected={said === "out"} onPress={() => say("out")}>I can&apos;t make it</Chip>
          </ChipRow>
        ) : null}
      </Block>

      {host && view.phase === "asking" && view.suggestions?.length ? (
        <Block title="Suggestions" note={organiser ? "Take one, or leave them. A change goes to the page behind the link." : "The organiser can take one."} testID="suggestions">
          {view.suggestions.map((s) => {
            const line = suggestionLine(s, view.timeZone);
            if (organiser) return <PickRow key={s.id} name={line} meta={`${s.by} suggested it`} action="Use this" label={`Use this: ${line}`} busy={busy === s.id} disabled={!!busy} onPress={() => take(s.id)} />;
            return <View key={s.id}><Text variant="body-lg">{line}</Text><Text variant="footnote" color="text-muted">{`${s.by} suggested it`}</Text></View>;
          })}
        </Block>
      ) : null}

      {organiser ? <WordsCard planId={plan.id} tick={d.at} onTime={canTime ? () => change("time") : undefined} onPlace={canPlace ? () => change("place") : undefined} /> : null}

      {host && going ? (
        <Block title={view.phase === "asking" ? "Your call" : "Keep your group up to date"} note={view.phase === "asking" ? (organiser ? "You don't need everyone's answer. People can still say yes or no after you say it's on." : "You can say it's on too. People can still say yes or no after.") : undefined} testID="your-call">
          {closed ? <Notice tone="warning">{`${closed} Check with the place before you ${view.phase === "asking" ? "say it's on" : "go"}${canTime ? ", or change the time" : ""}.`}</Notice> : null}
          {view.phase === "asking" ? <Button full icon="check" loading={busy === "on"} disabled={!!busy || view.place.name === null} onPress={itsOn} testID="its-on">It&apos;s on</Button> : null}
          {plan.linkCode ? <Button full kind="tinted" icon="export" disabled={!!busy} onPress={() => tellGroup(plan, sendNow(view))} testID="send-again">{view.phase === "asking" ? "Send the link again" : "Send the update"}</Button> : null}
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space[2] }}>
            {canTime ? <Button kind="tinted" size="sm" icon="clock" disabled={!!busy} onPress={() => change("time")} testID="change-time">Change the time</Button> : null}
            {canPlace ? <Button kind="tinted" size="sm" icon="map-pin" disabled={!!busy} onPress={() => change("place")} testID="change-place">Change the place</Button> : null}
          </View>
        </Block>
      ) : null}

      {view.phase === "on" ? <OnTheDay d={d} view={view} host={host} /> : view.phase === "over" && isDecided(plan.status) ? (
        <Block title="The bill"><Button kind="tinted" size="sm" onPress={() => router.push(`/plan/${plan.id}/square-up` as never)}>Square up</Button></Block>
      ) : null}

      {view.phase === "off" && organiser ? (
        <Block title="You called it off" note={comeBack ? "The page behind the link says so. You can bring it back before it starts, with everyone's answers." : "The page behind the link says so."}>
          {plan.linkCode ? <Button full kind={comeBack ? "tinted" : "filled"} icon="export" disabled={!!busy} onPress={() => tellGroup(plan, "off")}>Send the update</Button> : null}
          {comeBack ? <Button full loading={busy === "back"} disabled={!!busy} onPress={bringBack} testID="bring-back">Bring it back</Button> : null}
        </Block>
      ) : null}

      {plan.members.length > 1 ? (
        <Block title="Chat" note="Only people signed in to Plansy see this chat. People who answered from the link don't."><Chat q={q} d={d} /></Block>
      ) : null}

      {going ? (
        <View style={{ alignItems: "center" }}>
          <Button kind="plain" onPress={() => { setError(null); setConfirm(organiser ? "cancel" : "leave"); }} testID={organiser ? "call-off" : "leave"}>{organiser ? "Call it off" : "Leave this plan"}</Button>
        </View>
      ) : null}

      <Sheet open={edit === "time" && canTime} detent="large" title="Change the time" onClose={() => setEdit(null)}>
        <View style={{ gap: space[4], paddingHorizontal: space.gutter }}>
          <WhenPicker value={when} onChange={setWhen} today={today} to={addDays(today, LAST_DAY)} />
          <Text variant="footnote" color="text-muted">{ASKED_AGAIN}</Text>
          {error ? <Notice tone="error">{error}</Notice> : null}
          <Button full loading={busy === "time"} disabled={!!busy} onPress={moveTime} testID="save-time">Save the new time</Button>
        </View>
      </Sheet>
      <Sheet open={edit === "place" && canPlace} detent="large" title="Change the place" onClose={() => setEdit(null)}>
        <View style={{ gap: space[4], paddingHorizontal: space.gutter }}>
          <PlaceFinder action="Change to this" labelFor={(n) => `Change to ${n}`} busy={busy} disabled={!!busy} onPick={(p) => movePlace(p.id)} />
          <Text variant="footnote" color="text-muted">{ASKED_AGAIN}</Text>
          {error ? <Notice tone="error">{error}</Notice> : null}
        </View>
      </Sheet>
      <Sheet open={!!confirm} title={confirm === "cancel" ? "Call it off?" : "Leave this plan?"} onClose={() => setConfirm(null)}>
        <View style={{ gap: space[4], paddingHorizontal: space.gutter }}>
          <Text variant="body" color="text-2">{confirm === "cancel" ? "The page behind the link will say it's off. Then you can send your group a message we write for you." : "Your answer stops counting. You can join again from the link."}</Text>
          {confirm === "leave" && isDecided(plan.status) ? <LeaveBillNote planId={plan.id} meId={q.myId} /> : null}
          {error ? <Notice tone="error">{error}</Notice> : null}
          <Button full loading={busy === "cancel" || busy === "leave"} onPress={() => (confirm === "cancel" ? callOff() : void leave())} testID="confirm-yes">{confirm === "cancel" ? "Call it off" : "Leave"}</Button>
          <View style={{ alignItems: "center" }}><Button kind="plain" onPress={() => setConfirm(null)}>Keep it</Button></View>
        </View>
      </Sheet>
    </Screen>
  );
}

const ASKED_AGAIN = "People who said yes are asked again on the page. Their old answer stays, marked as old.";

/** Leaving closes the bill you are being paid back for: said before the tap, as on the web. */
function LeaveBillNote({ planId, meId }: { planId: string; meId: string | null }) {
  const api = useApi();
  const [closes, setCloses] = useState(false);
  useEffect(() => {
    let gone = false;
    api.call("getSquareUp", { params: { planId } }).then(({ squareUp: su }) => { if (!gone) setCloses(!!su && su.status === "open" && !su.payerGone && su.collectorId === meId); }, () => undefined);
    return () => { gone = true; };
  }, [api, planId, meId]);
  return closes ? <Notice tone="warning">You paid a bill here that isn&apos;t settled. If you leave, its Square up closes: your number is removed and nobody can mark it paid.</Notice> : null;
}

/** After "It's on": where, the venue's own contact (Plansy books nothing here), and the bill. */
function OnTheDay({ d, view, host }: { d: PlanBundle; view: IDecideView; host: boolean }) {
  const api = useApi();
  const router = useRouter();
  const [place, setPlace] = useState<ResponseOf<"getPlace">["place"] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const pitch = d.pitches[0];
  const placeId = pitch?.placeId ?? null;
  useEffect(() => {
    if (!placeId) return;
    let gone = false;
    api.call("getPlace", { params: { placeId } }).then((r) => { if (!gone) setPlace(r.place); }, () => undefined);
    return () => { gone = true; };
  }, [api, placeId]);
  const name = view.place.name;
  if (!name) return null;
  // Only the place now on the plan: after a change the last one read may be the old one.
  const venue = place && place.id === placeId ? place : null;
  const path = placeId ? `/place/${placeId}` : pitch?.eventId ? `/event/${pitch.eventId}` : null;
  const tel = venue?.phone?.replace(/[^0-9+]/g, "");
  const table = `Hi ${name}, could we book a table for ${Math.max(1, view.inCount)}, ${whenWords(view)}? Thank you.`;
  const open = (url: string, failed: string) => { setError(null); void Linking.openURL(url).catch(() => setError(failed)); };
  return (
    <Block title="On the day" testID="on-the-day">
      <Text variant="body-lg">{venue?.address ? `${name}, ${venue.address}` : name}</Text>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space[2] }}>
        {path ? <Button kind="tinted" size="sm" icon="map-pin" onPress={() => router.push(path as never)}>{placeId ? "See the place" : "See the event"}</Button> : null}
        {host && venue?.whatsapp ? <Button kind="tinted" size="sm" icon="whatsapp-logo" onPress={() => open(whatsappToUrl(venue.whatsapp!, table), "WhatsApp didn't open.")}>Ask for a table on WhatsApp</Button> : null}
        {host && tel ? <Button kind="tinted" size="sm" onPress={() => open(`tel:${tel}`, "Your phone couldn't start the call.")}>Call the venue</Button> : null}
        <Button kind="tinted" size="sm" onPress={() => router.push(`/plan/${d.plan.id}/square-up` as never)}>Square up</Button>
      </View>
      {error ? <Notice tone="error">{error}</Notice> : null}
      {isMadeUpVenueName(name) ? <Text variant="label">{MADE_UP_VENUE}</Text> : null}
      {host && venue?.bookingNote ? <Notice tone="info">{venue.bookingNote}</Notice> : null}
      {host && (venue?.whatsapp || tel) ? <Text variant="footnote" color="text-muted">No table is booked yet unless you booked one yourself.</Text> : null}
    </Block>
  );
}
