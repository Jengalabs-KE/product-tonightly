"use client";

import { useState } from "react";
import { ActionForm } from "@/src/components/ActionForm.tsx";

const NEEDS_REASON = ["remove", "reject", "escalate"];

/** The decision on a request. Nothing is chosen for the person; Remove also needs a reason and a yes. */
export function TakedownActForm(props: { requestId: string; canHide: boolean; legalNotice: boolean }) {
  const [action, setAction] = useState("");
  const needsReason = NEEDS_REASON.includes(action);
  return (
    <ActionForm
      action="takedown.act"
      fixed={{ requestId: props.requestId }}
      submit={action === "remove" ? "Remove for good" : "Do it"}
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
      <div className="field">
        <label htmlFor="ta-reason">Reason (needed to remove, reject or escalate)</label>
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
