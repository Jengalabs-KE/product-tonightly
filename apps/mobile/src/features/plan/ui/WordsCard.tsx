/**
 * What guests typed in their own words, for the organiser alone (plan/25). Drawn as plain text: no link, no
 * formatting, and nothing here reads it. "Change the time" and "Change the place" open the page's ordinary change,
 * with nothing filled in from it.
 */
import { REPORT_KEEP_YEARS, WORDS_REPORT_REASONS, type IDecideWords } from "@tonightly/contracts";
import { useEffect, useState } from "react";
import { View } from "react-native";
import { messageFor } from "@/src/shell/api";
import { useApi } from "@/src/shell/Shell";
import { Button, Chip, ChipRow, Notice, Sheet, space, Text, useHaptics } from "@/src/ui";
import { Block } from "./iDecide";

type Reason = (typeof WORDS_REPORT_REASONS)[number]["key"];

export function WordsCard({ planId, tick, onTime, onPlace }: {
  planId: string; tick: number;
  /** Left out when the plan cannot take that change now. */
  onTime?: () => void; onPlace?: () => void;
}) {
  const api = useApi();
  const play = useHaptics();
  const [words, setWords] = useState<IDecideWords[]>([]);
  const [ask, setAsk] = useState<{ what: "remove" | "report"; on: IDecideWords } | null>(null);
  const [reason, setReason] = useState<Reason | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);

  useEffect(() => {
    let gone = false;
    // A read that failed keeps what is shown; the next one tries again.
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
      if (then) { setDone(then); play("warning"); }
    } catch (e) {
      setError(messageFor(e));
      await api.call("listIDecideWords", { params: { planId } }).then((r) => setWords(r.words), () => undefined);
    } finally {
      setBusy(null);
    }
  };
  const open = (what: "remove" | "report", on: IDecideWords) => { setReason(null); setError(null); setAsk({ what, on }); };
  const yes = () => {
    if (!ask) return;
    const params = { planId, wordsId: ask.on.id };
    if (ask.what === "remove") void act("yes", () => api.call("removeIDecideWords", { params }), "Removed for good.");
    else if (reason) void act("yes", () => api.call("reportIDecideWords", { params, body: { reason } }), "Reported. It is off this plan, and our safety desk has a copy.");
  };

  const report = ask?.what === "report";
  return (
    <>
      {words.length || done ? (
        <Block title="In their own words" note="Only you and the person who wrote each one can see it. They change nothing by themselves: you decide." testID="own-words">
          {done ? <View aria-live="polite"><Text variant="body" color="text-muted">{done}</Text></View> : null}
          {error && !ask ? <Notice tone="error">{error}</Notice> : null}
          {words.map((w) => (
            <View key={w.id} style={{ gap: space[2] }} testID={`words-${w.id}`}>
              {w.hidden ? <Text variant="body" color="text-muted">{`You hid a suggestion from ${w.by}.`}</Text> : (
                <View>
                  <Text variant="body-lg">{w.text}</Text>
                  <Text variant="footnote" color="text-muted">{`${w.by} wrote this`}</Text>
                </View>
              )}
              {!w.hidden && (onTime || onPlace) ? (
                <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space[2] }}>
                  {onTime ? <Button kind="tinted" size="sm" icon="clock" disabled={!!busy} onPress={() => { setDone(null); onTime(); }}>Change the time</Button> : null}
                  {onPlace ? <Button kind="tinted" size="sm" icon="map-pin" disabled={!!busy} onPress={() => { setDone(null); onPlace(); }}>Change the place</Button> : null}
                </View>
              ) : null}
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space[2] }}>
                <Button kind="plain" size="sm" loading={busy === w.id} disabled={!!busy} onPress={() => void act(w.id, () => api.call("hideIDecideWords", { params: { planId, wordsId: w.id }, body: { hidden: !w.hidden } }))}>{w.hidden ? "Show again" : "Hide"}</Button>
                <Button kind="plain" size="sm" disabled={!!busy} onPress={() => open("remove", w)}>Remove</Button>
                <Button kind="plain" size="sm" disabled={!!busy} onPress={() => open("report", w)}>Report</Button>
              </View>
            </View>
          ))}
        </Block>
      ) : null}
      <Sheet open={!!ask} detent={report ? "large" : "medium"} title={report ? "Report this suggestion?" : "Remove this suggestion?"} onClose={() => setAsk(null)}>
        <View style={{ gap: space[4], paddingHorizontal: space.gutter }}>
          <Text variant="body" color="text-2">{report ? `It leaves this plan at once, for you and for the person who wrote it. Our safety desk keeps a copy for ${REPORT_KEEP_YEARS} years.` : "It is deleted for good. The person who wrote it can no longer see it on their page either."}</Text>
          {report ? <ChipRow label="What is wrong with it?">{WORDS_REPORT_REASONS.map((r) => <Chip key={r.key} selected={reason === r.key} onPress={() => setReason(r.key)}>{r.label}</Chip>)}</ChipRow> : null}
          {error ? <Notice tone="error">{error}</Notice> : null}
          <Button full loading={busy === "yes"} disabled={report && !reason} onPress={yes} testID="words-yes">{report ? "Report" : "Remove"}</Button>
          <View style={{ alignItems: "center" }}><Button kind="plain" onPress={() => setAsk(null)}>Keep it</Button></View>
        </View>
      </Sheet>
    </>
  );
}
