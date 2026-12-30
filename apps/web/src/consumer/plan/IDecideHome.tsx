"use client";
// The plan page of an "I decide" plan (plan/25): who said yes, what they suggest, and "It's on".
// The organiser decides; nobody votes. After every change the send sheet opens with the news written.
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { clockIn, dayIn, iDecideClosedLine, iDecideHeadline, inWords, isMadeUpVenueName, MADE_UP_VENUE, whenIn, type IDecideView, type ResponseOf } from "@tonightly/contracts";
import { Button, Tag, Text } from "@tonightly/ui-web/v2";
import { eventHref, kindLabel, placeHref } from "../lib/format";
import { errorText, useSession } from "../session/SessionProvider";
import { Chat } from "./Chat";
import { LeaveBillNote } from "./LeaveBillNoteLazy";
import { forgetPlans } from "./lastAnswer";
import { IDecideWordsCard, type WordsInitial } from "./IDecideWordsCard";
import { ActionButton, Card, Chip, Heading, Icon, LinkButton, Notice, Sheet, TextField } from "./kit";
import { SendToGroup, sendNow, type SendHow } from "./SendToGroup";
import type { PlanData } from "./usePlan";
import { isPast, nightIsOn, nightStage, stillOut, type NightStage } from "../lib/night";
import { canBringBack, isDecided, type Plan } from "./words";

type Place = ResponseOf<"getPlace">["place"];
type Hit = ResponseOf<"searchPlaces">["places"][number];
export type IDecideInitial = { send?: SendHow; confirm?: "cancel" | "leave"; editTime?: boolean; editPlace?: Hit[]; words?: WordsInitial; place?: Place; venue?: string[] };

const PHASE: Record<IDecideView["phase"], string> = { asking: "Asking", on: "It's on", off: "Called off", over: "Over" };
const people = (n: number) => `${n} ${n === 1 ? "person" : "people"}`;

export function IDecideHome({ data, view, meId, reload, initial, sendFirst = false }: {
  data: PlanData; view: IDecideView; meId: string; reload: () => Promise<void>; initial?: IDecideInitial; sendFirst?: boolean;
}) {
  const { api } = useSession();
  const router = useRouter();
  const { plan } = data;
  const [send, setSend] = useState<SendHow | null>(initial?.send ?? (sendFirst && plan.myRole === "organiser" && view.phase === "asking" && !view.calledOff ? "ask" : null));
  const [venue, setVenue] = useState<string[]>(initial?.venue ?? []);
  const [confirm, setConfirm] = useState<"cancel" | "leave" | null>(initial?.confirm ?? null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [edit, setEdit] = useState<"time" | "place" | null>(initial?.editTime ? "time" : initial?.editPlace ? "place" : null);
  const [q, setQ] = useState("");
  const [hits, setHits] = useState<Hit[] | null>(initial?.editPlace ?? null);
  const form = useRef<HTMLFormElement>(null);
  const [when, setWhen] = useState(() => whenIn(view.start, view.timeZone));
  const [booking, setBooking] = useState(false);

  const organiser = plan.myRole === "organiser";
  const host = view.people !== null; // the organiser and a co-organiser
  const going = view.phase === "asking" || view.phase === "on";
  const params = { planId: plan.id };
  const what = view.changed === "place" ? "place" : "time";
  const comeBack = canBringBack(plan);
  const canTime = organiser && going && !view.timeFixed;
  const canPlace = organiser && view.phase === "asking";
  const off = view.calledOff === true; // the event, not the plan
  const closed = going && !off ? iDecideClosedLine(view) : null;
  // The server's phase is "over" from the first "We're here" or the planned end. The night is on until 6am; one that ends
  // in the day is past in words from its planned end, and the way into the night stays (lib/night.ts).
  const stage = nightStage({ ...plan, agreedWindow: { start: view.start, end: view.end } });
  const tonight = nightIsOn(stage);
  const phase = tonight && view.phase === "over" ? "on" : view.phase;

  /** One change at a time; then the page is read again and the sheet opens with what happened. */
  const act = async (key: string, work: () => Promise<unknown>, then?: SendHow) => {
    if (busy) return;
    setBusy(key);
    setError(null);
    try {
      await work();
      await reload();
      if (then) setSend(then);
    } catch (e) {
      setError(errorText(e));
      // A refusal means the plan is not as this page shows it.
      await reload();
    } finally {
      setBusy(null);
    }
  };
  const itsOn = () => void act("on", () => api.call("confirmIDecide", { params, body: { rev: view.rev } }), "on");
  const take = (suggestionId: string) => void act(suggestionId, () => api.call("takeIDecideSuggestion", { params: { ...params, suggestionId }, body: { rev: view.rev } }), "changed");
  const moveTime = () => void act("time", async () => {
    await api.call("changeIDecideTime", { params, body: { rev: view.rev, when } });
    setEdit(null);
  }, "changed");
  const movePlace = (placeId: string) => void act(placeId, async () => {
    await api.call("changeIDecidePlace", { params, body: { rev: view.rev, placeId } });
    setEdit(null);
  }, "changed");
  const search = async () => {
    if (busy || q.trim().length < 2) return;
    setBusy("search");
    setError(null);
    try {
      const r = await api.call("searchPlaces", { query: { q: q.trim(), limit: 12 } });
      setHits(r.places.filter((p) => p.status === "open" || p.status === "unverified"));
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(null);
    }
  };
  /** The ordinary change, always from how the plan stands: nothing is filled in from a suggestion. */
  const change = (what: "time" | "place") => {
    if (what === "time") setWhen(whenIn(view.start, view.timeZone));
    else { setQ(""); setHits(null); }
    setEdit(what);
  };
  useEffect(() => {
    // From a suggestion further up the page the form can be out of sight.
    if (edit) form.current?.scrollIntoView?.({ block: "center" });
  }, [edit]);
  const callOff = () => void act("cancel", async () => {
    const r = await api.call("cancelPlan", { params });
    setVenue((r.toSend ?? []).map((t) => t.messageToSend));
    setConfirm(null);
  }, "off");
  const bringBack = () => void act("back", async () => {
    const r = await api.call("restorePlan", { params });
    setVenue([]);
    setBooking(r.restored.bookingStaysCancelled);
  }, "back");
  const say = (state: "in" | "out") => void act(`say-${state}`, () => api.call("setMyState", { params, body: { state, rev: view.rev } }));

  const leave = async () => {
    setBusy("leave");
    try {
      await api.call("removeMember", { params: { ...params, userId: meId } });
      forgetPlans(plan.id);
      router.push("/plans");
    } catch (e) {
      setError(errorText(e));
      setConfirm(null);
    } finally {
      setBusy(null);
    }
  };

  const list = view.people ?? [];
  const mine = plan.members.find((m) => m.userId === meId);
  // An answer to the old time is not an answer to this one.
  const stale = list.find((p) => p.you)?.beforeChange ?? false;
  const said = stale || !mine ? null : mine.state === "in" ? "in" : mine.state === "out" ? "out" : null;

  return (
    <div className="plw-page plw-wide">
      <header className="plw-hero plw-ask-hero" style={{ backgroundImage: `url("/i-decide/${view.wallpaper}.svg")` }}>
        <div className="plw-hero-top">
          <Text variant="footnote" color="on-photo" as="p">{organiser ? "You decide" : `${plan.members.find((m) => m.role === "organiser")?.firstName ?? "The organiser"} decides`}</Text>
          <Tag kind="glass">{off ? PHASE.off : PHASE[phase]}</Tag>
        </div>
        <Heading level={1} variant="display">{iDecideHeadline({ ...view, phase })}</Heading>
        <Text variant="body-lg" color="on-photo" as="p">{[dayIn(view.start, view.timeZone), view.place.area].filter(Boolean).join(" · ")}</Text>
      </header>

      {error ? <Notice tone="error">{error}</Notice> : null}
      {off ? <Notice tone="warning">This event was called off. {organiser ? (canPlace ? "Change the place, or call the plan off." : "Call the plan off and tell your group.") : "The organiser can tell you what happens next."}</Notice> : null}
      {view.phase === "over" ? <Notice tone="plain">{stage === "on" ? "It's on now." : stage === "late" || stage === "ended" ? "The planned end has passed." : "This one is over."} No more answers can come in.</Notice> : null}
      {going && view.place.name === null ? <Notice tone="warning">This place isn&apos;t listed any more. {host ? (canPlace ? "Change the place, or call it off." : "The organiser can take a suggestion or change the place.") : "The organiser can pick another."}</Notice> : null}
      {closed && !host ? <Notice tone="warning">{closed} The organiser decides.</Notice> : null}
      {booking && view.phase === "on" ? <Notice tone="warning">The venue booking stays cancelled. Book again if you still want the table.</Notice> : null}

      <section className="plw-card plw-stack" aria-labelledby="in-h">
        <div>
          <Heading id="in-h" variant="title-2"><span role="status" data-testid="in-count">{view.inCount === 0 ? "No one is in yet" : inWords(view.inCount)}</span></Heading>
          {view.inBeforeChange > 0 ? <Text variant="body" color="2" as="p">{people(view.inBeforeChange)} said yes before the {what} changed, and {view.inBeforeChange === 1 ? "hasn't" : "haven't"} answered since.</Text> : null}
        </div>
        {host ? (
          <ul className="plw-plain-list" aria-label="Answers" data-testid="answers">
            {list.map((p, i) => (
              <li key={i} className="plw-between">
                <span className="t-body-lg plw-grow">{p.you ? `${p.name} (you)` : p.name}</span>
                <span className="t-body c-muted">
                  {p.state === "invited" ? "No answer yet" : p.beforeChange ? `${p.state === "in" ? "Yes" : "No"}, before the ${what} changed` : p.state === "in" ? "Yes" : "No"}
                </span>
              </li>
            ))}
          </ul>
        ) : null}
        {going && !off ? (
          <div className="plw-chips" role="group" aria-label="Your own answer">
            <Chip selected={said === "in"} disabled={!!busy} onClick={() => say("in")}>I&apos;m in</Chip>
            <Chip selected={said === "out"} disabled={!!busy} onClick={() => say("out")}>I can&apos;t make it</Chip>
          </div>
        ) : null}
      </section>

      {host && view.phase === "asking" && view.suggestions?.length ? (
        <Card id="suggestions" title="Suggestions" note={organiser ? "Take one, or leave them. A change goes to the page behind the link." : "The organiser can take one."}>
          <ul className="plw-plain-list plw-card-body">
            {view.suggestions.map((s) => {
              const line = s.start ? `${dayIn(s.start, view.timeZone)}, ${clockIn(s.start, view.timeZone)}` : s.placeName!;
              return (
                <li key={s.id} className="plw-between">
                  <span className="plw-grow"><span className="t-body-lg plw-block">{line}</span><span className="t-footnote c-muted">{s.by} suggested it</span></span>
                  {organiser ? <ActionButton kind="tinted" size="sm" loading={busy === s.id} disabled={!!busy} onClick={() => take(s.id)} aria-label={`Use this: ${line}`}>Use this</ActionButton> : null}
                </li>
              );
            })}
          </ul>
        </Card>
      ) : null}

      {organiser ? <IDecideWordsCard planId={plan.id} tick={data.tick} initial={initial?.words} onTime={canTime ? () => change("time") : undefined} onPlace={canPlace ? () => change("place") : undefined} /> : null}

      {host && going ? (
        <section className="plw-card plw-stack" aria-labelledby="decide-h">
          {off ? <Heading id="decide-h">Tell your group</Heading> : view.phase === "asking" ? (
            <div>
              <Heading id="decide-h">Your call</Heading>
              <Text variant="body" color="2" as="p" className="plw-card-note">You don&apos;t need everyone&apos;s answer. People can still say yes or no after you say it&apos;s on.</Text>
            </div>
          ) : <Heading id="decide-h">Keep your group up to date</Heading>}
          {closed ? <Notice tone="warning">{closed} Check with the place before you {view.phase === "asking" ? "say it's on" : "go"}{organiser && !view.timeFixed ? ", or change the time" : ""}.</Notice> : null}
          {view.phase === "asking" && !off ? <ActionButton full icon="check" loading={busy === "on"} disabled={!!busy || view.place.name === null} onClick={itsOn}>It&apos;s on</ActionButton> : null}
          <div className="plw-row">
            {plan.linkCode ? <ActionButton kind={(view.phase === "asking" && !off) || (tonight && !off) ? "tinted" : "filled"} icon="export" disabled={!!busy} onClick={() => setSend(sendNow(view))}>{view.phase === "asking" && !off ? "Send the link again" : "Send the update"}</ActionButton> : null}
            {canTime ? <ActionButton kind="tinted" icon="clock" disabled={!!busy} onClick={() => (edit === "time" ? setEdit(null) : change("time"))}>Change the time</ActionButton> : null}
            {canPlace ? <ActionButton kind="tinted" icon="map-pin" disabled={!!busy} onClick={() => (edit === "place" ? setEdit(null) : change("place"))}>Change the place</ActionButton> : null}
          </div>
          {edit === "place" && canPlace ? (
            <form ref={form} className="plw-stack" role="search" onSubmit={(e) => { e.preventDefault(); void search(); }}>
              <div className="plw-formrow">
                <TextField label="Which place?" icon="magnifying-glass" placeholder="Search places by name" value={q} onChange={(e) => setQ(e.target.value)} maxLength={80} />
                <ActionButton type="submit" kind="tinted" loading={busy === "search"} disabled={!!busy || q.trim().length < 2}>Search</ActionButton>
              </div>
              {hits && !hits.length ? <Text variant="body" color="muted" as="p">Nothing by that name. Try another spelling.</Text> : null}
              {hits?.length ? (
                <ul className="plw-plain-list">
                  {hits.map((p) => (
                    <li key={p.id} className="plw-between">
                      <span className="plw-grow"><span className="t-body-lg plw-block">{p.name}</span><span className="t-footnote c-muted">{kindLabel(p.category, p.subcategory)}</span></span>
                      <ActionButton kind="tinted" size="sm" loading={busy === p.id} disabled={!!busy} aria-label={`Change to ${p.name}`} onClick={() => movePlace(p.id)}>Change to this</ActionButton>
                    </li>
                  ))}
                </ul>
              ) : null}
              <Text variant="footnote" color="muted" as="p">People who said yes are asked again on the page. Their old answer stays, marked as old.</Text>
            </form>
          ) : null}
          {edit === "time" && canTime ? (
            <form ref={form} className="plw-stack" onSubmit={(e) => { e.preventDefault(); moveTime(); }}>
              <div className="plw-formrow">
                <div className="plw-grow"><label className="plw-label t-overline" htmlFor="ask-day">Day</label><input id="ask-day" className="plw-date t-body-lg" type="date" required value={when.day} onChange={(e) => setWhen({ ...when, day: e.target.value })} /></div>
                <div className="plw-grow"><label className="plw-label t-overline" htmlFor="ask-time">Time</label><input id="ask-time" className="plw-date t-body-lg" type="time" required value={when.time} onChange={(e) => setWhen({ ...when, time: e.target.value })} /></div>
              </div>
              <Text variant="footnote" color="muted" as="p">People who said yes are asked again on the page. Their old answer stays, marked as old.</Text>
              <div><ActionButton type="submit" kind="tinted" loading={busy === "time"} disabled={!!busy || !when.day || !when.time}>Save the new time</ActionButton></div>
            </form>
          ) : null}
        </section>
      ) : null}

      {(phase === "on" || stillOut(stage)) && !off ? <Night data={data} plan={plan} view={view} host={host} stage={stage} initial={initial?.place} /> : view.phase === "over" && isDecided(plan.status) ? (
        <Card id="bill" title="The bill">
          <div className="plw-row plw-card-body"><LinkButton href={`/night/${plan.id}/square-up`} kind="tinted" size="sm">Square up</LinkButton></div>
        </Card>
      ) : null}

      {view.phase === "off" && organiser ? (
        <section className="plw-card plw-stack" aria-labelledby="back-h">
          <Heading id="back-h">You called it off</Heading>
          <Text variant="body" color="2" as="p">{comeBack ? "The page behind the link says so. You can bring it back before it starts, with everyone's answers." : "The page behind the link says so."}</Text>
          <div className="plw-row">
            {plan.linkCode ? <ActionButton icon="export" disabled={!!busy} onClick={() => setSend("off")}>Send the update</ActionButton> : null}
            {comeBack ? <ActionButton kind="tinted" loading={busy === "back"} disabled={!!busy} onClick={bringBack}>Bring it back</ActionButton> : null}
          </div>
        </section>
      ) : null}

      {plan.members.length > 1 ? (
        <>
          <Chat plan={plan} meId={meId} tick={data.tick} />
          <Text variant="footnote" color="muted" as="p" className="plw-pad">Only people signed in to Plansy see this chat. People who answered from the link don&apos;t.</Text>
        </>
      ) : null}

      {going ? (
        <div className="plw-row plw-center plw-pad">
          {organiser ? <ActionButton kind="plain" danger onClick={() => setConfirm("cancel")}>Call it off</ActionButton> : <Button kind="plain" onClick={() => setConfirm("leave")}>Leave this plan</Button>}
        </div>
      ) : null}

      <Sheet open={!!confirm} title={confirm === "cancel" ? "Call it off?" : "Leave this plan?"} onClose={() => setConfirm(null)}>
        <Text variant="body" color="2" as="p">
          {confirm === "cancel" ? "The page behind the link will say it's off. Then you can send your group a message we write for you." : "Your answer stops counting. You can join again from the link."}
        </Text>
        {confirm === "leave" && isDecided(plan.status) ? <LeaveBillNote planId={plan.id} meId={meId} /> : null}
        {error ? <Notice tone="error">{error}</Notice> : null}
        <div className="plw-row">
          <ActionButton onClick={() => (confirm === "cancel" ? callOff() : void leave())} loading={busy === "cancel" || busy === "leave"}>{confirm === "cancel" ? "Call it off" : "Leave"}</ActionButton>
          <Button kind="plain" onClick={() => setConfirm(null)}>Keep it</Button>
        </div>
      </Sheet>
      {plan.linkCode ? <SendToGroup how={send} facts={view} linkCode={plan.linkCode} venue={send === "off" ? venue : []} onClose={() => setSend(null)} /> : null}
    </div>
  );
}

/** After "It's on": where, the venue's own contact (Plansy books nothing here), and the bill. */
function Night({ data, plan, view, host, stage, initial }: { data: PlanData; plan: Plan; view: IDecideView; host: boolean; stage: NightStage | null; initial?: Place }) {
  const { api } = useSession();
  const [place, setPlace] = useState<Place | null>(initial ?? null);
  const pitch = data.pitches[0];
  const placeId = pitch?.placeId ?? null;
  useEffect(() => {
    if (!placeId) return;
    let gone = false;
    api.call("getPlace", { params: { placeId } }).then((r) => !gone && setPlace(r.place), () => undefined);
    return () => { gone = true; };
  }, [api, placeId]);
  const name = view.place.name;
  if (!name) return null;
  const href = placeId ? placeHref({ id: placeId, name }) : pitch?.eventId ? eventHref({ id: pitch.eventId, title: name }) : null;
  const when = `${dayIn(view.start, view.timeZone)} at ${clockIn(view.start, view.timeZone)}`;
  const wa = place?.whatsapp?.replace(/[^0-9]/g, "");
  const tel = place?.phone ? `tel:${place.phone.replace(/[^0-9+]/g, "")}` : null;
  const past = isPast(stage);
  // From its start no table can be asked for: that time has passed, whoever is there already.
  const alone = nightStage({ ...plan, status: "locked", agreedWindow: { start: view.start, end: view.end } });
  const started = alone !== "before" && alone !== "day";
  const table = started ? `Hi ${name}, we ${past ? "had" : "have"} a plan with you on ${when}.` : `Hi ${name}, could we book a table for ${Math.max(1, view.inCount)}, ${when}? Thank you.`;
  return (
    <Card id="night" title="On the day">
      <div className="plw-stack plw-card-body">
        {href ? <Link href={href} className="t-body-lg plw-asklink"><Icon name="map-pin" size={18} /> {name}{place?.address ? `, ${place.address}` : ""}</Link> : null}
        <div className="plw-row">
          {/* First, so that nothing that loads later moves it. */}
          {stage === "day" || stillOut(stage) ? <LinkButton href={`/night/${plan.id}`} kind={stillOut(stage) ? "filled" : "tinted"} size="sm">Open the night</LinkButton> : null}
          {host && wa ? <LinkButton href={`https://wa.me/${wa}?text=${encodeURIComponent(table)}`} kind="tinted" size="sm" icon="chat-circle-text" external>{started ? "Message the venue" : "Ask for a table on WhatsApp"}</LinkButton> : null}
          {host && tel ? <LinkButton href={tel} kind="tinted" size="sm">Call the venue</LinkButton> : null}
          <LinkButton href={`/night/${plan.id}/square-up`} kind="tinted" size="sm">Square up</LinkButton>
        </div>
        {isMadeUpVenueName(name) ? <Text variant="label" as="p">{MADE_UP_VENUE}</Text> : null}
        {host && place?.bookingNote ? <Notice tone="dusk">{place.bookingNote}</Notice> : null}
        {host && !started && (wa || tel) ? <Text variant="footnote" color="muted" as="p">No table is booked yet unless you booked one yourself.</Text> : null}
      </div>
    </Card>
  );
}
