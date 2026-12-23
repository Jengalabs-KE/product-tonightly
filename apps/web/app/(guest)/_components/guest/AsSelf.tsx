"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { joinPlan } from "../../../../src/consumer/plan/joinPlan";
import { errorText, SessionProvider, useSession } from "../../../../src/consumer/session/SessionProvider";
import { answerAsSelf, type SelfChoice, type SelfResult } from "../../_lib/guest/asSelf";
import { guestClient } from "../../_lib/guest/client";
import { removeLinkPlan } from "../../_lib/linkPlans";
import { Frame } from "./Frame";

type Props = { code: string; choice: SelfChoice; rev?: number; onBack: () => void };

/** A signed-in person's tap: joins them as themself, saves the tap, and opens the plan in their account. */
export function AsSelf(props: Props) {
  return <SessionProvider><Join {...props} /></SessionProvider>;
}

export type SelfView = SelfResult | { kind: "busy" } | { kind: "failed"; message: string };

function Join({ code, choice, rev, onBack }: Props) {
  const { state, api, getToken } = useSession();
  const [view, setView] = useState<SelfView>({ kind: "busy" });
  const started = useRef(false);

  const go = useCallback(async (leaveFirst?: boolean) => {
    setView({ kind: "busy" });
    try {
      const r = await answerAsSelf({
        join: (body) => joinPlan(getToken, body),
        api,
        currentRev: async () => (await guestClient.card(code)).iDecide?.rev,
        words: errorText,
      }, code, choice, rev, leaveFirst);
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

  return <SelfScreen view={view} onGo={(leave) => void go(leave)} onBack={onBack} />;
}

/** Plain: props in, words out. */
export function SelfScreen({ view, onGo, onBack }: { view: SelfView; onGo: (leaveFirst?: boolean) => void; onBack: () => void }) {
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
          <p className="pg-note" role="status">Asked to join. The organiser lets people in one by one; the plan shows up in your Plans once they do.</p>
        ) : view.kind === "leave" ? (
          <>
            <h1 className="pg-h2">Leave {view.organiser ? `${view.organiser}'s plan` : "the first plan"}?</h1>
            <p className="pg-sub">This plan was made from one you&apos;re already in. You can be in one of them.</p>
            <div className="pg-center">
              <button type="button" className="pg-btn" onClick={() => onGo(true)}>Leave it and join this one</button>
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
