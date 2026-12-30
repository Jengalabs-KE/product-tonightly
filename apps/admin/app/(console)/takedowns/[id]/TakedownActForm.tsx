"use client";

import { useState } from "react";
import { ActionForm } from "@/src/components/ActionForm.tsx";

const NEEDS_REASON = ["remove", "correct", "reject", "escalate"];

/** The button says what it will do, once something is chosen. */
const BUTTON: Record<string, string> = {
  "": "Confirm",
  hide: "Hide now",
  remove: "Remove for good",
  correct: "Mark as corrected",
  reject: "Reject the request",
  escalate: "Mark for the founder",
};

/** The decision on a request. Nothing is chosen for the person; all but Hide need a reason, and Remove a yes. */
export function TakedownActForm(props: { requestId: string; canHide: boolean; legalNotice: boolean }) {
  const [action, setAction] = useState("");
  const needsReason = NEEDS_REASON.includes(action);
  return (
    <ActionForm
      action="takedown.act"
      fixed={{ requestId: props.requestId }}
      submit={BUTTON[action] ?? "Confirm"}
      variant={action === "remove" ? "danger" : "primary"}
      confirm={action === "remove" ? "Remove the listings on this request for good? This cannot be undone." : undefined}
      onDone={() => setAction("")}
      testId="takedown-act"
    >
      <div className="field">
        <label htmlFor="ta-action">Action</label>
        <select id="ta-action" name="action" required value={action} onChange={(e) => setAction(e.target.value)}>
          <option value="">Choose what to do</option>
          {props.canHide ? <option value="hide">Hide now</option> : null}
          <option value="remove">Remove (final)</option>
          <option value="correct">Corrected (fixed in the editors)</option>
          <option value="reject">Reject, with a reason{props.legalNotice ? " (founder only)" : ""}</option>
          <option value="escalate">Escalate to the founder</option>
        </select>
      </div>
      {action === "escalate" ? <p className="small">No message goes out. Mark it, and tell them today.</p> : null}
      <div className="field">
        <label htmlFor="ta-reason">Reason (needed for all but Hide)</label>
        <input id="ta-reason" name="reason" required={needsReason} minLength={3} maxLength={500} />
      </div>
      <div className="field">
        <label htmlFor="ta-opt">Never read again (optional)</label>
        <input id="ta-opt" name="optoutPattern" placeholder="domain, handle, venue or link" />
      </div>
      <div className="field">
        <label htmlFor="ta-scope">Opt-out scope</label>
        <select id="ta-scope" name="optoutScope" defaultValue="">
          <option value="">—</option>
          <option value="domain">Domain</option>
          <option value="handle">Handle</option>
          <option value="venue">Venue</option>
          <option value="url">One link</option>
        </select>
      </div>
    </ActionForm>
  );
}
