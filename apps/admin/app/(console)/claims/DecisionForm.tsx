"use client";

import { useActionState } from "react";
import { decideClaim, type DecisionState } from "./actions.ts";

/** Approve or reject one claim. A reason is needed either way; it goes in the audit trail. */
export function DecisionForm(props: { claimId: string; needsPlace: boolean }) {
  const [state, act, pending] = useActionState<DecisionState, FormData>(decideClaim, {});
  return (
    <form action={act} data-testid="claim-decision" className="stack">
      <input type="hidden" name="claimId" value={props.claimId} />
      <div className="field">
        <label htmlFor="claim-reason">Reason (required, kept in the audit trail)</label>
        <textarea id="claim-reason" name="reason" required minLength={3} maxLength={500} rows={3} />
      </div>
      {props.needsPlace ? (
        <div className="field">
          <label htmlFor="claim-place">Place ID this claim is for (needed to approve)</label>
          <input id="claim-place" name="placeId" pattern="[0-9a-fA-F-]{36}" />
        </div>
      ) : null}
      <div className="row">
        <button type="submit" name="decision" value="verify" className="primary" disabled={pending}>
          Approve
        </button>
        <button type="submit" name="decision" value="reject" className="danger" disabled={pending}>
          Reject
        </button>
      </div>
      {state.message ? (
        <div className={`msg ${state.ok ? "ok" : "bad"}`} role={state.ok ? "status" : "alert"}>
          {state.message}
        </div>
      ) : null}
    </form>
  );
}
