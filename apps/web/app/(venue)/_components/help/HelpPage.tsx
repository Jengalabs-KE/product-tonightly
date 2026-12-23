"use client";
/** V8: remove or correct. Each request starts the 24-hour clock (takedown_requests.due_at). */
import { useCallback, useEffect, useState } from "react";
import { Badge, Button, Notice, Text, TextField } from "@tonightly/ui-web";
import { landingUrl } from "../../_lib/config";
import { errorText, isNotOpen } from "../../_lib/errors";
import { ago, dueIn } from "../../_lib/format";
import { REQUEST_KINDS, requestLabel, requestStatus } from "../../_lib/labels";
import { useVenueSession } from "../../_lib/session";
import type { RequestKind, VenueRequest } from "../../_lib/types";
import { useVenueArea } from "../VenueArea";
import { Loading, OpensSoon, Section, Status, TextArea } from "../ui";
import { onRadioKeys, radioTab } from "../../_lib/radios";

export function HelpPage() {
  const { venue } = useVenueSession();
  const { placeId, canEdit } = useVenueArea();
  const [list, setList] = useState<VenueRequest[] | null>(null);
  const [closed, setClosed] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [kind, setKind] = useState<RequestKind | null>(null);
  const [detail, setDetail] = useState("");
  const [link, setLink] = useState("");
  const [busy, setBusy] = useState(false);
  const [state, setState] = useState<{ kind: "idle" } | { kind: "saved"; text: string } | { kind: "error"; text: string }>({ kind: "idle" });
  const [now, setNow] = useState(() => Date.now());

  const load = useCallback(async () => {
    try {
      setList((await venue("listVenueRequests", { params: { placeId } })).requests);
    } catch (e) {
      if (isNotOpen(e)) setClosed(true);
      else setError(errorText(e));
    }
  }, [venue, placeId]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
    const t = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(t);
  }, [load]);

  async function send() {
    if (!kind) return setState({ kind: "error", text: "Pick what you want us to do." });
    if (detail.trim().length < 10) return setState({ kind: "error", text: "Tell us a little more, so we can act on it." });
    if (link.trim() && !/^https:\/\//.test(link.trim())) return setState({ kind: "error", text: "Paste the full link, starting with https://" });
    setBusy(true);
    setState({ kind: "idle" });
    try {
      const r = await venue("createVenueRequest", { params: { placeId }, body: { kind, detail: detail.trim(), ...(link.trim() ? { link: link.trim() } : {}) } });
      setList((l) => [r.request, ...(l ?? [])]);
      setKind(null);
      setDetail("");
      setLink("");
      setState({ kind: "saved", text: "Sent. We act on it within 24 hours. You'll see the answer here." });
    } catch (e) {
      setState({ kind: "error", text: errorText(e) });
    } finally {
      setBusy(false);
    }
  }

  if (closed) {
    return (
      <div className="v-stack">
        <OpensSoon what="Remove-or-correct requests" />
        <Text variant="body" as="p">Need something removed or corrected now? Use the <a href={landingUrl("/takedown/")} target="_blank" rel="noopener noreferrer">public form</a> on our site. A person on our team acts on it within 24 hours.</Text>
      </div>
    );
  }
  return (
    <div className="v-stack">
      <Section title="Remove or correct" intro="For things you can't change yourself. A person on our team acts on each request within 24 hours.">
        {canEdit ? (
          <>
            <div className="v-options" role="radiogroup" aria-label="What do you need?" onKeyDown={onRadioKeys}>
              {REQUEST_KINDS.map((k, i) => (
                <button key={k.kind} type="button" role="radio" aria-checked={kind === k.kind} tabIndex={radioTab(kind === k.kind, !kind, i === 0)} className={`v-option v-option-sm${kind === k.kind ? " v-option-on" : ""}`} onClick={() => setKind(k.kind)}>
                  <span className="tn-grow"><Text variant="label" as="span" className="v-block">{k.label}</Text><Text variant="caption" color="muted" as="span">{k.hint}</Text></span>
                  <span className="v-radio" aria-hidden />
                </button>
              ))}
            </div>
            {kind ? (
              <div className="v-stack-sm">
                <TextArea label="What should we do?" rows={3} max={1000} value={detail} onChange={(e) => setDetail(e.target.value)}
                  placeholder={kind === "correct_details" ? "The pin is on the wrong side of Waiyaki Way. We're at the Woodvale Grove end." : "Tell us which one and why."} />
                <TextField label="Link (optional)" type="url" inputMode="url" placeholder="https://" value={link} outline onChange={(e) => setLink(e.target.value)} hint="The event, photo or page this is about." />
                {kind === "remove_listing" ? <Notice tone="warning">Removing the listing takes your page off Plansy. Guests&apos; Takes stay on record but are not shown. You can ask to bring it back.</Notice> : null}
                <div className="v-actions"><Button loading={busy} onClick={() => void send()}>Send request</Button></div>
              </div>
            ) : null}
            <Status state={state} />
          </>
        ) : (
          <Notice tone="plain">Only the owner or a manager can send requests.</Notice>
        )}
      </Section>

      <Section title="Your requests">
        {error ? <Notice tone="error">{error}</Notice> : null}
        {list === null && !error ? <Loading shape="rows" label="Loading requests" /> : null}
        {list && list.length === 0 ? <Text variant="body" color="text-2" as="p">None yet.</Text> : null}
        {list && list.length ? (
          <ul className="v-list">
            {list.map((r) => {
              const s = requestStatus(r);
              const open = r.state === "received" || r.state === "hidden";
              return (
                <li key={r.id} className="v-list-row v-request">
                  <span className="tn-grow">
                    <Text variant="label" as="span" className="v-block">{requestLabel(r.kind)}</Text>
                    <Text variant="caption" color="text-2" as="span" className="v-block">{r.detail}</Text>
                    <Text variant="caption" color="muted" as="span">Sent {ago(r.receivedAt, now)}{r.decisionReason ? ` · ${r.decisionReason}` : ""}</Text>
                  </span>
                  <span className="v-request-side">
                    <Badge tone={s.tone}>{s.text}</Badge>
                    {open ? (
                      <span role="timer" aria-label={Date.parse(r.dueAt) <= now ? "Overdue: we're on it" : `Our answer is due ${dueIn(r.dueAt, now)}`}>
                        <Badge tone={Date.parse(r.dueAt) - now < 2 * 3600_000 ? "warning" : "glow"} icon="timer">{Date.parse(r.dueAt) <= now ? "Overdue: we're on it" : `Due ${dueIn(r.dueAt, now)}`}</Badge>
                      </span>
                    ) : null}
                  </span>
                </li>
              );
            })}
          </ul>
        ) : null}
      </Section>
      <Text variant="caption" color="muted" as="p">Not your venue at all, or a legal notice? Use the <a href={landingUrl("/takedown/")} target="_blank" rel="noopener noreferrer">public form</a> on our site; it reaches the same team.</Text>
    </div>
  );
}
