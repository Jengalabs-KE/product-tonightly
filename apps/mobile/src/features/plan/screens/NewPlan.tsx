/**
 * New plan (screen 21): who, occasion, day, time window, when the Huddle closes. With no account
 * the plan is kept on this phone instead (plan/24 row PF27): nothing is sent, so there is nobody to invite and no
 * closing time yet.
 */
import { DECIDES_AT_CLOSE_LINE, decidesAtClose } from "@tonightly/contracts";
import { AvatarStack, Card, Chip, ChipRow, Icon, Notice, Sheet, Text, TextField, TimeRangeSlider, useTheme } from "@tonightly/ui-native";
import { Button } from "../ui/Button";
import { Pressable, Skeleton, tokens } from "@tonightly/ui-native/v2";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useEffect, useMemo, useState } from "react";
import { View } from "react-native";
import { messageFor } from "@/src/shell/api";
import { Screen } from "@/src/shell/Screen";
import { useApi, useSession, useShell } from "@/src/shell/Shell";
import { keepPhonePlan } from "../../onboarding/phonePlans";
import { defaultDeadline, OCCASIONS, sliderFor, type Occasion } from "../logic/rules";
import { addDays, dayChoices, dayOf, dayText, deadlineText, isoAt, minutesOf, rangeText, relativeDay } from "../logic/time";
import { nightOf } from "../../explore/hub/time";
import type { Crew, CrewSummary } from "../logic/types";
import { candidates, type Candidate } from "../data/people";
import { PlanHeader, Row, SectionLabel, useBack, IconTile } from "../ui/parts";
import { thingWindow } from "../../thing/words";
import { LineSkeleton, RowsSkeleton } from "../ui/skeletons";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** The window to suggest: the occasion's usual time, moved later if tonight's has already started. */
export function suggestWindow(o: Occasion, day: string, now: Date): [number, number] {
  const { min, max, suggest } = sliderFor(o);
  if (day !== nightOf(now)) return suggest;
  const nowMin = minutesOf(now.toISOString(), day);
  const earliest = Math.ceil((nowMin + 45) / 15) * 15;
  if (suggest[0] >= earliest) return suggest;
  const len = suggest[1] - suggest[0];
  const a = Math.min(Math.max(earliest, min), max - 60);
  return [a, Math.min(max, a + len)];
}

/** A name for one entry in this phone's list; it means nothing anywhere else. */
const newKeptId = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;

/** What the plan starts from: a place, an event or a thing to do. */
interface Item {
  title: string;
  /** A thing to do's usual time, kept when the day or occasion changes. */
  window?: [number, number] | null;
  /** An event that sets the plan's time (the server uses it, whatever is sent). */
  fixed?: { day: string; window: [number, number]; start: string; end: string };
  /** An event too long for one window: the days it runs. */
  run?: [string, string];
}

/** The API's numbers (plans/from-item.ts): an event with no end, and the longest window. */
const EVENT_LENGTH_MS = 3 * 3600_000;
const MAX_WINDOW_MS = 18 * 3600_000;

function eventItem(e: { title: string; startsAt: string; endsAt: string | null; timeZone?: string | null }): Item {
  const tz = e.timeZone ?? undefined;
  const from = Date.parse(e.startsAt);
  const to = e.endsAt && Date.parse(e.endsAt) > from ? Date.parse(e.endsAt) : from + EVENT_LENGTH_MS;
  const day = dayOf(new Date(from), tz);
  if (to - from > MAX_WINDOW_MS) return { title: e.title, run: [day, dayOf(new Date(to - 1), tz)] };
  const start = new Date(from).toISOString();
  const end = new Date(to).toISOString();
  return { title: e.title, fixed: { day, window: [minutesOf(start, day, tz), minutesOf(end, day, tz)], start, end } };
}

/** "Start a plan with these 3": `place:<id>,event:<id>`. Anything else in the list is ignored. */
function cardList(v?: string) {
  return [...new Set((v ?? "").split(","))].flatMap((entry): { placeId?: string; eventId?: string }[] => {
    const [kind, id = ""] = entry.split(":");
    if (!UUID.test(id)) return [];
    return kind === "place" ? [{ placeId: id }] : kind === "event" ? [{ eventId: id }] : [];
  }).slice(0, 3);
}

export function NewPlanScreen({ now: nowProp }: { now?: Date } = {}) {
  const api = useApi();
  const router = useRouter();
  const s = useSession();
  const { kv } = useShell();
  const keep = s.status !== "signedIn";
  const c = useTheme().colors;
  const back = useBack("/plans");
  const params = useLocalSearchParams<{ crewId?: string; activityId?: string; placeId?: string; eventId?: string; cards?: string }>();
  // "Plan this": the plan is made with that one item as the first suggestion, or with an Ask's list.
  const uuid = (v?: string) => (v && UUID.test(v) ? v : null);
  const activityId = uuid(params.activityId);
  const placeId = activityId ? null : uuid(params.placeId);
  const eventId = activityId || placeId ? null : uuid(params.eventId);
  const one = activityId ? { activityId } : placeId ? { placeId } : eventId ? { eventId } : null;
  const cards = one ? [one] : cardList(params.cards);
  const [item, setItem] = useState<Item | null>(null);
  const [now] = useState(() => nowProp ?? new Date());
  // `tonight` is the night in progress; a new plan starts on the calendar day, which after midnight
  // is the chip that says "Tomorrow" (nothing is left of tonight to plan by default).
  const tonight = nightOf(now);
  const today = dayOf(now);
  const days = useMemo(() => dayChoices(now), [now]);

  const [crewId, setCrewId] = useState<string | null>(!keep && params.crewId && UUID.test(params.crewId) ? params.crewId : null);
  const [loadedCrew, setCrew] = useState<Crew | null>(null);
  const [crews, setCrews] = useState<CrewSummary[] | null>(null);
  const [pickOpen, setPickOpen] = useState(false);
  const [occasion, setOccasion] = useState<Occasion>(eventId ? "event" : "dinner");
  const [moreOccasions, setMoreOccasions] = useState(false);
  const [day, setDay] = useState(today);
  const [win, setWin] = useState<[number, number]>(() => suggestWindow("dinner", today, now));
  const [deadlineChoice, setDeadlineChoice] = useState<"default" | "1h" | "before1h">("default");
  // How the group decides, and how long people join and pitch before the vote opens (F12, F20).
  const [decide, setDecide] = useState<"open" | "simple">("open");
  const [pitchFor, setPitchFor] = useState<0 | 1 | 3>(0);
  const [notTonight, setNotTonight] = useState<string[]>([]);
  const [notDraft, setNotDraft] = useState("");
  const [recents, setRecents] = useState<Candidate[]>([]);
  const [extraIds, setExtraIds] = useState<string[]>([]);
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
      setItem({ title: activity.title, window });
      if (!window) return;
      // Today's has already started: offer tomorrow's instead.
      const d = new Date(isoAt(today, window[0])).getTime() < now.getTime() + 45 * 60_000 ? addDays(today, 1) : today;
      setDay(d);
      setWin(window);
    }).catch((e) => setErr(messageFor(e)));
  }, [api, activityId, today, now]);
  useEffect(() => {
    if (!placeId) return;
    api.call("getPlace", { params: { placeId } }).then(({ place }) => {
      setItem({ title: place.name });
      if (place.category !== "drinks" && place.category !== "nightlife") return;
      const o: Occasion = place.category === "drinks" ? "drinks" : "night_out";
      setOccasion(o);
      setWin(suggestWindow(o, today, now));
    }).catch((e) => setErr(messageFor(e)));
  }, [api, placeId, today, now]);
  useEffect(() => {
    if (!eventId) return;
    api.call("getEvent", { params: { eventId } }).then(({ event }) => {
      const next = eventItem(event);
      setItem(next);
      if (next.fixed) {
        setDay(next.fixed.day);
        setWin(next.fixed.window);
      } else if (next.run && next.run[0] > today) {
        setDay(next.run[0]);
        setWin(suggestWindow("event", next.run[0], now));
      }
    }).catch((e) => setErr(messageFor(e)));
  }, [api, eventId, today, now]);
  const meId = s.status === "signedIn" ? s.user.id : null;
  useEffect(() => {
    if (!meId) return;
    // Recent people come from your own crews and plans; contacts are never read here.
    void candidates(api, meId, new Set()).then((l) => setRecents(l.filter((x) => x.from === "A recent plan").slice(0, 8))).catch(() => setRecents([]));
  }, [api, meId]);
  useEffect(() => {
    if (keep) return;
    api.call("listCrews").then((r) => setCrews(r.crews)).catch(() => setCrews([]));
  }, [api, keep]);

  const myId = s.status === "signedIn" ? s.user.id : null;
  const others = (crew?.members ?? []).filter((m) => m.userId !== myId);
  // Still on their way: each keeps its place on the page (M9-04).
  const itemLoading = !!one && !item && !err;
  const crewLoading = !!crewId && !crew && !err;
  const memberIds = [...new Set([...others.map((m) => m.userId), ...extraIds])];
  const people = memberIds.length + 1;
  const addNot = () => {
    const t = notDraft.trim().slice(0, 40);
    if (t && !notTonight.includes(t) && notTonight.length < 20) setNotTonight([...notTonight, t]);
    setNotDraft("");
  };
  // A thing to do can be at any time of day, so its slider covers the whole day.
  const slider = item?.window ? { min: 6 * 60, max: 26 * 60 } : sliderFor(occasion);
  const fixed = item?.fixed;
  const startIso = fixed?.start ?? isoAt(day, win[0]);
  const endIso = fixed?.end ?? isoAt(day, win[1]);
  // A long event offers only the days it runs.
  const run = item?.run;
  const dayList = run
    ? Array.from({ length: 6 }, (_, i) => addDays(run[0] > tonight ? run[0] : tonight, i))
        .filter((d) => d <= run[1])
        .map((d) => ({ day: d, label: relativeDay(d, now) }))
    : days;
  const deadline = useMemo(() => {
    const start = new Date(startIso).getTime();
    const def = defaultDeadline(startIso, now);
    // Whole quarter hours read better ("6pm", not "4:59pm"); always earlier, never later.
    const q = (ms: number) => new Date(Math.floor(ms / 900_000) * 900_000);
    if (deadlineChoice === "1h") return q(Math.min(now.getTime() + 3600_000, start - 15 * 60_000));
    if (deadlineChoice === "before1h") return q(start - 3600_000);
    // Never round a short-notice suggestion back to a time that is too soon.
    const quarter = q(def.getTime());
    return quarter.getTime() > now.getTime() + 10 * 60_000 ? quarter : def;
  }, [deadlineChoice, startIso, now]);
  const startsTooSoon = new Date(startIso).getTime() < now.getTime() + 30 * 60_000;
  const deadlineBad = deadline.getTime() <= now.getTime() + 10 * 60_000;
  // Join and pitch is for the open vote only, and must end before the vote's cutoff (the API refuses it otherwise).
  const pitchFits = (h: number) => now.getTime() + h * 3600_000 < deadline.getTime();
  const pitchOffered = decide === "open";
  const pitchEffective: 0 | 1 | 3 = pitchOffered && pitchFor && pitchFits(pitchFor) ? pitchFor : 0;

  const pickOccasion = (o: Occasion) => {
    setOccasion(o);
    if (!item?.window && !fixed) setWin(suggestWindow(o, day, now));
  };
  const pickDay = (d: string) => {
    setDay(d);
    setWin(item?.window ?? suggestWindow(occasion, d, now));
  };

  const keepHere = async () => {
    setBusy(true);
    setErr(null);
    const kept = await keepPhonePlan(kv, {
      id: newKeptId(),
      // Shown in the list only; the thing's name is never copied into the plan itself.
      targetName: item?.title.slice(0, 80),
      occasion,
      mode: decide,
      // Nothing adds Tilly's picks yet, so none are promised: off, as the web has it.
      tillyPicks: false,
      planDate: day,
      window: { start: startIso, end: endIso },
      cards,
      savedAt: new Date().toISOString(),
    });
    // Stays busy once kept, so a second tap can't keep it twice.
    if (kept === "kept") return router.replace("/plans" as never);
    setBusy(false);
    setErr(kept === "full" ? "This phone already keeps as many plans as it can. Remove one in Plans first." : "This phone couldn't keep it. Try again, or make an account.");
  };

  const create = async () => {
    setBusy(true);
    setErr(null);
    try {
      const { plan } = await api.call("createPlan", {
        body: {
          occasion,
          // The group loop's open vote (In, Maybe, Pass): the plans a shared guest link can open.
          mode: decide,
          ...(crewId ? { crewId } : {}),
          ...(crew?.cityId ? { cityId: crew.cityId } : {}),
          // Only its ID is sent, never its name: a takedown must be able to remove it from the plan.
          ...(cards.length
            ? { request: { planDate: day, window: { start: startIso, end: endIso }, cards } }
            : { planDate: day, proposedWindow: { start: startIso, end: endIso } }),
          deadline: deadline.toISOString(),
          settings: { tillyPicks: false },
          ...(memberIds.length ? { memberIds } : {}),
        },
      });
      // Set after the plan exists: the vote opens at this time; Not tonight is private to you.
      if (pitchEffective) await api.call("updatePlan", { params: { planId: plan.id }, body: { pitchUntil: new Date(now.getTime() + pitchEffective * 3600_000).toISOString() } }).catch(() => undefined);
      if (notTonight.length) await api.call("putNeeds", { params: { planId: plan.id }, body: { notTonight } }).catch(() => undefined);
      router.replace(`/plan/${plan.id}/members?new=1` as never);
    } catch (e) {
      setErr(messageFor(e));
    } finally {
      setBusy(false);
    }
  };

  const shown = moreOccasions ? OCCASIONS : OCCASIONS.slice(0, 8);
  return (
    <Screen testID="new-plan" bottom={keep ? (
      <View style={{ gap: 4 }}>
        <Button full disabled={startsTooSoon || (!!eventId && !item)} loading={busy} onPress={() => void keepHere()} testID="new-plan-keep">Keep on this phone</Button>
        <Button full variant="ghost" onPress={() => router.push("/phone")} testID="new-plan-account">Create account</Button>
      </View>
    ) : <Button full disabled={startsTooSoon || deadlineBad || (!!eventId && !item)} loading={busy} onPress={() => void create()} testID="new-plan-next">Next: invite</Button>}>
      <PlanHeader title="New plan" onBack={back} close />
      {itemLoading ? <View style={{ marginBottom: 12 }} accessible role="progressbar" aria-label="Loading what you picked" aria-busy testID="item-skeleton"><Skeleton height={56} radius={tokens.radius.md} /></View> : null}
      {item ? <View style={{ marginBottom: 12 }}><Notice tone="plain" icon="info">{`Starting with ${item.title} as the first pitch. Your crew can add more.`}</Notice></View> : null}
      {!one && cards.length ? <View style={{ marginBottom: 12 }}><Notice tone="plain" icon="info">{`Starting with ${cards.length} ${cards.length === 1 ? "pitch" : "pitches"} from your Ask. Your crew can add more.`}</Notice></View> : null}
      {keep ? <Notice tone="plain" icon="device-mobile">No account yet: this plan stays on this phone. Make an account to invite friends and vote.</Notice> : <Pressable role="button" aria-label={crewLoading ? "Who: Loading your crew" : crew ? `Who: ${crew.name}. Change` : "Who: pick a crew"} onPress={() => setPickOpen(true)} testID="pick-crew">
        <Card flat style={{ padding: 12, flexDirection: "row", alignItems: "center", gap: 12 }}>
          {crew && others.length ? <AvatarStack people={others.map((m) => ({ name: m.firstName ?? "Friend" }))} size={30} max={4} /> : <IconTile icon="users-three" />}
          <View style={{ flex: 1 }}>
            {crewLoading ? (
              <View accessible role="progressbar" aria-label="Loading your crew" aria-busy testID="crew-skeleton"><LineSkeleton width="60%" /><LineSkeleton width="30%" height={12} box={18} /></View>
            ) : (
              <>
                <Text variant="label">{crew ? crew.name : "Just you for now"}</Text>
                <Text variant="caption" color="muted">{crew ? `${people} people` : "Invite people on the next screen"}</Text>
              </>
            )}
          </View>
          <Text variant="label" color="primary">Change</Text>
        </Card>
      </Pressable>}

      <SectionLabel>What's the occasion?</SectionLabel>
      <View role="radiogroup" aria-label="Occasion" style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
        {shown.map((o) => {
          const on = o.key === occasion;
          return (
            <Pressable key={o.key} role="radio" aria-checked={on} aria-label={o.label} haptic="selection" onPress={() => pickOccasion(o.key)} testID={`occasion-${o.key}`}
              style={{ width: "23%", flexGrow: 1, alignItems: "center", gap: 4, paddingTop: 12, paddingBottom: 10, borderRadius: 16, backgroundColor: on ? c.primary : c.surface, borderWidth: on ? 0 : 1, borderColor: c.line }}>
              <Icon name={o.icon} size={24} weight={on ? "fill" : "regular"} color={on ? c["on-primary"] : c.text} />
              <Text variant="caption" weight={700} color={on ? "on-primary" : "text"}>{o.label}</Text>
            </Pressable>
          );
        })}
      </View>
      <Pressable role="button" feedback="dim" onPress={() => setMoreOccasions((v) => !v)} style={{ minHeight: 44, justifyContent: "center" }}>
        <Text variant="label" color="primary">{moreOccasions ? "Fewer" : "More occasions"}</Text>
      </Pressable>

      <SectionLabel>When</SectionLabel>
      {eventId && itemLoading ? (
        <View aria-hidden testID="event-skeleton"><Skeleton height={76} radius={tokens.radius.lg} /></View>
      ) : fixed ? (
        <Card flat style={{ padding: 16 }}>
          <Text variant="label" testID="event-time">{`${dayText(fixed.day)}, ${rangeText(...fixed.window)}`}</Text>
          <Text variant="caption" color="muted" style={{ marginTop: 6 }}>The date and time come from the event.</Text>
        </Card>
      ) : (
        <>
          <ChipRow scroll label="Day">
            {dayList.map((d) => (
              <Chip key={d.day} selected={d.day === day} onPress={() => pickDay(d.day)}>{d.label}</Chip>
            ))}
          </ChipRow>
          <Card flat style={{ padding: 16, marginTop: 12 }}>
            <View>
              <TimeRangeSlider min={slider.min} max={slider.max} step={15} value={win} onChange={setWin} label="Time that works" />
            </View>
            {keep ? null : <Text variant="caption" color="muted" style={{ marginTop: 6 }}>Everyone slides their own times next. We'll show where you overlap.</Text>}
          </Card>
        </>
      )}
      {startsTooSoon ? <View style={{ marginTop: 10 }}><Notice tone="warning">{fixed ? "This event starts too soon for the crew to answer." : "That starts too soon for the crew to answer. Pick a later time."}</Notice></View> : null}

      <Card flat style={{ paddingHorizontal: 16, paddingVertical: 4, marginTop: 12 }}>
        {keep ? null : <><View style={{ justifyContent: "center", minHeight: 52, paddingVertical: 8 }}>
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
          {deadlineBad ? <Text variant="caption" color="warning" style={{ marginTop: 6 }}>That's too soon for votes. Pick another closing time.</Text>
            : decidesAtClose(deadline.getTime(), startIso) ? <Text variant="caption" color="muted" style={{ marginTop: 6 }} testID="decides-at-close">{DECIDES_AT_CLOSE_LINE}</Text> : null}
        </View></>}
        <View style={{ borderTopWidth: keep ? 0 : 1, borderTopColor: c.line, paddingVertical: 10 }} testID="decide-how">
          <Text variant="label">How do we decide?</Text>
          <View style={{ marginTop: 8 }}>
            <ChipRow label="How do we decide?">
              <Chip size="sm" selected={decide === "open"} onPress={() => setDecide("open")}>Vote together</Chip>
              <Chip size="sm" selected={decide === "simple"} onPress={() => setDecide("simple")}>Simply decide</Chip>
            </ChipRow>
          </View>
          <Text variant="caption" color="muted" style={{ marginTop: 6 }}>{decide === "simple" ? "You get a strong pick and a second best. You choose; people can say not this one." : "Everyone votes In, Maybe or Pass. It decides when all have voted or time is up."}</Text>
        </View>
        {pitchOffered && !keep ? (
          <View style={{ borderTopWidth: 1, borderTopColor: c.line, paddingVertical: 10 }} testID="join-pitch-until">
            <Text variant="label">Join and add places first</Text>
            <View style={{ marginTop: 8 }}>
              <ChipRow label="Join and add places first">
                <Chip size="sm" selected={pitchEffective === 0} onPress={() => setPitchFor(0)}>Vote right away</Chip>
                {pitchFits(1) ? <Chip size="sm" selected={pitchEffective === 1} onPress={() => setPitchFor(1)}>For 1 hour</Chip> : null}
                {pitchFits(3) ? <Chip size="sm" selected={pitchEffective === 3} onPress={() => setPitchFor(3)}>For 3 hours</Chip> : null}
              </ChipRow>
            </View>
            {!pitchFits(1) ? <Text variant="caption" color="muted" style={{ marginTop: 6 }}>The vote closes too soon to add places first.</Text> : null}
          </View>
        ) : null}
        {keep ? null : <View style={{ borderTopWidth: 1, borderTopColor: c.line, paddingVertical: 10 }} testID="not-tonight">
          <Text variant="label">Not tonight</Text>
          <Text variant="caption" color="muted">Things you don't want. Only you see this.</Text>
          <View style={{ marginTop: 8 }}>
            <TextField label="Not tonight" hideLabel value={notDraft} onChangeText={setNotDraft} onSubmitEditing={addNot} placeholder="For example: loud bars" testID="not-tonight-input" />
          </View>
          <Button variant="secondary" size="sm" onPress={addNot} disabled={!notDraft.trim()} testID="not-tonight-add">Add</Button>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6, marginTop: 8 }}>
            {notTonight.map((t) => <Chip key={t} size="sm" selected onPress={() => setNotTonight(notTonight.filter((x) => x !== t))}>{`${t}  x`}</Chip>)}
          </View>
        </View>}
      </Card>
      {err ? <View style={{ marginTop: 12 }}><Notice tone="error">{err}</Notice></View> : null}

      <Sheet open={pickOpen} title="Who's coming?" onClose={() => setPickOpen(false)}>
        <View>
          <Row left={<IconTile icon="user-circle" tone="plain" />} title="Just me for now" detail="Invite by link or from contacts next" onPress={() => { setCrewId(null); setPickOpen(false); }} testID="pick-none" />
          {crews === null && !keep ? <RowsSkeleton label="Loading your crews" testID="pick-skeleton" rows={2} lead={40} /> : null}
          {(crews ?? []).map((cr) => (
            <Row key={cr.id} left={<IconTile icon="users-three" />} title={cr.name} detail={`${cr.memberCount} people`} onPress={() => { setCrewId(cr.id); setPickOpen(false); }} testID={`pick-${cr.id}`}
              right={cr.id === crewId ? <Icon name="check" size={18} weight="bold" /> : null} />
          ))}
          {recents.length ? <SectionLabel>Recent people</SectionLabel> : null}
          {recents.map((p) => (
            <Row key={p.userId} left={<IconTile icon="user-circle" tone="plain" />} title={p.name} detail="From a recent plan" testID={`recent-${p.userId}`}
              onPress={() => setExtraIds(extraIds.includes(p.userId) ? extraIds.filter((x) => x !== p.userId) : [...extraIds, p.userId])}
              right={extraIds.includes(p.userId) ? <Icon name="check" size={18} weight="bold" /> : null} />
          ))}
          {crews && crews.length === 0 ? <Text variant="caption" color="muted" style={{ marginTop: 10 }}>No crews yet. Invite friends on the next screen.</Text> : null}
        </View>
      </Sheet>
    </Screen>
  );
}
