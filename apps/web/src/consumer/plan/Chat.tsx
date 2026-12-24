"use client";
// Plan chat (part of screen 23): newest at the bottom, Tilly and system notes marked.
import { useEffect, useRef, useState } from "react";
import type { ResponseOf } from "@tonightly/contracts";
import { Text } from "@tonightly/ui-web/v2";
import { clock } from "../lib/format";
import { errorText, useSession } from "../session/SessionProvider";
import { authorLabel, isMine } from "./chatMine";
import { sendId, type SendRef } from "./sendId";
import { ActionButton, Card, TextField } from "./kit";
import type { Plan } from "./words";

type Message = ResponseOf<"listMessages">["messages"][number];

/** `initial` starts the chat with messages (tests and the screenshot script); pages never pass it. */
export function Chat({ plan, meId, tick, initial }: { plan: Plan; meId: string; tick: number; initial?: { messages?: Message[] } }) {
  const { api } = useSession();
  const [messages, setMessages] = useState<Message[]>(initial?.messages ?? []);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const box = useRef<HTMLDivElement>(null);
  const unanswered: SendRef = useRef(null);
  const names = new Map(plan.members.map((m) => [m.userId, m.firstName ?? "Guest"]));

  useEffect(() => {
    let gone = false;
    api.call("listMessages", { params: { planId: plan.id }, query: { limit: 50 } }).then((r) => !gone && setMessages([...r.messages].reverse()), () => undefined);
    return () => { gone = true; };
  }, [api, plan.id, tick]);
  useEffect(() => {
    box.current?.scrollTo({ top: box.current.scrollHeight });
  }, [messages.length]);

  const send = async () => {
    const words = text.trim();
    if (!words) return;
    setBusy(true);
    setError(null);
    try {
      const r = await api.call("postMessage", { params: { planId: plan.id }, body: { body: words, clientId: sendId(unanswered, words) } });
      unanswered.current = null;
      // A second try may answer with a line the chat has read back already.
      setMessages((m) => [...m.filter((x) => x.id !== r.message.id), r.message]);
      setText("");
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card id="chat" title="Plan chat">
      <div className="plw-chat" ref={box} aria-live="polite" aria-label="Messages">
        {messages.length ? messages.map((m) => {
          const mine = isMine(m, meId);
          const who = authorLabel(m, meId, names);
          return (
            <div key={m.id} className={mine ? "plw-msg plw-msg-me" : "plw-msg"}>
              <Text variant="footnote" color="muted" as="p">{who} · {clock(m.createdAt)}</Text>
              <p className="plw-bub t-body">{m.body}</p>
            </div>
          );
        }) : <Text variant="body" color="muted" as="p">No messages yet. Say hi to the crew.</Text>}
      </div>
      {plan.myState !== "out" && plan.status !== "cancelled" && plan.status !== "expired" ? (
        <form className="plw-formrow plw-gap-top" onSubmit={(e) => { e.preventDefault(); void send(); }}>
          <TextField label="Message the crew" hideLabel placeholder="Message the crew" value={text} onChange={(e) => setText(e.target.value)} maxLength={2000} error={error ?? undefined} />
          <ActionButton type="submit" kind="tinted" loading={busy} disabled={!text.trim()}>Send</ActionButton>
        </form>
      ) : null}
    </Card>
  );
}
