"use client";
// "I decide" (plan/25): what guests typed, for the organiser alone. The text is drawn as text by React:
// no link, no formatting, and nothing here reads it. "Change the time" and "Change the place" open the
// page's ordinary change, with nothing filled in from it.
import { useEffect, useState } from "react";
import { REPORT_KEEP_YEARS, WORDS_REPORT_REASONS, type IDecideWords } from "@tonightly/contracts";
import { Button, Text } from "@tonightly/ui-web/v2";
import { errorText, useSession } from "../session/SessionProvider";
import { ActionButton, Card, Chip, ChipRow, Notice, Sheet } from "./kit";

type Reason = (typeof WORDS_REPORT_REASONS)[number]["key"];
export type WordsInitial = { words?: IDecideWords[]; ask?: "remove" | "report" };

export function IDecideWordsCard({ planId, tick, onTime, onPlace, initial }: {
  planId: string; tick: number;
  /** Left out when the plan cannot take that change now. */
  onTime?: () => void; onPlace?: () => void; initial?: WordsInitial;
}) {
  const { api } = useSession();
  const [words, setWords] = useState<IDecideWords[]>(initial?.words ?? []);
  const [ask, setAsk] = useState<{ what: "remove" | "report"; on: IDecideWords } | null>(initial?.ask && initial.words?.[0] ? { what: initial.ask, on: initial.words[0] } : null);
  const [reason, setReason] = useState<Reason | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const params = { planId };

  useEffect(() => {
    let gone = false;
    // A page that could not read them this time keeps what it shows; the next load tries again.
    api.call("listIDecideWords", { params: { planId } }).then((r) => { if (!gone) setWords(r.words); }, () => undefined);
    return () => { gone = true; };
  }, [api, planId, tick]);

  const act = async (key: string, work: () => Promise<{ words: IDecideWords[] }>, then?: string) => {
    if (busy) return;
    setBusy(key);
    setError(null);
    setDone(null);
    try {
      setWords((await work()).words);
      setAsk(null);
      if (then) setDone(then);
    } catch (e) {
      setError(errorText(e));
      await api.call("listIDecideWords", { params }).then((r) => setWords(r.words), () => undefined);
    } finally {
      setBusy(null);
    }
  };
  const change = (go: () => void) => () => { setDone(null); go(); };
  const hide = (w: IDecideWords, hidden: boolean) => void act(w.id, () => api.call("hideIDecideWords", { params: { ...params, wordsId: w.id }, body: { hidden } }));
  const open = (what: "remove" | "report", on: IDecideWords) => { setReason(null); setError(null); setAsk({ what, on }); };
  const yes = () => {
    if (!ask) return;
    const p = { ...params, wordsId: ask.on.id };
    if (ask.what === "remove") void act("yes", () => api.call("removeIDecideWords", { params: p }), "Removed for good.");
    else if (reason) void act("yes", () => api.call("reportIDecideWords", { params: p, body: { reason } }), "Reported. It is off this plan, and our safety desk has a copy.");
  };

  if (words.length === 0 && !done && !ask) return null;
  return (
    <>
      <Card id="own-words" title="In their own words" note="Only you and the person who wrote each one can see it. They change nothing by themselves: you decide.">
        {done ? <p className="t-body c-muted plw-words-done" role="status">{done}</p> : null}
        {error && !ask ? <Notice tone="error">{error}</Notice> : null}
        {words.length ? (
          <ul className="plw-plain-list" data-testid="own-words">
            {words.map((w) => (
              <li key={w.id} className="plw-stack">
                {w.hidden ? <p className="t-body c-muted">You hid a suggestion from <bdi>{w.by}</bdi>.</p> : (
                  <div>
                    <p className="t-body-lg plw-typed" dir="auto">{w.text}</p>
                    <p className="t-footnote c-muted"><bdi>{w.by}</bdi> wrote this</p>
                  </div>
                )}
                {!w.hidden && (onTime || onPlace) ? (
                  <div className="plw-row">
                    {onTime ? <ActionButton kind="tinted" size="sm" icon="clock" disabled={!!busy} onClick={change(onTime)}>Change the time</ActionButton> : null}
                    {onPlace ? <ActionButton kind="tinted" size="sm" icon="map-pin" disabled={!!busy} onClick={change(onPlace)}>Change the place</ActionButton> : null}
                  </div>
                ) : null}
                <div className="plw-row">
                  <ActionButton kind="plain" size="sm" loading={busy === w.id} disabled={!!busy} onClick={() => hide(w, !w.hidden)}>{w.hidden ? "Show again" : "Hide"}</ActionButton>
                  <ActionButton kind="plain" size="sm" disabled={!!busy} onClick={() => open("remove", w)}>Remove</ActionButton>
                  <ActionButton kind="plain" size="sm" disabled={!!busy} onClick={() => open("report", w)}>Report</ActionButton>
                </div>
              </li>
            ))}
          </ul>
        ) : null}
      </Card>
      <Sheet open={!!ask} detent={ask?.what === "report" ? "large" : "medium"} title={ask?.what === "report" ? "Report this suggestion?" : "Remove this suggestion?"} onClose={() => setAsk(null)}>
        {ask?.what === "report" ? (
          <>
            <Text variant="body" color="2" as="p">It leaves this plan at once, for you and for the person who wrote it. Our safety desk keeps a copy for {REPORT_KEEP_YEARS} years.</Text>
            <ChipRow label="What is wrong with it?">
              {WORDS_REPORT_REASONS.map((r) => <Chip key={r.key} selected={reason === r.key} disabled={!!busy} onClick={() => setReason(r.key)}>{r.label}</Chip>)}
            </ChipRow>
          </>
        ) : <Text variant="body" color="2" as="p">It is deleted for good. The person who wrote it can no longer see it on their page either.</Text>}
        {error ? <Notice tone="error">{error}</Notice> : null}
        <div className="plw-row">
          <ActionButton onClick={yes} loading={busy === "yes"} disabled={!!busy || (ask?.what === "report" && !reason)}>{ask?.what === "report" ? "Report" : "Remove"}</ActionButton>
          <Button kind="plain" onClick={() => setAsk(null)}>Keep it</Button>
        </div>
      </Sheet>
    </>
  );
}
