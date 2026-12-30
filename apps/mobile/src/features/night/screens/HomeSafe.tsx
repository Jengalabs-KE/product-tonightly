/**
 * Home safe? (docs/product/11 screen 35; docs/product/03 E5, docs/product/12 E4/E5). The check
 * itself ("Did you get home?"), turning it on for this night, the trusted contact (kept on this
 * phone only), ride links home and the emergency numbers. Route: /plan/<id>/home-safe (B24's
 * `home_safe` notification lands here).
 */
import { Button, Card, Chip, Notice, Text, TextField, Toggle, useTheme } from "@tonightly/ui-native";
import { useLocalSearchParams } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { View } from "react-native";
import { Screen } from "@/src/shell/Screen";
import { useAnalytics, useApi, useShell } from "@/src/shell/Shell";
import { formatPhone, normalisePhone } from "@/src/shell/phone";
import { Appear, useHaptics } from "@/src/ui";
import { NotifyAsk } from "../../plan/ui/NotifyAsk";
import { whatsappToUrl } from "../../plan/logic/invite";
import { phaseOf, type NightCard } from "../logic/card";
import { CHECK_OFFSETS, HOME_SAFE_OFF, SECOND_CHECK_MIN, alertTimes, checkState, checkTime, crewAskedMe, homeSafeText, sharePlanMessage, type CheckState, type HomeSafeSettings, type TrustedContact } from "../logic/homeSafe";
import { EMERGENCY_NUMBERS, rideLinks, smsUrl, telUrl } from "../logic/links";
import { whenText } from "../logic/reminders";
import { useNightPorts } from "../data/ports";
import { homeSafeRefusal, homeSafeWaiting, onHomeSafeSettled, onHomeSafeTold, refusalOf, refusedText, sayUnseen, signedInAs, tellCrewOutcome, type Refusal, type TellOutcome } from "../data/homeSafeTell";
import { keepLateTap } from "../data/notTold";
import { loadContact, loadHomeSafe, saveContact, saveHomeSafe } from "../data/store";
import { useNight } from "../data/useNight";
import { useNightMarks } from "../data/useNightMarks";
import { NightFrame, PlanHeader, SavedCopyNotice, SectionLabel, useBack } from "../ui/parts";
import { HomeSafeSkeleton } from "../ui/skeletons";
import { liveOnWeb, useSpoken } from "../ui/spoken";

export function HomeSafeScreen() {
  const { planId } = useLocalSearchParams<{ planId: string }>();
  const { now } = useNightPorts();
  const n = useNight(planId, { now });
  return (
    <NightFrame n={n} back={`/plan/${planId}/directions`} title="Home safe?" testID="home-safe" skeleton={<HomeSafeSkeleton />} always={<Emergency />}>
      {(card) => <HomeSafe card={card} n={n} />}
    </NightFrame>
  );
}

/** When the first check is, or was: said as past once it is. */
function firstCheckLine(at: number, state: CheckState, now: number, card: NightCard): string {
  const time = (t: number) => whenText(t, card.planDate, card.tz);
  if (at > now) return `First check at ${time(at)}.`;
  // "Now" only for the first two minutes: after that the time is named.
  if (state === "due") return `The first check ${now - at < 2 * 60_000 ? "is now" : `was at ${time(at)}`}. We ask once more at ${time(at + SECOND_CHECK_MIN * 60_000)}.`;
  return `The first check was at ${time(at)}.`;
}

/** The emergency numbers. They need no plan and nothing from the phone's storage, so they never wait. */
function Emergency() {
  const c = useTheme().colors;
  const { device } = useNightPorts();
  return (
    <View style={{ marginTop: 22, padding: 14, borderRadius: 14, backgroundColor: c["error-soft"], gap: 8 }} testID="emergency">
      <Text variant="label">In danger? Call for help.</Text>
      <View style={{ flexDirection: "row", gap: 8 }}>
        {EMERGENCY_NUMBERS.map((num) => (
          <Button key={num} style={{ flex: 1 }} size="sm" variant="danger" onPress={() => void device.open(telUrl(num))} testID={`call-${num}`}>{`Call ${num}`}</Button>
        ))}
      </View>
    </View>
  );
}

function HomeSafe({ card, n }: { card: NightCard; n: ReturnType<typeof useNight> }) {
  const api = useApi();
  const analytics = useAnalytics();
  const play = useHaptics();
  const { kv, session } = useShell();
  const { device, now: nowFn } = useNightPorts();
  const goBack = useBack(`/plan/${card.planId}/directions`);
  const [now, setNow] = useState(nowFn);
  const [s, setS] = useState<HomeSafeSettings | null>(null);
  const [contact, setContact] = useState<TrustedContact | null | undefined>(undefined);
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [phoneErr, setPhoneErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ text: string; tone: "success" | "error" | "plain" } | null>(null);
  const [alertsOn, setAlertsOn] = useState<boolean | null>(null);
  // Set when the route said the plan isn't on right now or the person left it: no retry by itself, the
  // "done" card says so, and "Check again" asks once more.
  const [refusal, setRefusal] = useState<Refusal | null>(() => homeSafeRefusal(card.myId, card.planId));

  useEffect(() => {
    let live = true;
    void loadHomeSafe(kv, card.myId, card.planId).then((x) => live && setS(x));
    void loadContact(kv, card.myId).then((x) => live && setContact(x));
    const id = setInterval(() => setNow(nowFn()), 30_000);
    return () => {
      live = false;
      clearInterval(id);
    };
  }, [kv, card.myId, card.planId, nowFn]);

  const me = card.people.find((p) => p.me);
  const myName = me?.name ?? null;
  const state = s ? checkState(s, now) : "off";
  const phase = phaseOf(card, now);
  const marks = useNightMarks(card.planId, (phase === "on" || phase === "after" || phase === "morning") && !n.fromCache);
  const url = `tonightly://plan/${card.planId}/home-safe`;

  // One change to the phone's alerts at a time, in the order of the taps: a slow one must not set an alert after "I'm home".
  const alerting = useRef<Promise<unknown>>(Promise.resolve());
  const setAlerts = async (next: HomeSafeSettings) => {
    const times = alertTimes(next);
    // Asked of the account, which is gone as soon as a sign-out starts.
    const here = () => session.accountId() === card.myId;
    const off = () => device.cancelAlerts(card.planId).catch(() => undefined);
    if (times.length && here()) {
      const on = await device.scheduleAlerts(card.planId, times, { title: "Home safe?", body: "Tap to let your crew know you got home.", url });
      setAlertsOn(on);
      // Signed out meanwhile: an alert must not come up for the next person.
      if (!here()) await off();
    } else await off();
  };
  const store = async (next: HomeSafeSettings) => {
    setS(next);
    const saved = saveHomeSafe(kv, card.myId, card.planId, next).catch(() => undefined);
    const job = alerting.current.then(() => saved).then(() => setAlerts(next));
    alerting.current = job.catch(() => undefined);
    await job;
  };

  const turnOn = async (offset: number) => {
    const chosen = checkTime(card, offset);
    if (chosen === null) return;
    // What was said about asking again no longer holds.
    setNote(null);
    // Switched on after that time: the first check is now, never at a time already gone (and never "you didn't answer").
    const t = nowFn();
    setNow(t);
    await store({ ...HOME_SAFE_OFF, on: true, at: Math.max(chosen, t) });
  };

  // False once the person has left this screen.
  const onScreen = useRef(true);
  useEffect(() => {
    onScreen.current = true;
    return () => void (onScreen.current = false);
  }, []);
  /** What a try leaves to do, whether or not the person is still on this screen. `at`: when they tapped "I'm home". */
  const afterTry = async (outcome: TellOutcome, at: number | null) => {
    // The server ended the session around this tap, so it may not have been kept.
    if (outcome === "waiting" && at !== null && session.accountId() === null) await keepLateTap(kv, card.myId, card.planId, at);
    // Only "couldn't reach Plansy" retries; a refusal (not on, left) would get the same answer again.
    if (outcome === "waiting") homeSafeWaiting(api, kv, card.myId, signedInAs(session, card.myId));
    if (refusalOf(outcome) && !onScreen.current) await sayUnseen(kv, card.myId, card.planId);
  };

  const imHome = async () => {
    setBusy(true);
    setNote(null);
    const base = s ?? HOME_SAFE_OFF;
    // Saved first, so the checks stop even if the chat can't be reached right now.
    const home = { ...base, on: true, at: base.at ?? now, homeAt: base.homeAt ?? now, told: base.told };
    // Whatever goes wrong here, "Sending" must not stay on screen.
    try {
      await store(home).catch(() => undefined);
      analytics.track("home_safe_confirmed", {}, { planId: card.planId });
      const outcome = await tellCrewOutcome(api, kv, card.myId, card.planId, signedInAs(session, card.myId));
      setS(await loadHomeSafe(kv, card.myId, card.planId));
      await afterTry(outcome, home.homeAt);
      // The success tap comes only once the server has it.
      if (outcome === "told") play("success");
      setRefusal(refusalOf(outcome));
      setNote(outcome === "told"
        ? { text: "Your crew knows you're home.", tone: "success" }
        : refusedText(outcome) !== null
          ? { text: refusedText(outcome)!, tone: "error" }
          : { text: "Saved, but your crew hasn't been told yet: we couldn't reach Plansy. We'll keep trying while Plansy is open. You can also message them yourself.", tone: "error" });
    } finally {
      setBusy(false);
    }
  };

  // A retry got through (here or from another screen): show it.
  useEffect(
    () => onHomeSafeTold(() => void loadHomeSafe(kv, card.myId, card.planId).then((x) => {
      setS(x);
      if (x.told) setNote({ text: "Your crew knows you're home.", tone: "success" });
    })),
    [kv, card.myId, card.planId],
  );

  // Refused, or too old, while a retry was trying: say so here too, not "we'll keep trying".
  useEffect(
    () => onHomeSafeSettled((userId, planId) => {
      if (userId === card.myId && planId === card.planId) setRefusal(homeSafeRefusal(userId, planId));
    }),
    [card.myId, card.planId],
  );

  /**
   * "Try again now", and "Check again" after a refusal: only the post (no second "confirmed" event,
   * no settings rewrite). One route call per tap. A refusal starts no background retry; only "couldn't
   * reach Plansy" does, so the words "we'll keep trying" stay true.
   */
  const tellAgain = async () => {
    setBusy(true);
    setNote(null);
    try {
      const outcome = await tellCrewOutcome(api, kv, card.myId, card.planId, signedInAs(session, card.myId));
      setS(await loadHomeSafe(kv, card.myId, card.planId));
      await afterTry(outcome, s?.homeAt ?? null);
      if (outcome === "told") play("success");
      setRefusal(refusalOf(outcome));
      setNote(outcome === "told"
        ? { text: "Your crew knows you're home.", tone: "success" }
        : refusedText(outcome) !== null
          ? { text: refusedText(outcome)!, tone: "error" }
          : { text: "Still couldn't reach Plansy. We'll keep trying while Plansy is open.", tone: "error" });
    } finally {
      setBusy(false);
    }
  };

  const turnOff = () => {
    setNote(null);
    void store(HOME_SAFE_OFF);
  };

  const notYet = async () => {
    const base = s ?? HOME_SAFE_OFF;
    // The time of the tap, not of the last redraw: before or after the first check decides which alerts stay.
    const t = nowFn();
    setNow(t);
    await store({ ...base, on: true, at: base.at ?? t, snoozedAt: t });
    setNote({ text: "We'll ask again in 30 minutes.", tone: "plain" });
  };

  const saveTrusted = async () => {
    const e164 = normalisePhone(phone);
    if (!e164) {
      setPhoneErr("Type a phone number, like 0712 345 678.");
      return;
    }
    const c2 = { name: name.trim(), phone: e164 };
    await saveContact(kv, card.myId, c2);
    setContact(c2);
    setEditing(false);
    setPhoneErr(null);
  };

  const removeTrusted = async () => {
    await saveContact(kv, card.myId, null);
    setContact(null);
    setEditing(false);
  };

  // A friend asked "Home safe?" (T42): the notification lands here, so "I'm home" is one tap away.
  const crewAsked = crewAskedMe(marks.view);
  const asking = state === "due" || state === "second" || state === "missed" || (phase === "after" && state === "off") || (crewAsked && state !== "done");

  const doneLine = s?.told
    ? "Your crew can see it on the night card. Sleep well."
    : busy
      ? "Sending to your crew…"
      : refusal
        ? `${refusedText(refusal)} Your crew wasn't told. You can message them yourself.`
        : "Your crew hasn't been told yet. We'll keep trying while Plansy is open, or message them yourself.";
  // Spoken only once the person has tapped something here: opening the screen says nothing by itself.
  useSpoken(state === "done" ? `You're home. ${doneLine}` : note?.text ?? null, busy || note !== null);

  // What the phone keeps is read before anything below the header is drawn, so nothing jumps (M9-05).
  const ready = s !== null && contact !== undefined;

  return (
    <Screen testID="home-safe">
      <PlanHeader title="Home safe?" sub={card.venue?.name ?? card.title} onBack={goBack} />
      <SavedCopyNotice n={n} now={now} />
      {!ready ? <HomeSafeSkeleton /> : (
      <Appear>
        {state === "done" ? (
          <Card style={{ padding: 18 }}>
            <View style={{ gap: 6 }} testID="home-done">
              <Text variant="title-2" heading>You're home.</Text>
              <Text variant="body" color="text-2" testID="home-done-line" aria-live={liveOnWeb()}>{doneLine}</Text>
              {/* One button either way. After a refusal it asks once more: the plan may be on again, or the person back on it. None once it is too late to send. */}
              {s?.told || busy || refusal === "late" ? null : refusal
                ? <Button variant="secondary" size="sm" onPress={() => void tellAgain()} testID="check-again">Check again</Button>
                : <Button variant="secondary" size="sm" onPress={() => void tellAgain()} testID="tell-again">Try again now</Button>}
            </View>
          </Card>
        ) : asking ? (
          <Card style={{ padding: 18 }}>
            <View style={{ gap: 12 }} testID="home-check">
              <Text variant="title-2" heading>Did you get home?</Text>
              <Text variant="body" color="text-2">{crewAsked ? "Someone in your crew asked. Tap once and they see you're home safe on the night card." : "Tap once and your crew sees you're home safe on the night card."}</Text>
              <Button full loading={busy} onPress={() => void imHome()} testID="im-home">I'm home</Button>
              <Button full variant="secondary" onPress={() => void notYet()} testID="not-yet">Not yet</Button>
              {state === "missed" ? <Notice tone="warning">You didn't answer the check. If you're OK, tap I'm home.</Notice> : null}
            </View>
          </Card>
        ) : null}
        {note ? <View style={{ marginTop: 10 }} testID="home-note"><Notice tone={note.tone === "plain" ? "plain" : note.tone}>{note.text}</Notice></View> : null}

        {state !== "done" ? (
          <>
            <SectionLabel>The check</SectionLabel>
            <Toggle label="Ask if I got home" description={checkTime(card, 0) === null ? "The plan has no time yet, so there's nothing to set the check by." : "We ask once, then once more 30 minutes later. Your crew sees only that you're home."}
              disabled={checkTime(card, 0) === null} checked={!!s?.on} onChange={(v) => (v ? void turnOn(0) : turnOff())} />
            {s?.on && s.at !== null ? (
              <View style={{ gap: 8, marginTop: 6 }} testID="check-times">
                <Text variant="caption" color="muted">{firstCheckLine(s.at, state, now, card)}</Text>
                <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
                  {CHECK_OFFSETS.map((o) => {
                    const at = checkTime(card, o);
                    // A time already gone is not offered (the one already chosen stays, so it can be seen).
                    return at === null || (at <= now && s.at !== at) ? null : (
                      <Chip key={o} selected={s.at === at} onPress={() => { if (s.at !== at) void turnOn(o); }}>{`${o === 0 ? "When it ends" : `${o / 60} h later`} (${whenText(at, card.planDate, card.tz)})`}</Chip>
                    );
                  })}
                </View>
                {alertsOn === false ? <Notice tone="plain">Notifications are off on this phone, so the check waits here in Plansy. Turn on plan updates to get it on your lock screen.</Notice> : null}
                <NotifyAsk surface="home_safe" />
              </View>
            ) : null}
            <Text variant="caption" color="muted" style={{ marginTop: 8 }}>
              If you don't answer either check, Plansy can't tell your trusted contact by itself yet. Send them your plan before you go, so they know where you are.
            </Text>
          </>
        ) : null}

        <SectionLabel>Trusted contact</SectionLabel>
        {contact && !editing ? (
          <View style={{ gap: 8 }} testID="contact">
            <Text variant="label">{`${contact.name || "Your contact"} · ${formatPhone(contact.phone)}`}</Text>
            <View style={{ flexDirection: "row", gap: 8 }}>
              <Button style={{ flex: 1 }} size="sm" variant="whatsapp" icon="whatsapp-logo" onPress={() => void device.open(whatsappToUrl(contact.phone, state === "done" ? homeSafeText(myName) : sharePlanMessage(card, myName)))} testID="contact-whatsapp">
                {state === "done" ? "Tell them I'm home" : "Send my plan"}
              </Button>
              <Button style={{ flex: 1 }} size="sm" variant="secondary" onPress={() => void device.open(smsUrl(contact.phone, state === "done" ? homeSafeText(myName) : sharePlanMessage(card, myName)))} testID="contact-sms">Text instead</Button>
            </View>
            <Button size="sm" variant="ghost" onPress={() => { setName(contact.name); setPhone(contact.phone); setEditing(true); }} testID="contact-edit">Change</Button>
          </View>
        ) : contact === undefined ? null : (
          <View style={{ gap: 10 }} testID="contact-form">
            <Text variant="caption" color="muted">Someone you'd want to know where you are. Kept on this phone only: Plansy never sees or messages them.</Text>
            <TextField label="Their name" value={name} onChangeText={setName} maxLength={40} outline testID="contact-name" />
            <TextField label="Their phone number" value={phone} onChangeText={(t) => { setPhone(t); setPhoneErr(null); }} keyboardType="phone-pad" outline error={phoneErr ?? undefined} testID="contact-phone" />
            <View style={{ flexDirection: "row", gap: 8 }}>
              <Button style={{ flex: 1 }} size="sm" onPress={() => void saveTrusted()} testID="contact-save">Save</Button>
              {contact ? <Button style={{ flex: 1 }} size="sm" variant="ghost" onPress={() => void removeTrusted()} testID="contact-remove">Remove</Button> : null}
            </View>
          </View>
        )}

        <SectionLabel>Ride home</SectionLabel>
        <View style={{ flexDirection: "row", gap: 8 }}>
          {rideLinks(card.venue, { home: true }).map((r) => (
            <Button key={r.key} style={{ flex: 1 }} size="sm" variant="secondary" onPress={() => { analytics.track("ride_link_tapped", {}, { planId: card.planId }); void device.open(r.url); }} testID={`home-ride-${r.key}`}>{r.label}</Button>
          ))}
        </View>
        <Text variant="caption" color="muted" style={{ marginTop: 6 }}>Use the ride app's own "share trip" so someone can follow the ride.</Text>
      </Appear>
      )}
      <Emergency />
    </Screen>
  );
}
