"use client";

import { useActionState } from "react";
import { openDocument, type DecisionState } from "./actions.ts";

/** One document of a claim. The button asks the server for a 2-minute signed link; each open is logged. */
export function DocumentOpen(props: { claimId: string; index: number; name: string }) {
  const [state, act, pending] = useActionState<DecisionState, FormData>(openDocument, {});
  return (
    <form action={act} className="row" data-testid="claim-document">
      <input type="hidden" name="claimId" value={props.claimId} />
      <input type="hidden" name="index" value={props.index} />
      <span>{props.name}</span>
      <button type="submit" disabled={pending}>
        Open
      </button>
      {state.message ? <span className="small" role="alert">{state.message}</span> : null}
    </form>
  );
}
