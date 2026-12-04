/**
 * New plan (screen 21), Simple mode first (plan/12 1.0, decision 36): 4 steps, at most 6 taps.
 * 1 What and when. 2 Options: "Use these 3", or "Let Tilly pick" one. 3 Share one message. 4 Book, on the plan.
 * "More options" is one tap away on every step and never shown first: it opens the open vote's set-up.
 */
import { Button, Card, Chip, ChipRow, Icon, Notice, Sheet, Text, useTheme } from "@tonightly/ui-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useEffect, useMemo, useState } from "react";
import { Linking, Pressable, Share, View } from "react-native";
import { messageFor } from "@/src/shell/api";
import { Screen } from "@/src/shell/Screen";
import { useApi, useAnalytics, useSession } from "@/src/shell/Shell";
import { COPY } from "../logic/copy";
import { inviteMessage, whatsappShareUrl } from "../logic/invite";
import { OCCASIONS, sliderFor, type Occasion } from "../logic/rules";
import { optionsReady, simpleBody, type CreateBody, rsvpShareMessage, simpleShareMessage, STEP_LABELS, tillyBody, type SimpleInput, type SimpleStep } from "../logic/simple";
import { addDays, clockShort, dayChoices, dayOf, isoAt, minutesOf, windowText } from "../logic/time";
import type { Crew, CrewSummary, PlaceCard, Plan } from "../logic/types";
import { NotifyAsk } from "../ui/NotifyAsk";
import { IconTile, PlanHeader, Row, SectionLabel, useBack } from "../ui/parts";
import { OpenPlanForm, type OpenStart } from "./OpenPlanForm";

export { suggestWindow } from "./OpenPlanForm";
import { suggestWindow } from "./OpenPlanForm";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const FOOD = new Set<Occasion>(["dinner", "lunch", "breakfast", "brunch", "munchies", "coffee", "date"]);

export function NewPlanScreen({ now: nowProp }: { now?: Date } = {}) {
  const [more, setMore] = useState<OpenStart | null>(null);
  if (more) return <OpenPlanForm now={nowProp} start={more} onBackToSimple={() => setMore(null)} />;
  return <SimplePlan now={nowProp} onMore={setMore} />;
}

function SimplePlan({ now: nowProp, onMore }: { now?: Date; onMore: (s: OpenStart) => void }) {
  const api = useApi();
  const router = useRouter();
  const s = useSession();
  const analytics = useAnalytics();
  const c = useTheme().colors;
  const back = useBack("/plans");
  const params = useLocalSearchParams<{ crewId?: string; again?: string }>();
  const [now] = useState(() => nowProp ?? new Date());
  const today = dayOf(now);
  const days = useMemo(() => dayChoices(today), [today]);

  const [step, setStep] = useState<SimpleStep>(1);
  const [crewId, setCrewId] = useState<string | null>(params.crewId && UUID.test(params.crewId) ? params.crewId : null);
  const [crew, setCrew] = useState<Crew | null>(null);
  const [crews, setCrews] = useState<CrewSummary[] | null>(null);
  const [pickOpen, setPickOpen] = useState(false);
  const [occasion, setOccasion] = useState<Occasion>("dinner");
  const [moreOccasions, setMoreOccasions] = useState(false);
  const [day, setDay] = useState(today);
  const [win, setWin] = useState<[number, number]>(() => suggestWindow("dinner", today, now));
  const [places, setPlaces] = useState<PlaceCard[] | null>(null);
  const [kept, setKept] = useState<string[]>([]);
  const [tillyPick, setTillyPick] = useState<PlaceCard | null>(null);
  const [plan, setPlan] = useState<Plan | null>(null);
  const [busy, setBusy] = useState(false);
  const [shared, setShared] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  // "Same again": the last plan's occasion and time, a week on. Fresh picks.
  useEffect(() => {
    const id = params.again;
    if (!id || !UUID.test(id)) return;
    api.call("getPlan", { params: { planId: id } }).then(({ plan: old }) => {
      if (old.crewId) setCrewId(old.crewId);
      setOccasion(old.occasion);
      const w = old.agreedWindow ?? old.proposedWindow;
      const d = addDays(old.planDate ?? today, 7);
      setDay(d > today ? d : addDays(today, 7));
      if (w) {
        const sl = sliderFor(old.occasion);
        const a = Math.max(sl.min, minutesOf(w.start, old.planDate ?? today));
        const b = Math.min(sl.max, a + Math.max(60, Math.round((Date.parse(w.end) - Date.parse(w.start)) / 60_000)));
        setWin([a, b]);
      }
    }).catch(() => undefined);
  }, [api, params.again, today]);

  useEffect(() => {
    if (!crewId) return;
    api.call("getCrew", { params: { crewId } }).then((r) => setCrew(r.crew)).catch(() => setCrew(null));
  }, [api, crewId]);
  useEffect(() => {
    api.call("listCrews").then((r) => setCrews(r.crews)).catch(() => setCrews([]));
  }, [api]);

  const myId = s.status === "signedIn" ? s.user.id : null;
  const others = (crewId && crew?.id === crewId ? crew.members : []).filter((m) => m.userId !== myId);
  const input: SimpleInput = { occasion, day, win, crewId, cityId: crew?.cityId ?? null, memberIds: others.map((m) => m.userId) };
  const startsTooSoon = new Date(isoAt(day, win[0])).getTime() < now.getTime() + 30 * 60_000;
  const slider = sliderFor(occasion);
  const usual = suggestWindow(occasion, day, now);
  const len = usual[1] - usual[0];
  const times = [usual[0], usual[0] + 60, usual[0] + 120].filter((m) => m + len <= slider.max + 60);

  // Step 2 looks for places the moment it opens: the app's own suggestions, nothing else.
  useEffect(() => {
    if (step !== 2 || places) return;
    api.call("searchPlaces", { query: { limit: 6, ...(FOOD.has(occasion) ? { category: "food" } : {}), ...(crew?.cityId ? { cityId: crew.cityId } : {}) } })
      .then((r) => {
        const open = r.places.filter((p) => p.status === "open").slice(0, 3);
        setPlaces(open);
        setKept(open.map((p) => p.id));
      })
      .catch(() => setPlaces([]));
  }, [api, step, places, occasion, crew?.cityId]);

  const create = async (body: CreateBody) => {
    setBusy(true);
    setErr(null);
    try {
      const { plan: p } = await api.call("createPlan", { body });
      setPlan(p);
      setStep(3);
    } catch (e) {
      setErr(messageFor(e));
    } finally {
      setBusy(false);
    }
  };

  const useThese = () => void create(simpleBody(input, kept));
  // "Let Tilly pick" only names a ticked place; nothing is created until the organiser confirms it.
  const keptPlaces = (places ?? []).filter((p) => kept.includes(p.id));
  const letTillyPick = () => {
    const first = keptPlaces[0];
    if (first) setTillyPick(first);
  };
  const confirmTilly = () => {
    if (tillyPick) void create(tillyBody(input, tillyPick.id));
  };

  const organiser = s.status === "signedIn" ? s.user.firstName ?? null : null;
  const optionNames = keptPlaces.map((p) => p.name);
  const isRsvp = plan?.loop?.shape === "rsvp";
  const shareNames = isRsvp && tillyPick ? [tillyPick.name] : optionNames;
  const message = plan
    ? shareNames.length === 0
      ? inviteMessage({ organiser, occasion: plan.occasion, planDate: plan.planDate, window: plan.agreedWindow ?? plan.proposedWindow, linkCode: plan.linkCode, keycode: plan.keycode })
      : isRsvp && tillyPick
      ? rsvpShareMessage({ organiser, occasion: plan.occasion, day: plan.planDate ?? day, window: plan.agreedWindow ?? plan.proposedWindow, place: tillyPick.name, linkCode: plan.linkCode, keycode: plan.keycode })
      : simpleShareMessage({ organiser, occasion: plan.occasion, day: plan.planDate ?? day, window: isRsvp ? plan.agreedWindow ?? plan.proposedWindow : plan.proposedWindow, options: shareNames, linkCode: plan.linkCode, keycode: plan.keycode })
    : "";
  const shareWhatsApp = async () => {
    setShared(true);
    analytics.track("invite_sent", { channel: "whatsapp" }, { planId: plan!.id });
    await Linking.openURL(whatsappShareUrl(message)).catch(() => setErr("WhatsApp didn't open. Use Share instead."));
  };
  const shareOther = async () => {
    setShared(true);
    await Share.share({ message }).catch(() => undefined);
  };

  const bottom = step === 1 ? (
    <Button full disabled={startsTooSoon} onPress={() => setStep(2)} testID="simple-next">Next: options</Button>
  ) : step === 2 && tillyPick ? (
    <View style={{ gap: 8 }}>
      <Button full icon="sparkle" loading={busy} onPress={confirmTilly} testID="tilly-confirm">{COPY.tillyConfirm(tillyPick.name)}</Button>
      <Button full variant="secondary" disabled={busy} onPress={() => setTillyPick(null)} testID="tilly-back">{COPY.tillyBack}</Button>
    </View>
  ) : step === 2 ? (
    <View style={{ gap: 8 }}>
      <Button full disabled={!optionsReady(kept.length)} loading={busy} onPress={useThese} testID="use-these">{kept.length === 2 ? "Use these 2" : COPY.useThese}</Button>
      <Button full variant="glow" icon="sparkle" disabled={keptPlaces.length === 0} loading={busy} onPress={letTillyPick} testID="let-tilly-pick">{COPY.letTillyPick}</Button>
    </View>
  ) : (
    <Button full variant={shared ? "primary" : "secondary"} onPress={() => router.replace(`/plan/${plan!.id}` as never)} testID="open-plan">{shared ? "Open the plan" : "Skip sharing for now"}</Button>
  );

  const shown = moreOccasions ? OCCASIONS : OCCASIONS.slice(0, 8);
  return (
    <Screen testID="new-plan" bottom={bottom}>
      <PlanHeader title={COPY.simpleTitle} sub={`Step ${step} of 4: ${STEP_LABELS[step - 1]}`} onBack={step === 1 ? back : step === 2 ? () => (tillyPick ? setTillyPick(null) : setStep(1)) : back} close={step === 1} />
      <View role="list" aria-label="Steps" style={{ flexDirection: "row", gap: 6, marginBottom: 8 }} testID="simple-steps">
        {STEP_LABELS.map((label, i) => (
          <View key={label} role="listitem" aria-label={`${label}${i + 1 === step ? ", now" : i + 1 < step ? ", done" : ""}`} style={{ flex: 1, gap: 4 }} testID={`step-${i + 1}`}>
            <View style={{ height: 6, borderRadius: 3, backgroundColor: i + 1 < step ? c.success : i + 1 === step ? c.primary : c.line }} />
            <Text variant="caption" weight={i + 1 === step ? 700 : 500} color={i + 1 > step ? "muted" : "text"}>{label}</Text>
          </View>
        ))}
      </View>

      {step === 1 ? (
        <View testID="simple-step-1">
          <Pressable role="button" aria-label={crew ? `Who: ${crew.name}. Change` : "Who: just you for now. Change"} onPress={() => setPickOpen(true)} testID="pick-crew">
            <Card flat style={{ padding: 12, flexDirection: "row", alignItems: "center", gap: 12 }}>
              <IconTile icon="users-three" />
              <View style={{ flex: 1 }}>
                <Text variant="label">{crew ? crew.name : "Just you for now"}</Text>
                <Text variant="caption" color="muted">{crew ? `${others.length + 1} people` : "Friends join from the link"}</Text>
              </View>
              <Text variant="label" color="primary">Change</Text>
            </Card>
          </Pressable>
          <SectionLabel>What's the plan?</SectionLabel>
          <View role="radiogroup" aria-label="Occasion" style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
            {shown.map((o) => {
              const on = o.key === occasion;
              return (
                <Pressable key={o.key} role="radio" aria-checked={on} aria-label={o.label} onPress={() => { setOccasion(o.key); setWin(suggestWindow(o.key, day, now)); }} testID={`occasion-${o.key}`}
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
              <Chip key={d.day} selected={d.day === day} onPress={() => { setDay(d.day); setWin(suggestWindow(occasion, d.day, now)); }}>{d.label}</Chip>
            ))}
          </ChipRow>
          <View style={{ marginTop: 10 }}>
            <ChipRow label="Start time">
              {times.map((m) => (
                <Chip key={m} selected={win[0] === m} onPress={() => setWin([m, m + len])}>{clockShort(m)}</Chip>
              ))}
            </ChipRow>
          </View>
          <Text variant="caption" color="muted" style={{ marginTop: 8 }} testID="when-text">{windowText({ start: isoAt(day, win[0]), end: isoAt(day, win[1]) }, day)}</Text>
          {startsTooSoon ? <View style={{ marginTop: 10 }}><Notice tone="warning">That starts too soon for friends to answer. Pick a later time.</Notice></View> : null}
        </View>
      ) : null}

      {step === 2 && tillyPick ? (
        <View testID="tilly-confirm-step" style={{ gap: 10 }}>
          <Text variant="title-3" heading>{COPY.tillyConfirmTitle}</Text>
          <Card flat style={{ padding: 14 }}>
            <Text variant="label" testID="tilly-pick-name">{tillyPick.name}</Text>
            <Text variant="caption" color="muted">{tillyPick.pricePerHeadMinor ? `About KSh ${Math.round(tillyPick.pricePerHeadMinor / 100).toLocaleString("en-US")} a head` : "Price not listed"}</Text>
          </Card>
          <Text variant="body" color="text-2" testID="tilly-confirm-hint">{COPY.tillyConfirmHint}</Text>
        </View>
      ) : null}

      {step === 2 && !tillyPick ? (
        <View testID="simple-step-2" style={{ gap: 10 }}>
          <Text variant="title-3" heading>Which places?</Text>
          <Text variant="body" color="text-2">Friends tap the one that works for them. The most picks wins.</Text>
          {places === null ? <Text variant="body" color="muted">{COPY.noOptionsYet}</Text> : null}
          {places && places.length === 0 ? <Notice tone="plain">We couldn't find places to suggest yet. Try More options and add one yourself.</Notice> : null}
          {(places ?? []).map((p) => {
            const on = kept.includes(p.id);
            return (
              <Pressable key={p.id} role="checkbox" aria-checked={on} aria-label={p.name} onPress={() => setKept((k) => (on ? k.filter((x) => x !== p.id) : [...k, p.id]))} testID={`option-${p.id}`}>
                <Card flat style={{ padding: 14, flexDirection: "row", alignItems: "center", gap: 12, borderWidth: on ? 2 : 0, borderColor: c.primary }}>
                  <Icon name={on ? "check-circle" : "plus"} size={22} weight={on ? "fill" : "regular"} color={on ? c.primary : c["text-muted"]} />
                  <View style={{ flex: 1 }}>
                    <Text variant="label">{p.name}</Text>
                    <Text variant="caption" color="muted">{p.pricePerHeadMinor ? `About KSh ${Math.round(p.pricePerHeadMinor / 100).toLocaleString("en-US")} a head` : "Price not listed"}</Text>
                  </View>
                </Card>
              </Pressable>
            );
          })}
          {places && places.length > 0 && !optionsReady(kept.length) ? <Text variant="caption" color="warning">Keep 2 or 3 places.</Text> : null}
          <Text variant="caption" color="muted" testID="tilly-caption">{COPY.tillyCaption}</Text>
        </View>
      ) : null}

      {step === 3 && plan ? (
        <View testID="simple-step-3" style={{ gap: 12 }}>
          <Text variant="title-3" heading>{isRsvp ? COPY.shareTitleRsvp : COPY.shareTitle}</Text>
          <Text variant="body" color="text-2" testID="share-hint">{isRsvp ? COPY.shareHintRsvp : COPY.shareHint}</Text>
          <Card flat style={{ padding: 14 }}><Text variant="body" testID="share-message">{message}</Text></Card>
          <Button variant="whatsapp" full icon="whatsapp-logo" onPress={() => void shareWhatsApp()} testID="share-whatsapp">Share on WhatsApp</Button>
          <Pressable role="button" onPress={() => void shareOther()} style={{ minHeight: 44, justifyContent: "center", alignItems: "center" }} testID="share-other"><Text variant="label" color="primary">Share another way</Text></Pressable>
          <Text variant="caption" color="muted">{COPY.silentCounted}</Text>
          <NotifyAsk surface="plan_create" />
        </View>
      ) : null}

      {err ? <View style={{ marginTop: 12 }}><Notice tone="error">{err}</Notice></View> : null}
      {step !== 3 ? (
        <Pressable role="button" onPress={() => onMore({ crew, crewId, occasion, day, win })} style={{ minHeight: 44, justifyContent: "center", marginTop: 14 }} testID="more-options">
          <Text variant="label" color="primary">{COPY.moreOptions}</Text>
          <Text variant="caption" color="muted">{COPY.moreOptionsHint}</Text>
        </Pressable>
      ) : null}

      <Sheet open={pickOpen} title="Who's coming?" onClose={() => setPickOpen(false)}>
        <View>
          <Row left={<IconTile icon="user-circle" tone="plain" />} title="Just me for now" detail="Friends join from the link" onPress={() => { setCrewId(null); setCrew(null); setPickOpen(false); }} testID="pick-none" />
          {(crews ?? []).map((cr) => (
            <Row key={cr.id} left={<IconTile icon="users-three" />} title={cr.name} detail={`${cr.memberCount} people`} onPress={() => { setCrewId(cr.id); setPickOpen(false); }} testID={`pick-${cr.id}`}
              right={cr.id === crewId ? <Icon name="check" size={18} weight="bold" /> : null} />
          ))}
        </View>
      </Sheet>
    </Screen>
  );
}
