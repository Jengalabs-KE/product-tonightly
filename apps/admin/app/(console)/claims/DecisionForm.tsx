"use client";

import { useActionState } from "react";
import { decideClaim, type DecisionState } from "./actions.ts";

function Message({ state }: { state: DecisionState }) {
  if (!state.message) return null;
  return (
    <div className={`msg ${state.ok ? "ok" : "bad"}`} role={state.ok ? "status" : "alert"}>
      {state.message}
    </div>
  );
}

/**
 * What the curator sees. A pending claim shows the form. A decided claim shows no form, only that it
 * cannot be decided again, and the message from the decision just made (none after a reload).
 */
export function DecisionView(props: {
  claimId: string;
  needsPlace: boolean;
  needsCheck: boolean;
  status: string;
  state: DecisionState;
  pending: boolean;
  action: (formData: FormData) => void;
}) {
  const { state, pending } = props;
  if (props.status !== "pending") {
    return (
      <div className="stack">
        <p>This claim is {props.status}. It cannot be decided again.</p>
        <Message state={state} />
      </div>
    );
  }
  return (
    <form action={props.action} data-testid="claim-decision" className="stack">
      <input type="hidden" name="claimId" value={props.claimId} />
      <div className="field">
        <label htmlFor="claim-reason">Reason (required, kept in the audit trail)</label>
        <textarea id="claim-reason" name="reason" required minLength={3} maxLength={500} rows={3} defaultValue={state.typed?.reason} />
      </div>
      {props.needsPlace ? (
        <div className="field">
          <label htmlFor="claim-place">Place ID this claim is for (needed to approve)</label>
          <input id="claim-place" name="placeId" pattern="[0-9a-fA-F\-]{36}" defaultValue={state.typed?.placeId} />
        </div>
      ) : null}
      {props.needsCheck ? (
        <div className="field">
          <label>
            <input type="checkbox" name="checkedAnotherWay" value="yes" defaultChecked={state.typed?.checkedAnotherWay} aria-describedby="claim-check-help" /> I checked this another way
          </label>
          <p id="claim-check-help" className="small muted">
            Needed to approve this claim. Say how you checked in the reason, for example that you phoned the number on the venue&apos;s own website.
          </p>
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
      <Message state={state} />
    </form>
  );
}

/**
 * Approve or reject one claim. A reason is needed either way; it goes in the audit trail.
 * The page always renders this component in the same place, so its state (the confirmation) survives
 * the page refresh that follows a decision, when the status is no longer pending.
 */
export function DecisionForm(props: { claimId: string; needsPlace: boolean; needsCheck: boolean; status: string }) {
  const [state, act, pending] = useActionState<DecisionState, FormData>(decideClaim, {});
  return <DecisionView {...props} state={state} pending={pending} action={act} />;
}
