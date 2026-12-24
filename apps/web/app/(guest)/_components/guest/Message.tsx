"use client";

import { useState } from "react";
import { guestClient } from "../../_lib/guest/client";
import { Frame } from "./Frame";
import { LinkOffIcon } from "./Icons";
import { MyDataLink } from "./MyDataLink";

export type MessageKind = "gone" | "bad_token" | "unavailable" | "ended" | "called_off";

const COPY: Record<MessageKind, { title: string; text: string }> = {
  gone: { title: "This link has expired.", text: "Ask whoever sent it for a new one." },
  bad_token: {
    title: "Your spot on this plan has ended",
    text: "The organiser may have reset the link or removed you. Ask them for the new link. If the link still works, you can start again as a new guest.",
  },
  unavailable: { title: "We can't open this right now", text: "That didn't work on our side. Try again in a moment." },
  ended: { title: "This plan has ended", text: "It's over, so there's nothing left to answer." },
  called_off: { title: "This plan was called off", text: "There's nothing left to answer." },
};

/**
 * One calm message with no plan data in it: an expired link, a wrong token, an outage, an ended plan. A
 * called-off plan also says who called it off (`by`), when the link may name them.
 */
export function Message({ kind, code, by = null, joined = false }: { kind: MessageKind; code: string; by?: string | null; /** This browser is on the plan. */ joined?: boolean }) {
  const { title } = COPY[kind];
  const text = kind === "called_off" && by ? `${by} called it off. ${COPY[kind].text}` : COPY[kind].text;
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  async function startAgain() {
    setBusy(true);
    setProblem(null);
    try {
      await guestClient.forget(code);
      window.location.reload();
    } catch {
      setBusy(false);
      setProblem("That didn't work. Check your connection and try again.");
    }
  }

  return (
    <Frame>
      <section className="pg-msg" role={kind === "unavailable" ? "alert" : "status"} data-testid={`msg-${kind}`}>
        <span className="pg-msg-icon"><LinkOffIcon /></span>
        <h1 className="pg-h2">{title}</h1>
        <p className="pg-lead">{text}</p>
        {kind === "bad_token" ? (
          <button type="button" className="pg-btn pg-btn--tinted" onClick={() => void startAgain()} disabled={busy}>Start again as a new guest</button>
        ) : null}
        {kind === "unavailable" ? (
          <button type="button" className="pg-btn pg-btn--tinted" onClick={() => window.location.reload()}>Try again</button>
        ) : null}
        {kind === "gone" || kind === "called_off" ? <a className="pg-btn" href="/">See what&apos;s on in Nairobi</a> : null}
        {problem ? <p className="pg-error" role="alert">{problem}</p> : null}
        {joined && (kind === "ended" || kind === "called_off") ? <MyDataLink code={code} /> : null}
      </section>
    </Frame>
  );
}
