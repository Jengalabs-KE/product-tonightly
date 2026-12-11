/** New plan (screen 21): who, occasion, day, time window, when the Huddle closes, Tilly's picks. */
import { AvatarStack, Button, Card, Chip, ChipRow, Icon, Notice, Sheet, Text, TimeRangeSlider, Toggle, useTheme } from "@tonightly/ui-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useEffect, useMemo, useState } from "react";
import { Pressable, View } from "react-native";
import { messageFor } from "@/src/shell/api";
import { Screen } from "@/src/shell/Screen";
import { useApi, useSession } from "@/src/shell/Shell";
import { defaultDeadline, OCCASIONS, sliderFor, type Occasion } from "../logic/rules";
import { dayChoices, dayOf, deadlineText, isoAt, minutesOf } from "../logic/time";
import type { Crew, CrewSummary } from "../logic/types";
import { PlanHeader, Row, SectionLabel, useBack, IconTile } from "../ui/parts";
import { thingWindow } from "../../thing/words";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** The window to suggest: the occasion's usual time, moved later if tonight's has already started. */
export function suggestWindow(o: Occasion, day: string, now: Date): [number, number] {
  const { min, max, suggest } = sliderFor(o);
  if (day !== dayOf(now)) return suggest;
  const nowMin = minutesOf(now.toISOString(), day);
  const earliest = Math.ceil((nowMin + 45) / 15) * 15;
  if (suggest[0] >= earliest) return suggest;
  const len = suggest[1] - suggest[0];
  const a = Math.min(Math.max(earliest, min), max - 60);
  return [a, Math.min(max, a + len)];
}

export function NewPlanScreen({ now: nowProp }: { now?: Date } = {}) {
  const api = useApi();
  const router = useRouter();
  const s = useSession();
  const c = useTheme().colors;
  const back = useBack("/plans");
  const params = useLocalSearchParams<{ crewId?: string; activityId?: string }>();
  // Coming from a thing to do: the plan is made with it as the first suggestion.
  const activityId = params.activityId && UUID.test(params.activityId) ? params.activityId : null;
  const [thing, setThing] = useState<{ title: string; window: [number, number] | null } | null>(null);
  const [now] = useState(() => nowProp ?? new Date());
  const today = dayOf(now);
  const days = useMemo(() => dayChoices(today), [today]);

  const [crewId, setCrewId] = useState<string | null>(params.crewId && UUID.test(params.crewId) ? params.crewId : null);
  const [loadedCrew, setCrew] = useState<Crew | null>(null);
  const [crews, setCrews] = useState<CrewSummary[] | null>(null);
  const [pickOpen, setPickOpen] = useState(false);
  const [occasion, setOccasion] = useState<Occasion>("dinner");
  const [moreOccasions, setMoreOccasions] = useState(false);
  const [day, setDay] = useState(today);
  const [win, setWin] = useState<[number, number]>(() => suggestWindow("dinner", today, now));
  const [deadlineChoice, setDeadlineChoice] = useState<"default" | "1h" | "before1h">("default");
  const [tilly, setTilly] = useState(true);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const crew = crewId && loadedCrew?.id === crewId ? loadedCrew : null;
  useEffect(() => {
    if (!crewId) return;
    api.call("getCrew", { params: { crewId } }).then((r) => setCrew(r.crew)).catch((e) => setErr(messageFor(e)));
  }, [api, crewId]);
  useEffect(() => {
    if (!activityId) return;
    api.call("getActivity", { params: { activityId } }).then(({ activity }) => {
      const window = thingWindow(activity.dayParts);
      setThing({ title: activity.title, window });
      if (!window) return;
      // Today's has already started: offer tomorrow's instead.
      const d = new Date(isoAt(today, window[0])).getTime() < now.getTime() + 45 * 60_000 ? dayChoices(today)[1]!.day : today;
      setDay(d);
      setWin(window);
    }).catch((e) => setErr(messageFor(e)));
  }, [api, activityId, today, now]);
  useEffect(() => {
    api.call("listCrews").then((r) => setCrews(r.crews)).catch(() => setCrews([]));
  }, [api]);

  const myId = s.status === "signedIn" ? s.user.id : null;
  const others = (crew?.members ?? []).filter((m) => m.userId !== myId);
  const people = others.length + 1;
  // A thing to do can be at any time of day, so its slider covers the whole day.
  const slider = thing?.window ? { min: 6 * 60, max: 26 * 60 } : sliderFor(occasion);
  const startIso = isoAt(day, win[0]);
  const endIso = isoAt(day, win[1]);
  const deadline = useMemo(() => {
    const start = new Date(startIso).getTime();
    const def = defaultDeadline(startIso, now);
    // Whole quarter hours read better ("6pm", not "4:59pm"); always earlier, never later.
    const q = (ms: number) => new Date(Math.floor(ms / 900_000) * 900_000);
    if (deadlineChoice === "1h") return q(Math.min(now.getTime() + 3600_000, start - 15 * 60_000));
    if (deadlineChoice === "before1h") return q(start - 3600_000);
    return q(def.getTime());
  }, [deadlineChoice, startIso, now]);
  const startsTooSoon = new Date(startIso).getTime() < now.getTime() + 30 * 60_000;
  const deadlineBad = deadline.getTime() <= now.getTime() + 10 * 60_000;

  const pickOccasion = (o: Occasion) => {
    setOccasion(o);
    if (!thing?.window) setWin(suggestWindow(o, day, now));
  };
  const pickDay = (d: string) => {
    setDay(d);
    setWin(thing?.window ?? suggestWindow(occasion, d, now));
  };

  const create = async () => {
    setBusy(true);
    setErr(null);
    try {
      const { plan } = await api.call("createPlan", {
        body: {
          occasion,
          // The group loop's open vote (In, Maybe, Pass): the plans a shared guest link can open.
          mode: "open",
          ...(crewId ? { crewId } : {}),
          ...(crew?.cityId ? { cityId: crew.cityId } : {}),
          // Only its ID is sent, never its name: a takedown must be able to remove it from the plan.
          ...(activityId
            ? { request: { planDate: day, window: { start: startIso, end: endIso }, cards: [{ activityId }] } }
            : { planDate: day, proposedWindow: { start: startIso, end: endIso } }),
          deadline: deadline.toISOString(),
          settings: { tillyPicks: tilly },
          ...(others.length ? { memberIds: others.map((m) => m.userId) } : {}),
        },
      });
      router.replace(`/plan/${plan.id}/members?new=1` as never);
    } catch (e) {
      setErr(messageFor(e));
    } finally {
      setBusy(false);
    }
  };

  const shown = moreOccasions ? OCCASIONS : OCCASIONS.slice(0, 8);
  return (
    <Screen testID="new-plan" bottom={<Button full disabled={startsTooSoon || deadlineBad} loading={busy} onPress={() => void create()} testID="new-plan-next">Next: invite</Button>}>
      <PlanHeader title="New plan" onBack={back} close />
      {thing ? <View style={{ marginBottom: 12 }}><Notice tone="plain" icon="info">{`Starting with ${thing.title} as the first pitch. Your crew can add more.`}</Notice></View> : null}
      <Pressable role="button" aria-label={crew ? `Who: ${crew.name}. Change` : "Who: pick a crew"} onPress={() => setPickOpen(true)} testID="pick-crew">
        <Card flat style={{ padding: 12, flexDirection: "row", alignItems: "center", gap: 12 }}>
          {crew && others.length ? <AvatarStack people={others.map((m) => ({ name: m.firstName ?? "Friend" }))} size={30} max={4} /> : <IconTile icon="users-three" />}
          <View style={{ flex: 1 }}>
            <Text variant="label">{crew ? crew.name : "Just you for now"}</Text>
            <Text variant="caption" color="muted">{crew ? `${people} people` : "Invite people on the next screen"}</Text>
          </View>
          <Text variant="label" color="primary">Change</Text>
        </Card>
      </Pressable>

      <SectionLabel>What's the occasion?</SectionLabel>
      <View role="radiogroup" aria-label="Occasion" style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
        {shown.map((o) => {
          const on = o.key === occasion;
          return (
            <Pressable key={o.key} role="radio" aria-checked={on} aria-label={o.label} onPress={() => pickOccasion(o.key)} testID={`occasion-${o.key}`}
              style={{ width: "23%", flexGrow: 1, alignItems: "center", gap: 4, paddingTop: 12, paddingBottom: 10, borderRadius: 16, backgroundColor: on ? c.primary : c.surface, borderWidth: on ? 0 : 1, borderColor: c.line }}>
              <Icon name={o.icon} size={24} weight={on ? "fill" : "regular"} color={on ? c["on-primary"] : c.text} />
              <Text variant="caption" weight={700} color={on ? "on-primary" : "text"}>{o.label}</Text>
            </Pressable>
          );
        })}
      </View>
      <Pressable role="button" onPress={() => setMoreOccasions((v) => !v)} style={{ minHeight: 44, justifyContent: "center" }}>
        <Text variant="label" color="primary">{moreOccasions ? "Fewer" : "More occasions"}</Text>
      </Pressable>

      <SectionLabel>When</SectionLabel>
      <ChipRow scroll label="Day">
        {days.map((d) => (
          <Chip key={d.day} selected={d.day === day} onPress={() => pickDay(d.day)}>{d.label}</Chip>
        ))}
      </ChipRow>
      <Card flat style={{ padding: 16, marginTop: 12 }}>
        <View>
          <TimeRangeSlider min={slider.min} max={slider.max} step={15} value={win} onChange={setWin} label="Time that works" />
        </View>
        <Text variant="caption" color="muted" style={{ marginTop: 6 }}>Everyone slides their own times next. We'll show where you overlap.</Text>
      </Card>
      {startsTooSoon ? <View style={{ marginTop: 10 }}><Notice tone="warning">That starts too soon for the crew to answer. Pick a later time.</Notice></View> : null}

      <Card flat style={{ paddingHorizontal: 16, paddingVertical: 4, marginTop: 12 }}>
        <View style={{ justifyContent: "center", minHeight: 52, paddingVertical: 8 }}>
          <Text variant="label">Pitches</Text>
          <Text variant="caption" color="muted" testID="pitch-rule">The list takes 6 spots. Everyone can suggest one; you can add more.</Text>
        </View>
        <View style={{ borderTopWidth: 1, borderTopColor: c.line, paddingVertical: 10 }}>
          <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
            <Text variant="label">Huddle closes</Text>
            <Text variant="label" color="primary" testID="deadline-text">{deadlineText(deadline.toISOString(), now)}</Text>
          </View>
          <View style={{ marginTop: 8 }}>
            <ChipRow label="Huddle closes">
              <Chip size="sm" selected={deadlineChoice === "default"} onPress={() => setDeadlineChoice("default")}>Suggested</Chip>
              <Chip size="sm" selected={deadlineChoice === "1h"} onPress={() => setDeadlineChoice("1h")}>In 1 hour</Chip>
              <Chip size="sm" selected={deadlineChoice === "before1h"} onPress={() => setDeadlineChoice("before1h")}>1 hour before</Chip>
            </ChipRow>
          </View>
          {deadlineBad ? <Text variant="caption" color="warning" style={{ marginTop: 6 }}>That's too soon for votes. Pick another closing time.</Text> : null}
        </View>
        <View style={{ borderTopWidth: 1, borderTopColor: c.line, paddingVertical: 4 }}>
          <Toggle checked={tilly} onChange={setTilly} label="Tilly adds picks" description="Up to 3, from your crew's taste" />
        </View>
      </Card>
      {err ? <View style={{ marginTop: 12 }}><Notice tone="error">{err}</Notice></View> : null}

      <Sheet open={pickOpen} title="Who's coming?" onClose={() => setPickOpen(false)}>
        <View>
          <Row left={<IconTile icon="user-circle" tone="plain" />} title="Just me for now" detail="Invite by link or from contacts next" onPress={() => { setCrewId(null); setPickOpen(false); }} testID="pick-none" />
          {(crews ?? []).map((cr) => (
            <Row key={cr.id} left={<IconTile icon="users-three" />} title={cr.name} detail={`${cr.memberCount} people`} onPress={() => { setCrewId(cr.id); setPickOpen(false); }} testID={`pick-${cr.id}`}
              right={cr.id === crewId ? <Icon name="check" size={18} weight="bold" /> : null} />
          ))}
          {crews && crews.length === 0 ? <Text variant="caption" color="muted" style={{ marginTop: 10 }}>No crews yet. You can save this group as a crew later.</Text> : null}
        </View>
      </Sheet>
    </Screen>
  );
}
