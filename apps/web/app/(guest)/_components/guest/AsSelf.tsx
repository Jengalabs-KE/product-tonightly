"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { joinPlan } from "../../../../src/consumer/plan/joinPlan";
import { errorText, SessionProvider, useSession } from "../../../../src/consumer/session/SessionProvider";
import { answerAsSelf, type SelfChoice, type SelfResult, type SelfSaid } from "../../_lib/guest/asSelf";
import { guestClient } from "../../_lib/guest/client";
import { alreadyHere, IF_ADDED_NAME, IF_THATS_YOU } from "../../_lib/guest/signedIn";
import { removeLinkPlan } from "../../_lib/linkPlans";
import { Frame } from "./Frame";

type Props = { code: string; choice: SelfChoice; rev?: number; /** Said on the page already: this browser's guest is someone else. */ notMe?: boolean; onBack: () => void };

/** A signed-in person's tap: joins them as themself, saves the tap, and opens the plan in their account. */
export function AsSelf(props: Props) {
  return <SessionProvider><Join {...props} /></SessionProvider>;
}

export type SelfView = SelfResult | { kind: "busy" } | { kind: "failed"; message: string };

function Join({ code, choice, rev, notMe = false, onBack }: Props) {
  const { state, api, getToken } = useSession();
  const [view, setView] = useState<SelfView>({ kind: "busy" });
  const started = useRef(false);
  // The button "That's me" is the person's yes. Every other tap waits for the question.
  const said = useRef<SelfSaid>(choice.kind === "claim" ? { guestPlace: "mine" } : notMe ? { guestPlace: "not_mine" } : {});

  const go = useCallback(async (more?: SelfSaid) => {
    said.current = { ...said.current, ...more };
    setView({ kind: "busy" });
    try {
      const r = await answerAsSelf({
        join: (body) => joinPlan(getToken, body),
        api,
        currentRev: async () => (await guestClient.card(code)).iDecide?.rev,
        words: errorText,
      }, code, choice, rev, said.current);
      if (r.kind === "joined") {
        removeLinkPlan(code); // it is in their account now
        if (r.note === null) { window.location.assign(`/plans/${r.planId}`); return; }
      }
      setView(r);
    } catch (e) {
      setView({ kind: "failed", message: errorText(e) });
    }
  }, [api, getToken, code, choice, rev]);

  useEffect(() => {
    if (state.status === "loading" || started.current) return;
    started.current = true;
    void go();
  }, [state.status, go]);

  return <SelfScreen view={view} onGo={(more) => void go(more)} onBack={onBack} />;
}

const NOT_ON = {
  nothing_to_cancel: "You're not on this plan yet, so there is nothing to cancel.",
  request_withdrawn: "You're not asking to join this plan any more.",
  no_guest_place: "There is nothing left here to move to your account. Have a look at the plan, then answer.",
};

/** Plain: props in, words out. */
export function SelfScreen({ view, onGo, onBack }: { view: SelfView; onGo: (more?: SelfSaid) => void; onBack: () => void }) {
  const back = <button type="button" className="pg-btn pg-btn--plain" onClick={onBack}>Back to the plan</button>;
  return (
    <Frame>
      <div className="pg-section pg-pad" data-testid="as-self">
        {view.kind === "busy" ? (
          <p className="pg-note" role="status">Adding you to the plan…</p>
        ) : view.kind === "joined" ? (
          <>
            <p className="pg-note" role="status">{view.note}</p>
            <div className="pg-center"><a className="pg-btn" href={`/plans/${view.planId}`}>Open the plan</a></div>
          </>
        ) : view.kind === "asked" ? (
          <p className="pg-note" role="status">Asked to join. The organiser lets people in one by one; the plan shows up in your Plans once they do, and you count as coming.{view.voted ? " Your vote wasn't saved, so vote then." : ""}</p>
        ) : view.kind === "whose" ? (
          <div data-testid="whose-place">
            <h1 className="pg-h2">Is that you?</h1>
            <p className="pg-sub">{alreadyHere(view.name)} {view.added ? IF_ADDED_NAME : IF_THATS_YOU}</p>
            <div className="pg-center">
              <button type="button" className="pg-btn" onClick={() => onGo({ guestPlace: "mine", added: view.added })}>Yes, that&apos;s me</button>
              <button type="button" className="pg-btn pg-btn--tinted" onClick={() => onGo({ guestPlace: "not_mine" })}>No, I&apos;m someone else</button>
              {back}
            </div>
          </div>
        ) : view.kind === "not_on" ? (
          <>
            <p className="pg-note" role="status">{view.note ?? NOT_ON[view.why]}</p>
            <div className="pg-center">{back}</div>
          </>
        ) : view.kind === "leave" ? (
          <>
            <h1 className="pg-h2">Leave {view.organiser ? `${view.organiser}'s plan` : "the first plan"}?</h1>
            <p className="pg-sub">This plan was made from one you&apos;re already in. You can be in one of them.</p>
            <div className="pg-center">
              <button type="button" className="pg-btn" onClick={() => onGo({ leaveFirst: true })}>Leave it and join this one</button>
              <button type="button" className="pg-btn pg-btn--plain" onClick={onBack}>Stay in the first plan</button>
            </div>
          </>
        ) : view.kind === "changed" ? (
          <>
            <p className="pg-note" role="alert">The plan changed while you were looking. Have a look, then answer.</p>
            <div className="pg-center">{back}</div>
          </>
        ) : (
          <>
            <p className="pg-error" role="alert">{view.message}</p>
            <div className="pg-center"><button type="button" className="pg-btn" onClick={() => onGo()}>Try again</button>{back}</div>
          </>
        )}
      </div>
    </Frame>
  );
}
