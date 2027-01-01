"use client";

import { useEffect, useState, type CSSProperties, type ReactNode } from "react";
import { isMadeUpVenueName, MADE_UP_VENUE } from "@tonightly/contracts";
import { markPromptSeen, promptSeen, browserStore } from "../../_lib/prompt";
import { isPast } from "../../../../src/consumer/lib/night";
import { closesLine, guestPlus, guestStage, heroMeta, heroTitle, namesLine, optionLetter } from "../../_lib/guest/present";
import { type GuestCard, type GuestOption, type VoteValue } from "../../_lib/guest/contract";
import { CheckIcon, CloseIcon, PhoneIcon } from "./Icons";
import { Logo } from "./Logo";

const initial = (name: string): string => (Array.from(name.trim())[0] ?? "?").toLocaleUpperCase();

/** A calm avatar: the first letter on grey (the design uses initials only as a fallback). */
export function Avatar({ name, size = 26, onPhoto = false }: { name: string; size?: number; onPhoto?: boolean }) {
  return (
    <span className={onPhoto ? "pg-avatar" : "pg-avatar pg-avatar--plain"} style={{ width: size, height: size, fontSize: Math.max(12, Math.round(size * 0.46)) }} aria-hidden>
      {initial(name)}
    </span>
  );
}

/** A photo from the API, as a background. Only https addresses; anything else falls back to the calm tile. */
const photoStyle = (url: string | null): CSSProperties | undefined =>
  url && /^https:\/\//i.test(url) ? { backgroundImage: `url("${url.replace(/["\\\n\r]/g, "")}")` } : undefined;

/** The poster: the leading place's photo (or the night colours), the organiser, the plan, who is in. */
export function Hero({ card, photo }: { card: GuestCard; photo: string | null }) {
  return (
    <section className="pg-hero" style={photoStyle(photo)} aria-labelledby="pg-title">
      <div className="pg-hero-top">
        <Logo height={22} tone="white" />
        <span className="pg-bar-note">No app needed</span>
      </div>
      {card.organiser ? (
        <p className="pg-hero-by"><Avatar name={card.organiser} onPhoto /><span>{card.organiser}&apos;s plan</span></p>
      ) : null}
      <h1 className="pg-hero-title" id="pg-title">{heroTitle(card)}</h1>
      <p className="pg-hero-meta">{heroMeta(card)}</p>
    </section>
  );
}

/** The organiser this guest knew has gone (they deleted their account) and someone else runs the plan. */
export function NewOrganiser({ card }: { card: GuestCard }) {
  if (!card.newOrganiser) return null;
  return <p className="pg-note" role="status" data-testid="new-organiser" style={{ marginBottom: 12 }}>This plan has a new organiser{card.organiser ? `: ${card.organiser}` : ""}.</p>;
}

/** A place's photo. Without one there is no box: an empty one helps nobody choose (F16). */
export function Thumb({ url }: { url: string | null }) {
  const style = photoStyle(url);
  return style ? <span className="pg-thumb" style={style} aria-hidden /> : null;
}

function CountLine({ o, simple }: { o: GuestOption; simple: boolean }) {
  if (!o.counts) return null;
  if (simple) return <p className="pg-opt-count">{o.counts.in} in</p>;
  return <p className="pg-tally">{o.counts.in} in · {o.counts.maybe} maybe · {o.counts.pass} pass</p>;
}

type OptionsProps = {
  /** As the guest has marked them (`markedOptions`): a tap shows before it is saved. */
  options: readonly GuestOption[];
  onVote: (pitchId: string, value: VoteValue) => void;
  /** A vote that did not save, said in its place's row. */
  failed?: { pitchId: string; text: string } | null;
};

const FailedLine = ({ text }: { text: string }) => <p className="pg-error pg-opt-failed" role="alert">{text}</p>;

/** Simple mode: one tap on a place is both "I'm in" and the pick. */
export function SimpleOptions({ options, onVote, failed }: OptionsProps) {
  return (
    <ul className="pg-stack" style={{ listStyle: "none", padding: 0 }} aria-label="Places">
      {options.map((o, i) => (
        <li key={o.pitchId} className={o.picked ? "pg-opt pg-opt--picked" : "pg-opt"}>
          <Thumb url={o.photoUrl} />
          <div className="pg-opt-body">
            <p className="pg-opt-name">{optionLetter(i)}) {o.name}</p>
            {isMadeUpVenueName(o.name) ? <p className="pg-opt-meta">{MADE_UP_VENUE}</p> : null}
            {o.meta ? <p className="pg-opt-meta">{o.meta}</p> : null}
            <CountLine o={o} simple />
          </div>
          {o.gone ? null : (
            <button
              type="button"
              className={o.picked ? "pg-btn pg-btn--sm pg-btn--done" : "pg-btn pg-btn--sm pg-btn--tinted"}
              aria-pressed={o.picked}
              aria-label={o.picked ? `Your pick: ${o.name}` : `I'm in, ${o.name}`}
              onClick={() => (o.picked ? undefined : onVote(o.pitchId, "in"))}
            >
              {o.picked ? <><CheckIcon size={18} /> Picked</> : "I'm in"}
            </button>
          )}
          {failed?.pitchId === o.pitchId ? <FailedLine text={failed.text} /> : null}
        </li>
      ))}
    </ul>
  );
}

const VOTE_LABEL: Record<VoteValue, string> = { in: "In", maybe: "Maybe", pass: "Pass" };

/** The open vote: In, Maybe or Pass on each place. Saved on every tap. */
export function VoteOptions({ options, onVote, failed }: OptionsProps) {
  return (
    <ul className="pg-stack" style={{ listStyle: "none", padding: 0 }} aria-label="Places">
      {options.map((o, i) => (
        <li key={o.pitchId} className="pg-opt pg-opt--vote">
          <Thumb url={o.photoUrl} />
          <div className="pg-opt-body">
            <p className="pg-opt-name">{optionLetter(i)}) {o.name}</p>
            {isMadeUpVenueName(o.name) ? <p className="pg-opt-meta">{MADE_UP_VENUE}</p> : null}
            {o.meta ? <p className="pg-opt-meta">{o.meta}</p> : null}
            <CountLine o={o} simple={false} />
          </div>
          {o.gone ? null : (
            <div className="pg-votes" role="group" aria-label={`Your vote on ${o.name}`}>
              {(["in", "maybe", "pass"] as const).map((v) => (
                <button
                  key={v}
                  type="button"
                  className="pg-vote"
                  data-v={v}
                  aria-pressed={o.mine === v}
                  aria-label={`${VOTE_LABEL[v]} on ${o.name}`}
                  onClick={() => (o.mine === v ? undefined : onVote(o.pitchId, v))}
                >
                  {v === "in" && o.mine === v ? <CheckIcon size={18} /> : null}{VOTE_LABEL[v]}
                </button>
              ))}
            </div>
          )}
          {failed?.pitchId === o.pitchId ? <FailedLine text={failed.text} /> : null}
        </li>
      ))}
    </ul>
  );
}

const SWAP_WAIT_MS = 500;

/**
 * Are you coming? In, or can't. Used for the open vote, RSVP plans and locked plans.
 * While an answer is being saved its button is marked; the words above change once the server has it.
 */
export function ComingPanel({ card, saving, onAnswer, heading = "Are you coming?" }: { card: GuestCard; saving: "in" | "out" | null; onAnswer: (s: "in" | "out") => void; heading?: string }) {
  const state = card.you?.state ?? "invited";
  // Saving an answer swaps the button for its opposite on the same spot. A second tap meant for the old
  // one must not undo the first, so the new one waits half a second.
  const [settled, setSettled] = useState(state);
  const justSwapped = settled !== state;
  useEffect(() => {
    if (!justSwapped) return;
    const id = window.setTimeout(() => setSettled(state), SWAP_WAIT_MS);
    return () => window.clearTimeout(id);
  }, [state, justSwapped]);
  const button = (to: "in" | "out", rest: string, label: ReactNode) => (
    <button
      type="button"
      className={saving === to ? `pg-btn ${rest} pg-btn--${to === "in" ? "done" : "out"}` : `pg-btn ${rest}`}
      aria-pressed={saving === to || undefined}
      aria-disabled={justSwapped || undefined}
      onClick={() => (justSwapped ? undefined : onAnswer(to))}
    >
      {label}
    </button>
  );
  return (
    <div className="pg-panel" data-testid="coming">
      <p className="pg-label" role="status" aria-live="polite">
        {state === "in" ? "You're coming" : state === "out" ? "You can't make it" : heading}
      </p>
      {state === "in" ? (
        <div className="pg-center">{button("out", "pg-btn--plain", "I can't make it")}</div>
      ) : state === "out" ? (
        <div className="pg-center">{button("in", "pg-btn--plain", "Actually, I'm coming")}</div>
      ) : (
        <div className="pg-ask">
          {button("in", saving === "out" ? "pg-btn--sm pg-btn--tinted" : "pg-btn--sm", saving === "in" ? <><CheckIcon size={18} /> I&apos;m coming</> : "I'm coming")}
          {button("out", "pg-btn--sm pg-btn--tinted", "I can't make it")}
        </div>
      )}
    </div>
  );
}

/** Who is coming: first names, only for a guest who is in. */
export function WhoIn({ card }: { card: GuestCard }) {
  if (!card.names || card.names.length === 0) return null;
  const plus = guestPlus(card.plusGuests);
  const line = namesLine(card.names);
  const stage = guestStage(card);
  return (
    <div className="pg-panel" data-testid="who-in">
      <div className="pg-who">
        <span className="pg-faces" aria-hidden>
          {card.names.slice(0, 5).map((n, i) => <Avatar key={`${n}-${i}`} name={n} size={32} />)}
        </span>
        <div className="pg-grow">
          <p className="pg-label">{stage === "started" ? "Who's in" : !isPast(stage) ? "Who's coming" : card.status === "happened" ? "Who came" : "Who was in"}</p>
          <p className="pg-sub">{line}{plus ? ` · ${plus}` : ""}</p>
        </div>
      </div>
    </div>
  );
}

/** A light "get the app" nudge, once per plan in this browser, only after the guest is in. */
export function Nudge({ planId }: { planId: string }) {
  const [show, setShow] = useState(false);
  useEffect(() => {
    // Storage is read after load, so the server and the first browser render agree (nothing shown).
    if (!promptSeen(planId, browserStore())) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- storage lives in the browser, outside React; the server render cannot know it
      setShow(true);
      markPromptSeen(planId, browserStore());
    }
  }, [planId]);
  if (!show) return null;
  // There is no app to get until a link to one is set.
  const app = process.env.NEXT_PUBLIC_GET_APP_URL;
  return (
    <aside className="pg-nudge" data-testid="nudge" aria-label={app ? "Get the app" : "Plan your own night"}>
      <PhoneIcon />
      <p className="pg-nudge-text">{app ? "Plan your own nights with the Plansy app." : "Plan your own nights on Plansy."}</p>
      <a className="pg-link" href={app || "/"}>{app ? "Get the app" : "Plan your own night"}</a>
      <button type="button" className="pg-x" aria-label="Not now" onClick={() => setShow(false)}><CloseIcon /></button>
    </aside>
  );
}

/** Optional name: "So the crew knows it's you". Controlled, so the Done button can save it too. */
export function NameField({ value, onChange, onSave, saving, inPanel = false, hint = "So the crew knows it's you" }: { value: string; onChange: (v: string) => void; onSave?: () => void; saving?: boolean; inPanel?: boolean; hint?: string }) {
  const typed = value.trim().length > 0;
  return (
    <form
      className={inPanel ? "pg-panel" : undefined}
      onSubmit={(e) => {
        e.preventDefault();
        if (typed && onSave) onSave();
      }}
    >
      <label className="pg-label" htmlFor="pg-name">Add your name? <span>Optional</span></label>
      <input
        id="pg-name"
        className="pg-input"
        value={value}
        maxLength={40}
        autoComplete="given-name"
        enterKeyHint="done"
        placeholder={hint}
        onChange={(e) => onChange(e.target.value)}
      />
      {onSave && typed ? (
        <div className="pg-center"><button type="submit" className="pg-btn pg-btn--sm pg-btn--tinted" disabled={saving}>Save name</button></div>
      ) : null}
    </form>
  );
}

export { closesLine };
