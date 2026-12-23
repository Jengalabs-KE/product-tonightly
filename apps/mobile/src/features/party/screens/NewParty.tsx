/** Host a party (screen 37, flow F-8): name, kind, day and time, address, plus-ones, 18+, approval. */
import { Button, Card, Chip, ChipRow, Icon, Notice, Text, TextField, TimeRangeSlider, Toggle, useTheme } from "@tonightly/ui-native";
import { useRouter } from "expo-router";
import { useMemo, useState } from "react";
import { View } from "react-native";
import { messageFor } from "@/src/shell/api";
import { Screen } from "@/src/shell/Screen";
import { useApi } from "@/src/shell/Shell";
import { Pressable } from "@/src/ui";
import { dayOf } from "../../plan/logic/time";
import { PlanHeader, SectionLabel, Stepper, useBack } from "../../plan/ui/parts";
import { createBody, draftProblem, newDraft, PARTY_TYPES, partyDays, type PartyDraft } from "../logic/party";

export function NewPartyScreen({ now: nowProp }: { now?: Date } = {}) {
  const api = useApi();
  const router = useRouter();
  const c = useTheme().colors;
  const back = useBack("/parties");
  const [now] = useState(() => nowProp ?? new Date());
  const today = dayOf(now);
  const days = useMemo(() => partyDays(today), [today]);
  const [d, setD] = useState<PartyDraft>(() => newDraft(today));
  const [question, setQuestion] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const set = (patch: Partial<PartyDraft>) => {
    setD((x) => ({ ...x, ...patch }));
    setErr(null);
  };

  const create = async () => {
    const problem = draftProblem(d, new Date(Math.max(Date.now(), now.getTime())));
    if (problem) return setErr(problem);
    setBusy(true);
    setErr(null);
    try {
      const view = await api.call("createParty", { body: createBody(d) });
      router.replace(`/party/${view.party.planId}?new=1` as never);
    } catch (e) {
      setErr(messageFor(e));
    } finally {
      setBusy(false);
    }
  };

  const addQuestion = () => {
    const q = question.trim();
    if (!q) return;
    if (d.questions.some((x) => x.toLowerCase() === q.toLowerCase())) return;
    set({ questions: [...d.questions, q] });
    setQuestion("");
  };

  return (
    <Screen testID="new-party" bottom={<Button full loading={busy} disabled={!d.title.trim()} onPress={() => void create()} testID="new-party-create">Create party</Button>}>
      <PlanHeader title="Host a party" sub="Guests RSVP from a link. No app needed." onBack={back} close />

      <TextField label="What's the party?" placeholder="Amani's 30th" maxLength={80} value={d.title} onChangeText={(t) => set({ title: t })} testID="party-title" />

      <SectionLabel>What kind</SectionLabel>
      <View role="radiogroup" aria-label="Kind of party" style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
        {PARTY_TYPES.map((t) => {
          const on = t.key === d.type;
          return (
            <Pressable key={t.key} role="radio" aria-checked={on} aria-label={t.label} haptic={on ? undefined : "selection"} onPress={() => set({ type: t.key })} testID={`party-type-${t.key}`}
              style={{ width: "31%", flexGrow: 1, alignItems: "center", gap: 4, paddingTop: 12, paddingBottom: 10, borderRadius: 16, backgroundColor: on ? c.primary : c.surface, borderWidth: on ? 0 : 1, borderColor: c.line }}>
              <Icon name={t.icon} size={22} weight={on ? "fill" : "regular"} color={on ? c["on-primary"] : c.text} />
              <Text variant="caption" weight={700} color={on ? "on-primary" : "text"}>{t.label}</Text>
            </Pressable>
          );
        })}
      </View>

      <SectionLabel>When</SectionLabel>
      <ChipRow scroll label="Day">
        {days.map((x) => (
          <Chip key={x.day} selected={x.day === d.day} onPress={() => set({ day: x.day })}>{x.label}</Chip>
        ))}
      </ChipRow>
      <Card flat style={{ padding: 16, marginTop: 12 }}>
        <TimeRangeSlider min={8 * 60} max={30 * 60} step={30} value={d.window} onChange={(w) => set({ window: w })} label="Starts and ends" />
      </Card>

      <SectionLabel>Where</SectionLabel>
      <TextField label="Address" placeholder="House, street, area" hint="Only guests you let in see it. You can add it later." maxLength={300} value={d.address}
        onChangeText={(t) => set({ address: t })} testID="party-address" />

      <SectionLabel>Guests</SectionLabel>
      <Card flat style={{ paddingHorizontal: 16, paddingVertical: 4 }}>
        <View style={{ flexDirection: "row", alignItems: "center", minHeight: 52 }}>
          <View style={{ flex: 1 }}>
            <Text variant="label">Plus-ones each</Text>
            <Text variant="caption" color="muted">{d.plusOnes ? `Each guest can bring up to ${d.plusOnes}` : "Just the people you invite"}</Text>
          </View>
          <Stepper value={d.plusOnes} min={0} max={5} onChange={(n) => set({ plusOnes: n })} noun="plus-one" testID="party-plus-ones" />
        </View>
        <View style={{ borderTopWidth: 1, borderTopColor: c.line }}>
          <Toggle checked={d.approvalNeeded} onChange={(v) => set({ approvalNeeded: v })} label="I let each guest in" description="They see the address once you accept them" />
        </View>
        <View style={{ borderTopWidth: 1, borderTopColor: c.line }}>
          <Toggle checked={d.adultsOnly} onChange={(v) => set({ adultsOnly: v })} label="This party is 18+" description="The invite says “18+, bring ID”" />
        </View>
        <View style={{ borderTopWidth: 1, borderTopColor: c.line }}>
          <Toggle checked={d.showGuestList} onChange={(v) => set({ showGuestList: v })} label="Show who's going" description="Accepted guests see first names" />
        </View>
      </Card>

      <SectionLabel>Ask your guests (optional)</SectionLabel>
      {d.questions.map((q, i) => (
        <View key={`${i}-${q}`} style={{ flexDirection: "row", alignItems: "center", gap: 8, minHeight: 44 }}>
          <Text variant="body" style={{ flex: 1 }}>{q}</Text>
          <Pressable role="button" aria-label={`Remove: ${q}`} haptic="warning" onPress={() => set({ questions: d.questions.filter((_, j) => j !== i) })} style={{ padding: 14 }}>
            <Icon name="x" size={16} color={c["text-muted"]} />
          </Pressable>
        </View>
      ))}
      {d.questions.length < 5 ? (
        <View style={{ flexDirection: "row", gap: 8, alignItems: "flex-end" }}>
          <View style={{ flex: 1 }}>
            <TextField label="A question" hideLabel placeholder="Any food we should know about?" maxLength={120} value={question} onChangeText={setQuestion} onSubmitEditing={addQuestion} testID="party-question" />
          </View>
          <Button size="sm" variant="secondary" onPress={addQuestion} disabled={!question.trim()} testID="party-question-add">Add</Button>
        </View>
      ) : null}

      {err ? <View style={{ marginTop: 14 }}><Notice tone="error">{err}</Notice></View> : null}
    </Screen>
  );
}
