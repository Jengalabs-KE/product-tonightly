"use client";
// The send sheet of an "I decide" plan (plan/25). It opens by itself with the message written; the
// person sends it. Plansy has no way to post into a chat, and nothing here may read as if it did.
import { useEffect, useState } from "react";
import { iDecideMessage, iDecidePath, type IDecideFacts } from "@tonightly/contracts";
import { Text } from "@tonightly/ui-web/v2";
import { browserSiteUrl, useSiteUrl } from "../lib/useSiteUrl";
import { ActionButton, LinkButton, Notice, Sheet } from "./kit";
import { waShareUrl } from "./PlanSections";

export type SendHow = "ask" | "on" | "changed" | "off" | "back";

/** The first ask uses the plan's own link. An update has its own, so the chat draws a new picture. */
export const sendText = (linkCode: string, facts: IDecideFacts, how: SendHow, site: string = browserSiteUrl()): string =>
  iDecideMessage(facts, `${site}${iDecidePath(linkCode, how === "ask" && facts.changed === null ? undefined : facts.rev)}`, how);

/** What to send when the person opens the sheet again later: how the plan stands now. */
export function sendNow(facts: IDecideFacts): SendHow {
  if (facts.phase === "off") return "off";
  if (facts.phase === "on") return "on";
  return facts.changed ? "changed" : "ask";
}

export function SendToGroup({ how, facts, linkCode, venue = [], onClose }: { how: SendHow | null; facts: IDecideFacts; linkCode: string; venue?: string[]; onClose: () => void }) {
  const [copied, setCopied] = useState<"yes" | "failed" | null>(null);
  const [canShare, setCanShare] = useState(false);
  const site = useSiteUrl();
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- only the browser knows; the server render cannot
    setCanShare(typeof navigator.share === "function");
  }, []);
  if (!how) return null;
  const text = sendText(linkCode, facts, how, site);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied("yes");
    } catch {
      setCopied("failed");
    }
  };
  const close = () => { setCopied(null); onClose(); };
  return (
    <Sheet open title={how === "ask" ? "Send it to your group" : "Tell your group"} onClose={close}>
      <p className="plw-message t-body-lg" data-testid="send-text">{text}</p>
      <Text variant="footnote" color="muted" as="p">Nothing is sent until you send it yourself. You pick the chat.</Text>
      <LinkButton href={waShareUrl(text)} icon="chat-circle-text" full external>Open WhatsApp</LinkButton>
      <div className="plw-row plw-center">
        <ActionButton kind="tinted" onClick={() => void copy()}>{copied === "yes" ? "Copied" : "Copy"}</ActionButton>
        {canShare ? <ActionButton kind="tinted" onClick={() => void navigator.share({ text }).catch(() => undefined)}>Another app</ActionButton> : null}
      </div>
      <div role="status">{copied === "failed" ? <Notice tone="warning">Your browser didn&apos;t let us copy. Press and hold the message to copy it.</Notice> : null}</div>
      {venue.map((v) => (
        <div key={v} className="plw-stack">
          <Text variant="label" as="p">Tell the venue too. Plansy doesn&apos;t.</Text>
          <p className="plw-message t-body">{v}</p>
        </div>
      ))}
    </Sheet>
  );
}
