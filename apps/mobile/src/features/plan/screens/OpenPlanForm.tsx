/**
 * "More options" (plan/12 1.0): the open vote's set-up. Who, occasion, day, time window, pitches each, when the
 * Huddle closes, Tilly's picks. One tap from Simple mode, never shown first. The plan starts with `mode: "open"`.
 */
import { AvatarStack, Button, Card, Chip, ChipRow, Icon, Notice, Sheet, Text, TimeRangeSlider, Toggle, useTheme } from "@tonightly/ui-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useEffect, useMemo, useState } from "react";
import { Pressable, View } from "react-native";
import { messageFor } from "@/src/shell/api";
import { Screen } from "@/src/shell/Screen";
import { useApi, useSession } from "@/src/shell/Shell";
import { defaultDeadline, OCCASIONS, pitchLimitFor, sliderFor, type Occasion } from "../logic/rules";
import { clockShort, dayChoices, dayOf, deadlineText, isoAt, minutesOf } from "../logic/time";
import type { Crew, CrewSummary } from "../logic/types";
import { PlanHeader, Row, SectionLabel, Stepper, useBack, IconTile } from "../ui/parts";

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

export interface OpenStart { crew: Crew | null; crewId: string | null; occasion: Occasion; day: string; win: [number, number] }

export function OpenPlanForm({ now: nowProp, onBackToSimple, start }: { now?: Date; onBackToSimple?: () => void; start?: OpenStart } = {}) {
  const api = useApi();
  const router = useRouter();
  const s = useSession();
  const c = useTheme().colors;
  const backRoute = useBack("/plans");
  const back = onBackToSimple ?? backRoute;
  const params = useLocalSearchParams<{ crewId?: string }>();
  const [now] = useState(() => nowProp ?? new Date());
  const today = dayOf(now);
  const days = useMemo(() => dayChoices(today), [today]);

  const [crewId, setCrewId] = useState<string | null>(start ? start.crewId : params.crewId && UUID.test(params.crewId) ? params.crewId : null);
  const [loadedCrew, setCrew] = useState<Crew | null>(start?.crew ?? null);
  const [crews, setCrews] = useState<CrewSummary[] | null>(null);
  const [pickOpen, setPickOpen] = useState(false);
  const [occasion, setOccasion] = useState<Occasion>(start?.occasion ?? "dinner");
  const [moreOccasions, setMoreOccasions] = useState(false);
  const [day, setDay] = useState(start?.day ?? today);
  const [win, setWin] = useState<[number, number]>(() => start?.win ?? suggestWindow("dinner", today, now));
  const [limit, setLimit] = useState<number | null>(null);
  const [deadlineChoice, setDeadlineChoice] = useState<"default" | "1h" | "before1h">("default");
  const [tilly, setTilly] = useState(true);
  // Shapes (plan/12 5.2): A the place (default), B the time, C both. B and C offer up to 3 start times on the day.
  const [what, setWhat] = useState<"place" | "time" | "both">("place");
  const [slotMins, setSlotMins] = useState<number[]>([]);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const crew = crewId && loadedCrew?.id === crewId ? loadedCrew : null;
  useEffect(() => {
    if (!crewId) return;
    api.call("getCrew", { params: { crewId } }).then((r) => setCrew(r.crew)).catch((e) => setErr(messageFor(e)));
  }, [api, crewId]);
  useEffect(() => {
    api.call("listCrews").then((r) => setCrews(r.crews)).catch(() => setCrews([]));
  }, [api]);

  const myId = s.status === "signedIn" ? s.user.id : null;
  const others = (crew?.members ?? []).filter((m) => m.userId !== myId);
  const people = others.length + 1;
  const shownLimit = pitchLimitFor(people, limit);
  const slider = sliderFor(occasion);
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
  const slotChoices = useMemo(() => {
    const out: number[] = [];
    for (let m = Math.ceil(win[0] / 30) * 30; m <= win[1]; m += 30) out.push(m);
    return out;
  }, [win]);
  const slots = slotMins.filter((m) => slotChoices.includes(m)).sort((a, b) => a - b);
  const needsSlots = what !== "place" && slots.length === 0;
  const toggleSlot = (m: number) => setSlotMins((v) => (v.includes(m) ? v.filter((x) => x !== m) : v.length >= 3 ? v : [...v, m]));
  const startsTooSoon = new Date(startIso).getTime() < now.getTime() + 30 * 60_000;
  const deadlineBad = deadline.getTime() <= now.getTime() + 10 * 60_000;

  const pickOccasion = (o: Occasion) => {
    setOccasion(o);
    setWin(suggestWindow(o, day, now));
  };
  const pickDay = (d: string) => {
    setDay(d);
    setWin(suggestWindow(occasion, d, now));
  };

  const create = async () => {
    setBusy(true);
    setErr(null);
    try {
      const { plan } = await api.call("createPlan", {
        body: {
          mode: "open" as const,
          occasion,
          ...(crewId ? { crewId } : {}),
          ...(crew?.cityId ? { cityId: crew.cityId } : {}),
          planDate: day,
          proposedWindow: { start: startIso, end: endIso },
          deadline: deadline.toISOString(),
          ...(what !== "place" ? { shape: what === "time" ? ("pick_time" as const) : ("pick_both" as const), slots: slots.map((m) => isoAt(day, m)) } : {}),
          settings: { tillyPicks: tilly, ...(limit !== null ? { pitchLimit: limit } : {}) },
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
    <Screen testID="new-plan" bottom={<Button full disabled={startsTooSoon || deadlineBad || needsSlots} loading={busy} onPress={() => void create()} testID="new-plan-next">Next: invite</Button>}>
      <PlanHeader title="More options" sub="Everyone votes In, Maybe or Pass" onBack={back} close={!onBackToSimple} />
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
      <SectionLabel>What are we deciding?</SectionLabel>
      <View role="radiogroup" aria-label="What the group decides" style={{ flexDirection: "row", gap: 8 }}>
        {([["place", "The place"], ["time", "The time"], ["both", "Both"]] as const).map(([k, label]) => (
          <Pressable key={k} role="radio" aria-checked={what === k} aria-label={label} onPress={() => setWhat(k)} testID={`what-${k}`}
            style={{ flex: 1, minHeight: 44, alignItems: "center", justifyContent: "center", borderRadius: 16, backgroundColor: what === k ? c.primary : c.surface, borderWidth: what === k ? 0 : 1, borderColor: c.line }}>
            <Text variant="label" color={what === k ? "on-primary" : "text"}>{label}</Text>
          </Pressable>
        ))}
      </View>
      {what !== "place" ? (
        <Card flat style={{ padding: 16, marginTop: 12 }}>
          <Text variant="label">Pick up to 3 start times</Text>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 8 }}>
            {slotChoices.map((m) => (
              <Pressable key={m} role="checkbox" aria-checked={slots.includes(m)} aria-label={clockShort(m)} onPress={() => toggleSlot(m)} testID={`slot-${m}`}
                style={{ minHeight: 44, paddingHorizontal: 14, justifyContent: "center", borderRadius: 16, backgroundColor: slots.includes(m) ? c.primary : c.surface, borderWidth: slots.includes(m) ? 0 : 1, borderColor: c.line }}>
                <Text variant="label" color={slots.includes(m) ? "on-primary" : "text"}>{clockShort(m)}</Text>
              </Pressable>
            ))}
          </View>
          {needsSlots ? <Text variant="caption" color="muted" style={{ marginTop: 6 }}>Pick at least one time.</Text> : null}
        </Card>
      ) : null}
      {startsTooSoon ? <View style={{ marginTop: 10 }}><Notice tone="warning">That starts too soon for the crew to answer. Pick a later time.</Notice></View> : null}

      <Card flat style={{ paddingHorizontal: 16, paddingVertical: 4, marginTop: 12 }}>
        <View style={{ flexDirection: "row", alignItems: "center", minHeight: 52 }}>
          <View style={{ flex: 1 }}>
            <Text variant="label">Pitches each</Text>
            <Text variant="caption" color="muted">{limit === null ? `Set by group size (${people} ${people === 1 ? "person" : "people"})` : "You set this"}</Text>
          </View>
          <Stepper value={shownLimit} min={1} max={5} onChange={setLimit} noun="pitch" testID="pitch-limit" />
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
