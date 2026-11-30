"use client";
// Plan chat (part of screen 23): newest at the bottom, Tilly and system notes marked.
import { useEffect, useRef, useState } from "react";
import type { ResponseOf } from "@tonightly/contracts";
import { Button, Text, TextField } from "@tonightly/ui-web";
import { clock } from "../lib/format";
import { errorText, useSession } from "../session/SessionProvider";
import { Card } from "./PlanSections";
import type { Plan } from "./words";

type Message = ResponseOf<"listMessages">["messages"][number];

export function Chat({ plan, meId, tick }: { plan: Plan; meId: string; tick: number }) {
  const { api } = useSession();
  const [messages, setMessages] = useState<Message[]>([]);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const box = useRef<HTMLDivElement>(null);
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
    if (!text.trim()) return;
    setBusy(true);
    setError(null);
    try {
      const r = await api.call("postMessage", { params: { planId: plan.id }, body: { body: text.trim() } });
      setMessages((m) => [...m, r.message]);
      setText("");
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card id="chat" title="Plan chat">
      <div className="c-chat" ref={box} aria-live="polite" aria-label="Messages">
        {messages.length ? messages.map((m) => {
          const mine = m.authorId === meId;
          const who = m.authorKind === "tilly" ? "Tilly" : m.authorKind === "system" ? "Tonightly" : mine ? "You" : names.get(m.authorId ?? "") ?? "Someone";
          return (
            <div key={m.id} className={mine ? "c-msg c-msg-me" : "c-msg"}>
              <Text variant="caption" color="muted" as="p">{who} · {clock(m.createdAt)}</Text>
              <Text variant="body" as="p">{m.body}</Text>
            </div>
          );
        }) : <Text variant="body" color="muted" as="p">No messages yet. Say hi to the crew.</Text>}
      </div>
      {plan.myState !== "out" && plan.status !== "cancelled" && plan.status !== "expired" ? (
        <form className="c-searchrow" style={{ marginTop: "0.75rem" }} onSubmit={(e) => { e.preventDefault(); void send(); }}>
          <TextField label="Message the crew" hideLabel placeholder="Message the crew" value={text} onChange={(e) => setText(e.target.value)} maxLength={2000} error={error ?? undefined} />
          <Button type="submit" size="sm" style={{ minHeight: 52 }} loading={busy} disabled={!text.trim()}>Send</Button>
        </form>
      ) : null}
    </Card>
  );
}
