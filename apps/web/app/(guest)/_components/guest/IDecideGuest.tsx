"use client";

/**
 * The guest page of an "I decide" plan (plan/25): one place, yes, no, or a suggestion. The organiser
 * decides; nobody votes. Every sentence follows from the card, so the page is right after a change,
 * a cancelled plan and a full one. `IDecideView` is plain (props in, words out); `IDecideGuest` holds
 * the state and makes the calls.
 */
import dynamic from "next/dynamic";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { clockIn, dayIn, hourIn, iDecideClosedLine, iDecideHeadline, inWords, isMadeUpVenueName, MADE_UP_VENUE, whenIn, type GuestIDecide, type IDecideWhen } from "@tonightly/contracts";
import { BROKE, GuestCallError, guestClient } from "../../_lib/guest/client";
import { DEFAULT_GUEST_NAME, isDecidedStatus, isEndedStatus, MAX_SPOT_QUERY, type GuestCard, type IDecideSuggest, type Spot } from "../../_lib/guest/contract";
import { namesLine } from "../../_lib/guest/present";
import { nightIsOn, nightStage, stillOut } from "../../../../src/consumer/lib/night";
import type { SelfChoice } from "../../_lib/guest/asSelf";
import { asStranger, signedInAs } from "../../_lib/guest/signedIn";
import { Frame } from "./Frame";
import { WhenReady } from "./WhenReady";
import { directionsUrl } from "../../_lib/places";
import { ItsOn } from "./GuestApp";
import { CheckIcon } from "./Icons";
import { Logo } from "./Logo";
import { Message, type MessageKind } from "./Message";
import { MyDataLink } from "./MyDataLink";
import { OwnWords, TypedText, WordsField } from "./OwnWords";
import { Avatar, NameField, NewOrganiser, Nudge } from "./Parts";
import { SignedInHere } from "./SignedInHere";
import { GuestSquareUpSection } from "./SquareUp";

export type IDecideCardData = GuestCard & { iDecide: GuestIDecide };

const POLL_MS = 15_000;
const AsSelf = dynamic(() => import("./AsSelf").then((m) => m.AsSelf));

export type SuggestForm = { open: "no" | "time" | "place" | "words"; day: string; time: string; query: string; spots: Spot[] | null; text: string };
const closedForm = (d: GuestIDecide): SuggestForm => ({ open: "no", ...whenIn(d.start, d.timeZone), query: "", spots: null, text: d.words?.mine ?? "" });

/** What this guest suggested, as one short line. */
export function suggestionLine(d: GuestIDecide): string | null {
  const s = d.mySuggestion;
  if (!s) return null;
  return s.start ? `${dayIn(s.start, d.timeZone)}, ${clockIn(s.start, d.timeZone)}` : s.placeName;
}

/** Who is in, for a guest who is in. Someone the page may not name is counted, not left out. */
function whoLine(card: IDecideCardData): string | null {
  const names = card.names ?? [];
  if (names.length === 0 || card.iDecide.inBeforeChange > 0) return null;
  const more = card.iDecide.inCount - names.length;
  return more > 0 ? `${names.slice(0, 5).join(", ")}${names.length > 5 ? ` and ${names.length - 5 + more} more` : ` and ${more} more`}` : namesLine(names);
}

export type ViewProps = {
  card: IDecideCardData; busy: boolean; error: string | null; notice: string | null; name: string; form: SuggestForm;
  onAnswer: (s: "in" | "out") => void; onForm: (f: SuggestForm) => void; onFind: () => void; onSuggest: (s: IDecideSuggest) => void;
  onWords: (text: string) => void; onDeleteWords: () => void;
  onName: (v: string) => void; onSaveName: () => void;
  /** For a delete once suggestions are closed. */
  code: string; onCard: (c: GuestCard) => void;
  /** Set when someone is signed in here: whose the answers are. Then nothing is suggested: a suggestion is a guest's. */
  asYou?: ReactNode;
  /** This guest's part of the bill, on a plan that was on. */
  children?: ReactNode;
};

export function IDecideView({ code, onCard, card, busy, error, notice, name, form, onAnswer, onForm, onFind, onSuggest, onWords, onDeleteWords, onName, onSaveName, asYou, children }: ViewProps) {
  const d = card.iDecide;
  const you = card.you?.state ?? "invited";
  const open = !d.calledOff && (d.phase === "asking" || d.phase === "on");
  // The server's phase is "over" from the planned end. The night is on until 6am, as on every other page.
  // One that ends in the day is past in words from its planned end.
  const stage = d.phase === "over" ? nightStage({ status: card.status, agreedWindow: { start: d.start, end: d.end } }) : null;
  const tonight = nightIsOn(stage);
  // An answer to the old time is not an answer to this one.
  const said = d.askAgain ? "invited" : you;
  const who = card.organiser ?? "The organiser";
  const what = d.changed === "place" ? "place" : "time";
  const count = d.inCount === 0 ? "No one is in yet" : inWords(d.inCount);
  const mine = suggestionLine(d);
  const typed = d.words?.mine ?? null;
  const names = whoLine(card);
  const closed = iDecideClosedLine(d);
  const isEvent = d.place.kind === "event";
  return (
    <Frame bar="wide">
      <section className="pg-hero pg-hero--ask" style={{ backgroundImage: `url("/i-decide/${d.wallpaper}.svg")` }} aria-labelledby="pg-title" data-night={hourIn(d.start, d.timeZone) >= 17 || undefined}>
        <div className="pg-hero-top"><Logo height={22} tone="white" /><span className="pg-bar-note">No app needed</span></div>
        {card.organiser && d.phase === "asking" && !d.calledOff ? <p className="pg-hero-by"><Avatar name={card.organiser} onPhoto /><span>{card.organiser} is asking</span></p> : null}
        <h1 className="pg-hero-title pg-ask-title" id="pg-title">{iDecideHeadline(tonight ? { ...d, phase: "on" } : d)}</h1>
        <p className="pg-hero-meta">{[isMadeUpVenueName(d.place.name) ? MADE_UP_VENUE : null, dayIn(d.start, d.timeZone), d.place.area].filter(Boolean).join(" · ")}</p>
      </section>
      <div className="pg-section pg-pad">
        {d.phase === "off" ? (
          <p className="pg-note" role="status" data-testid="is-off">{card.organiser ? `${card.organiser} called it off.` : "The organiser called it off."} There&apos;s nothing left to answer.</p>
        ) : d.phase === "over" ? (
          <p className="pg-note" role="status" data-testid="is-over">{stillOut(stage) ? "The planned end has passed. Answers are closed." : children ? "This one is over. Answers are closed." : "This one is over, so there's nothing left to answer."}</p>
        ) : d.calledOff ? (
          <p className="pg-note" role="status" data-testid="event-off">There&apos;s nothing to answer. {who} can tell you what happens next.</p>
        ) : (
          <>
            <NewOrganiser card={card} />
            {closed ? <p className="pg-note" role="status" data-testid="closed">{closed} {who} decides.</p> : null}
            <div className="pg-panel" data-testid="answer">
              <p className="pg-label" role="status" aria-live="polite">
                {d.askAgain
                  ? `The ${what} changed after you answered. Can you make it?`
                  : said === "in" ? "You said yes" : said === "out" ? "You said no" : d.phase === "on" ? "Can you make it?" : "Are you in?"}
              </p>
              <p className="pg-sub">
                {count}{d.inBeforeChange > 0 ? `. ${d.inBeforeChange} said yes before the ${what} changed` : ""}.
              </p>
              {d.full && said !== "in" ? <p className="pg-sub" data-testid="full">This plan is full, so it can&apos;t take another yes.</p> : null}
              <div className="pg-ask">
                <button type="button" className={said === "in" ? "pg-btn pg-btn--done" : "pg-btn"} aria-pressed={said === "in"} disabled={busy || (d.full && you !== "in")} onClick={() => (said === "in" ? undefined : onAnswer("in"))}>
                  {said === "in" ? <CheckIcon size={18} /> : null} Yes
                </button>
                <button type="button" className={said === "out" ? "pg-btn pg-btn--said" : "pg-btn pg-btn--tinted"} aria-pressed={said === "out"} disabled={busy} onClick={() => (said === "out" ? undefined : onAnswer("out"))}>
                  {said === "out" ? <CheckIcon size={18} /> : null} No
                </button>
              </div>
              {asYou}
              {error ? <p className="pg-error" role="alert">{error}</p> : null}
            </div>
            {d.where ? (
              <div className="pg-panel" data-testid="where">
                <p className="pg-label">Where it is</p>
                <p className="pg-sub">{[d.place.name, d.where.address].filter(Boolean).join(", ")}</p>
                {d.where.lat !== null && d.where.lng !== null ? (
                  <div className="pg-center"><a className="pg-btn pg-btn--sm pg-btn--tinted" href={directionsUrl(d.where.lat, d.where.lng)} target="_blank" rel="noopener noreferrer">Directions</a></div>
                ) : null}
              </div>
            ) : null}
            {d.phase === "asking" ? (
              <section className="pg-panel" data-testid="suggest">
                <h2 className="pg-label">{mine || typed ? "Your suggestion" : "Got a better idea?"}</h2>
                {mine ? <p className="pg-sub"><b className="pg-mine">{mine}</b>. {who} can see it and decides.</p> : null}
                {typed ? <><TypedText text={typed} /><p className="pg-sub">{who} can see it and decides.</p></> : null}
                {notice ? <p className="pg-sub" role="status">{notice}</p> : null}
                {(form.open === "no" || asYou) && typed ? (
                  <div className="pg-ask">
                    {!asYou && d.words!.open && d.words!.left > 0 ? <button type="button" className="pg-btn pg-btn--sm pg-btn--tinted" disabled={busy} onClick={() => onForm({ ...form, open: "words", text: typed })}>Edit</button> : null}
                    <button type="button" className="pg-btn pg-btn--sm pg-btn--tinted" disabled={busy} onClick={onDeleteWords}>Delete</button>
                  </div>
                ) : null}
                {asYou ? (
                  <p className="pg-sub" data-testid="no-suggest">You can&apos;t suggest from an account yet. Say yes or no, and tell {card.organiser ?? "the organiser"} your idea.</p>
                ) : form.open === "no" ? (
                  <div className="pg-center"><button type="button" className="pg-btn pg-btn--plain" disabled={busy || (d.full && !card.you)} onClick={() => onForm({ ...form, open: d.timeFixed ? "place" : "time" })}>{mine || typed ? "Suggest something else instead" : "Suggest something else"}</button></div>
                ) : (
                  <SuggestFields d={d} who={who} form={form} busy={busy} isEvent={isEvent} onForm={onForm} onFind={onFind} onSuggest={onSuggest} onWords={onWords} />
                )}
              </section>
            ) : null}
          </>
        )}
        {typed && (d.phase !== "asking" || d.calledOff) ? <OwnWords code={code} text={typed} who={who} onCard={onCard} /> : null}
        {children}
        {open && names ? <div className="pg-panel" data-testid="who-in"><p className="pg-label">Who&apos;s in</p><p className="pg-sub">{names}</p></div> : null}
        {open && card.you && card.you.firstName === DEFAULT_GUEST_NAME ? (
          <NameField inPanel hint={`So ${card.organiser ?? "the organiser"} knows it's you`} value={name} onChange={onName} onSave={onSaveName} saving={busy} />
        ) : null}
        {open ? <p className="pg-fn pg-ask-foot">{who} decides. Anyone who says yes can see the first names of the others who are in. Open this link again to change your answer.</p> : null}
        {open && you === "in" ? <Nudge planId={card.planId} /> : null}
        {card.you ? <MyDataLink code={code} /> : null}
      </div>
    </Frame>
  );
}

function SuggestFields({ d, who, form, busy, isEvent, onForm, onFind, onSuggest, onWords }: Pick<ViewProps, "form" | "busy" | "onForm" | "onFind" | "onSuggest" | "onWords"> & { d: GuestIDecide; who: string; isEvent: boolean }) {
  const when: IDecideWhen = { day: form.day, time: form.time };
  const kinds = (["time", "place", "words"] as const).filter((k) => (k === "time" ? !d.timeFixed : k === "words" ? d.words?.open === true : true));
  const label = { time: "Another time", place: "Another place", words: "In your own words" };
  return (
    <>
      {d.timeFixed && isEvent ? <p className="pg-sub">The event sets the time, so you can&apos;t suggest another one.</p> : null}
      {kinds.length < 2 ? null : (
        <div className="pg-ask pg-kinds" role="group" aria-label="What would you suggest?">
          {kinds.map((k) => (
            <button key={k} type="button" className={form.open === k ? "pg-btn pg-btn--sm pg-btn--said" : "pg-btn pg-btn--sm pg-btn--tinted"} aria-pressed={form.open === k} onClick={() => onForm({ ...form, open: k })}>
              {label[k]}
            </button>
          ))}
        </div>
      )}
      {form.open === "words" && d.words?.open ? (
        <WordsField who={who} value={form.text} mine={d.words.mine} left={d.words.left} busy={busy} onChange={(text) => onForm({ ...form, text })} onSend={onWords} />
      ) : form.open === "time" && !d.timeFixed ? (
        <form onSubmit={(e) => { e.preventDefault(); onSuggest({ when }); }}>
          <div className="pg-ask">
            <label className="pg-fn">Day<input className="pg-input" type="date" required value={form.day} onChange={(e) => onForm({ ...form, day: e.target.value })} /></label>
            <label className="pg-fn">Time<input className="pg-input" type="time" required value={form.time} onChange={(e) => onForm({ ...form, time: e.target.value })} /></label>
          </div>
          <div className="pg-center"><button type="submit" className="pg-btn pg-btn--sm" disabled={busy || !form.day || !form.time}>Suggest this time</button></div>
        </form>
      ) : (
        <>
          <form className="pg-find" onSubmit={(e) => { e.preventDefault(); onFind(); }}>
            <input className="pg-input" aria-label="Name of the place" placeholder="Name of the place" value={form.query} maxLength={MAX_SPOT_QUERY} enterKeyHint="search" onChange={(e) => onForm({ ...form, query: e.target.value })} />
            <button type="submit" className="pg-btn pg-btn--sm" disabled={busy || form.query.trim().length < 2}>Find</button>
          </form>
          {form.spots?.length === 0 ? <p className="pg-sub" role="status">We don&apos;t have a place by that name. Try part of the name.</p> : null}
          {form.spots?.length ? (
            <ul className="pg-list">
              {form.spots.map((s) => (
                <li key={s.placeId} className="pg-item">
                  <div className="pg-grow"><p className="pg-opt-name">{s.name}</p>{isMadeUpVenueName(s.name) ? <p className="pg-opt-meta">{MADE_UP_VENUE}</p> : null}{s.meta ? <p className="pg-opt-meta">{s.meta}</p> : null}</div>
                  <button type="button" className="pg-btn pg-btn--sm pg-btn--tinted" disabled={busy} onClick={() => onSuggest({ placeId: s.placeId })} aria-label={`Suggest ${s.name}`}>Suggest</button>
                </li>
              ))}
            </ul>
          ) : null}
        </>
      )}
    </>
  );
}

export function IDecideGuest(props: { code: string; initial: IDecideCardData }) {
  return <WhenReady><IDecidePage {...props} /></WhenReady>;
}

function IDecidePage({ code, initial }: { code: string; initial: IDecideCardData }) {
  const [held, setCard] = useState<GuestCard>(initial);
  const [blocked, setBlocked] = useState<MessageKind | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [form, setForm] = useState<SuggestForm>(() => closedForm(initial.iDecide));
  const busyRef = useRef(false);
  const cardRef = useRef<GuestCard>(initial);
  const apply = useCallback((c: GuestCard) => { cardRef.current = c; setCard(c); }, []);

  const ended = useCallback((e: unknown): boolean => {
    if (!(e instanceof GuestCallError)) return false;
    if (e.code === "guest_token_invalid") { setBlocked("bad_token"); return true; }
    if (e.code === "link_gone") { setBlocked("gone"); return true; }
    return false;
  }, []);

  /** One change at a time. A refusal says why, and the page then shows the plan as it stands now. */
  const run = async (work: () => Promise<void>) => {
    if (busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      await work();
    } catch (e) {
      if (!ended(e)) {
        setError(e instanceof GuestCallError ? e.message : BROKE);
        if (e instanceof GuestCallError && e.status >= 400 && e.status < 500) await guestClient.card(code).then(apply, ended);
      }
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  };

  const [me, setMe] = useState<ReturnType<typeof signedInAs>>(null);
  const [self, setSelf] = useState<{ choice: SelfChoice; rev?: number } | null>(null);
  /** They said this browser's guest is someone else: nothing of that guest's is shown or used. */
  const [notMe, setNotMe] = useState(false);
  const card = me && notMe ? asStranger(held) : held;
  // eslint-disable-next-line react-hooks/set-state-in-effect -- the sign-in lives in browser storage, which the server cannot read
  useEffect(() => setMe(signedInAs()), [self]);

  const rev = card.iDecide?.rev ?? 0;
  const typed = () => name.trim() || undefined;
  /** Searching and suggesting need this browser to be on the plan. It is added with no answer yet. */
  const beHere = async () => {
    if (!cardRef.current.you) apply(await guestClient.joinWith(code, { state: "invited", rev }, typed()));
  };
  const answer = (state: "in" | "out") => signedInAs() ? setSelf({ choice: { kind: "answer", state }, rev }) : void run(async () => {
    apply(cardRef.current.you ? await guestClient.answer(code, state, rev) : await guestClient.joinWith(code, { state, rev }, typed()));
  });
  /** Read at the tap: someone signed in is never added as a nameless guest. The page then says what they can do. */
  const asGuest = (work: () => Promise<void>) => { const now = signedInAs(); if (now) setMe(now); else void run(work); };
  const find = () => asGuest(async () => {
    await beHere();
    const spots = await guestClient.spots(code, form.query.trim());
    setForm((f) => ({ ...f, spots }));
  });
  const suggest = (body: IDecideSuggest) => asGuest(async () => {
    await beHere();
    const next = await guestClient.suggest(code, body);
    apply(next);
    if (next.iDecide) setForm(closedForm(next.iDecide));
    setNotice("Your suggestion is in.");
  });
  const say = (text: string) => asGuest(async () => {
    await beHere();
    const next = await guestClient.sayWords(code, text);
    apply(next);
    if (next.iDecide) setForm(closedForm(next.iDecide));
    setNotice("Your suggestion is in.");
  });
  const deleteWords = () => void run(async () => {
    const next = await guestClient.deleteWords(code);
    apply(next);
    if (next.iDecide) setForm(closedForm(next.iDecide));
    setNotice("Your suggestion is deleted.");
  });
  const saveName = () => void run(async () => {
    apply(await guestClient.rename(code, name.trim()));
    setName("");
  });

  useEffect(() => {
    if (blocked) return;
    const id = window.setInterval(() => {
      if (document.visibilityState !== "visible" || busyRef.current) return;
      guestClient.card(code).then((c) => { if (!busyRef.current) apply(c); }, ended);
    }, POLL_MS);
    return () => window.clearInterval(id);
  }, [code, blocked, apply, ended]);

  if (blocked) return <Message kind={blocked} code={code} />;
  if (self) return <AsSelf code={code} {...self} notMe={notMe} onBack={() => { setSelf(null); void guestClient.card(code).then(apply, ended); }} />;
  if (!card.iDecide || card.status === "expired") return <Message kind={isEndedStatus(card.status) ? "ended" : "unavailable"} code={code} joined={card.you != null} />;
  // After the night the page is every other plan's: the album and the way to plan your own.
  if (card.status === "happened") return <ItsOn code={code} card={card} busy={null} error={error} name={name} setName={setName} onAnswer={answer} onSaveName={saveName} />;
  return (
    <IDecideView
      code={code} onCard={apply} onWords={say} onDeleteWords={deleteWords}
      card={card as IDecideCardData} busy={busy} error={error} notice={notice} name={name} form={form}
      onAnswer={answer} onForm={setForm} onFind={find} onSuggest={suggest} onName={setName} onSaveName={saveName}
      asYou={me ? <SignedInHere firstName={me.firstName} guest={card.you?.firstName ?? null} busy={busy} onMe={() => setSelf({ choice: { kind: "claim" } })} onNotMe={() => setNotMe(true)} /> : null}
    >
      {/* The bill outlasts the night: by the plan's status, not by the clock. */}
      {isDecidedStatus(card.status) && card.you ? <GuestSquareUpSection code={code} /> : null}
    </IDecideView>
  );
}
