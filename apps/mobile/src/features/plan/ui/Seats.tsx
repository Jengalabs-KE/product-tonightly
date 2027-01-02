/**
 * "Most people" and the line (T36), and the organiser's "Hide votes until the vote closes" (T39),
 * on the Who's coming screen. The organiser sets the limit and sees the line; someone waiting sees
 * their place, and takes a seat offered to them or leaves the line. Others see the counts only.
 */
import { Card, Notice, Text, TextField, Toggle } from "@tonightly/ui-native";
import { Button } from "./Button";
import { useState } from "react";
import { View } from "react-native";
import { messageFor } from "@/src/shell/api";
import { useApi } from "@/src/shell/Shell";
import { lineWords, parseLimit, raiseTo, seatsLine, untilText } from "../logic/seats";
import type { Plan } from "../logic/types";
import { SectionLabel } from "./parts";

const LIVE = (s: Plan["status"]) => !["cancelled", "expired", "happened"].includes(s);

export function SeatsCard({ plan, onChanged }: { plan: Plan; onChanged: () => void }) {
  const api = useApi();
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const organiser = plan.myRole === "organiser";
  const seats = plan.seats ?? null;
  if (!LIVE(plan.status) || (!seats && !organiser)) return null;

  const run = async (key: string, fn: () => Promise<unknown>) => {
    setBusy(key);
    setErr(null);
    try {
      await fn();
      setDraft("");
      onChanged();
    } catch (e) {
      setErr(messageFor(e));
    } finally {
      setBusy(null);
    }
  };
  const setLimit = (seatLimit: number | null) => run("limit", () => api.call("updatePlan", { params: { planId: plan.id }, body: { seatLimit } }));
  const typed = parseLimit(draft);
  const raise = seats ? raiseTo(seats) : null;
  const you = seats?.you ?? null;

  return (
    <View testID="seats">
      <SectionLabel>{seats ? `Most people · ${seatsLine(seats)}` : "Most people"}</SectionLabel>
      {you ? (
        <Card style={{ padding: 14, gap: 10 }}>
          {you.offerUntil ? (
            <>
              <Notice tone="success" icon="check-circle">{`A seat came free. It's yours until ${untilText(you.offerUntil)}.`}</Notice>
              <Button full loading={busy === "take"} onPress={() => void run("take", () => api.call("takePlanSeat", { params: { planId: plan.id } }))} testID="take-seat">Take the seat</Button>
              <Button variant="ghost" full disabled={!!busy} onPress={() => void run("leave", () => api.call("leavePlanLine", { params: { planId: plan.id } }))}>Not this time</Button>
            </>
          ) : (
            <>
              <Text variant="body" testID="line-place">{`You're ${lineWords(you.position).toLowerCase()}. If someone can't go, the first in line moves up and is told.`}</Text>
              <Button variant="ghost" full disabled={!!busy} onPress={() => void run("leave", () => api.call("leavePlanLine", { params: { planId: plan.id } }))} testID="leave-line">Leave the line</Button>
            </>
          )}
        </Card>
      ) : null}
      {organiser && seats?.line?.length ? (
        <View testID="seat-line" style={{ marginTop: 8 }}>
        <Card style={{ padding: 14, gap: 8 }}>
          <Text variant="caption" color="muted">{`Waiting in line · ${seats.line.length}`}</Text>
          {seats.line.map((l) => (
            <View key={`${l.kind}:${l.id}`} style={{ flexDirection: "row", justifyContent: "space-between", gap: 8 }}>
              <Text variant="label">{l.firstName ?? "Guest"}</Text>
              <Text variant="caption" color="muted">{l.offerUntil ? `Seat offered until ${untilText(l.offerUntil)}` : lineWords(l.position)}</Text>
            </View>
          ))}
          <Text variant="caption" color="muted">If someone can't go, the first in line is offered the seat and has up to 2 hours to take it.</Text>
        </Card>
        </View>
      ) : null}
      {organiser ? (
        <View style={{ gap: 8, marginTop: 8 }}>
          <TextField label="Most people" value={draft} onChangeText={(t: string) => setDraft(t.replace(/\D/g, "").slice(0, 2))} keyboardType="number-pad"
            placeholder={seats?.limit != null ? String(seats.limit) : "8"} testID="seat-limit" />
          <Button variant="secondary" full disabled={typed === null} loading={busy === "limit"} onPress={() => typed !== null && void setLimit(typed)} testID="set-seat-limit">
            {seats?.limit != null ? "Change the limit" : "Set the limit"}
          </Button>
          {raise ? <Button key={raise} variant="secondary" full disabled={!!busy} onPress={() => void setLimit(raise)} testID="raise-limit">{`Raise the limit to ${raise}`}</Button> : null}
          {seats?.limit != null ? <Button variant="ghost" full disabled={!!busy} onPress={() => void setLimit(null)}>No limit</Button> : null}
        </View>
      ) : null}
      {err ? <View style={{ marginTop: 8 }}><Notice tone="error">{err}</Notice></View> : null}
    </View>
  );
}

/** The organiser's switch (T39). While on and the vote is open, members and guests see no counts. */
export function HideVotesToggle({ plan, onChanged }: { plan: Plan; onChanged: () => void }) {
  const api = useApi();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  if (plan.myRole !== "organiser" || !["draft", "gathering", "voting"].includes(plan.status)) return null;
  const on = plan.settings.hideVotes === true;
  const flip = async (next: boolean) => {
    setBusy(true);
    setErr(null);
    try {
      await api.call("updatePlan", { params: { planId: plan.id }, body: { settings: { hideVotes: next } } });
      onChanged();
    } catch (e) {
      setErr(messageFor(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <View style={{ marginTop: 12 }} testID="hide-votes">
      <Toggle checked={on} disabled={busy} onChange={(v) => void flip(v)} label="Hide votes until the vote closes"
        description={on ? "The crew sees no counts until the vote closes. You see them once you've voted." : "People see the counts once they've voted."} />
      {err ? <Notice tone="error">{err}</Notice> : null}
    </View>
  );
}
