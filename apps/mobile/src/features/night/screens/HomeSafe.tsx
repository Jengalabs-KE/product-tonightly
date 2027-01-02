/**
 * Home safe? (docs/product/11 screen 35; docs/product/03 E5, docs/product/12 E4/E5). The check
 * itself ("Did you get home?"), turning it on for this night, the trusted contact (kept on this
 * phone only), ride links home and the emergency numbers. Route: /plan/<id>/home-safe (B24's
 * `home_safe` notification lands here).
 */
import { Card, Chip, Notice, Text, TextField, Toggle, useTheme } from "@tonightly/ui-native";
import { Button, HALF, PAIR } from "../../plan/ui/Button";
import { useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import { AppState, View } from "react-native";
import { Screen } from "@/src/shell/Screen";
import { useLinesAbove } from "@/src/shell/LinesAbove";
import { useAnalytics, useShell } from "@/src/shell/Shell";
import { formatPhone, normalisePhone } from "@/src/shell/phone";
import { Appear, radius, Settle, SETTLE_MS, Skeleton, Steady, TELLS_MS, useHeld } from "@/src/ui";
import { NotifyAsk } from "../../plan/ui/NotifyAsk";
import { whatsappToUrl } from "../../plan/logic/invite";
import { cardTimes, isOn, isOver, phaseOf, type NightCard } from "../logic/card";
import { CHECK_OFFSETS, HOME_SAFE_OFF, checkState, checkTime, comingTimes, crewAskedMe, homeSafeText, sharePlanMessage, type CheckState, type HomeSafeSettings, type TrustedContact } from "../logic/homeSafe";
import { EMERGENCY_NUMBERS, rideLinks, smsUrl, telUrl } from "../logic/links";
import { whenText } from "../logic/reminders";
import { useNightPorts } from "../data/ports";
import { loadContact, saveContact } from "../data/store";
import { HERE_ONLY, useHomeSafe } from "../data/useHomeSafe";
import { useNight, type UseNight } from "../data/useNight";
import { useNightMarks } from "../data/useNightMarks";
import { copyLine, Held, HELP, NO_SUB, NoCard, PlanHeader, SavedCopyNotice, SectionLabel, TryOrCall, useBack, useHeight } from "../ui/parts";
import { CheckSkeleton } from "../ui/skeletons";
import { liveOnWeb, useSpoken } from "../ui/spoken";

export function HomeSafeScreen() {
  const { planId } = useLocalSearchParams<{ planId: string }>();
  const { now } = useNightPorts();
  const n = useNight(planId, { now });
  return <Steady help={HELP}><HomeSafe planId={planId} n={n} card={n.loading ? null : n.card} /></Steady>;
}

/** When the first check is, or was, and every ask still to come after it. `alertsOn`: whether the phone has the alerts, null while it has not answered. */
function firstCheckLine(s: HomeSafeSettings & { at: number }, state: CheckState, now: number, card: NightCard, alertsOn: boolean | null): string {
  const time = (t: number) => whenText(t, card.planDate, card.tz);
  const { at } = s;
  const coming = comingTimes(s, now);
  const here = alertsOn === false ? HERE_ONLY : "";
  const setting = alertsOn === null && coming.length ? " Setting the alert on your phone…" : "";
  if (at > now) return `First check at ${time(at)}${here}.${setting}`;
  // "Now" only for the first two minutes: after that the time is named.
  const first = `The first check ${state === "due" && now - at < 2 * 60_000 ? "is now" : `was at ${time(at)}`}.`;
  if (!coming.length) return first;
  return `${first} We ask ${coming.length === 1 ? "once more" : "again"} at ${coming.map(time).join(" and ")}${here}.${setting}`;
}

/**
 * The emergency numbers, right under the header from the first drawing on, whatever the page is doing and whatever
 * the hour: nothing on the page moves them. They need no plan and nothing from the phone's storage, so they never wait. When
 * a line above every page moved them they answer where they stood and where nothing else did; only a place where another
 * button stood less than a second ago opens nothing (`Steady`). 52 high, on the page's own white or dark so the words are
 * 4.5 to 1 or more.
 */
function Emergency() {
  const c = useTheme().colors;
  const { device } = useNightPorts();
  return (
    <View style={{ marginBottom: 2, padding: 14, borderRadius: 14, backgroundColor: c["error-soft"], gap: 8 }} testID="emergency">
      <Text variant="label">In danger? Call for help.</Text>
      <View style={PAIR}>
        {EMERGENCY_NUMBERS.map((num) => (
          <Button key={num} style={{ ...HALF, backgroundColor: c.surface, borderColor: c["error-strong"] }} variant="danger" onPress={() => void device.open(telUrl(num))} testID={`call-${num}`}>{`Call ${num}`}</Button>
        ))}
      </View>
    </View>
  );
}

/**
 * One page in every state: the numbers, the trusted contact and the rides home stand first and in the same place, with
 * the plan, before it is read, and when it can't be. None of them needs it. `card`: null while there is none.
 */
function HomeSafe({ planId, card, n }: { planId: string; card: NightCard | null; n: UseNight }) {
  const analytics = useAnalytics();
  const { kv } = useShell();
  const { device, now: nowFn } = useNightPorts();
  const goBack = useBack(`/plan/${planId}/directions`);
  const myId = card?.myId ?? n.myId;
  const [now, setNow] = useState(nowFn);
  const [contact, setContact] = useState<TrustedContact | null | undefined>(undefined);
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [phoneErr, setPhoneErr] = useState<string | null>(null);
  const { s, busy, note, say, unsaved, homeElsewhere, alertsOn, store, setAgain, imHome, tellAgain, notYet, reload, doneLine, again } = useHomeSafe({ myId: myId ?? "", planId, planDate: card?.planDate ?? null, tz: card?.tz ?? "UTC" }, now);
  useEffect(() => (myId ? reload() : undefined), [reload, myId]);
  // The page opens, or the person comes back from the phone's settings: the alerts are set again, or the page says that they are not.
  useEffect(() => {
    if (!myId) return;
    void setAgain();
    const sub = AppState.addEventListener("change", (x) => {
      if (x !== "active") return;
      setNow(nowFn());
      void setAgain();
    });
    return () => sub.remove();
  }, [myId, setAgain, nowFn]);

  useEffect(() => {
    let live = true;
    if (myId) void loadContact(kv, myId).then((x) => live && setContact(x));
    const id = setInterval(() => setNow(nowFn()), 30_000);
    return () => {
      live = false;
      clearInterval(id);
    };
  }, [kv, myId, nowFn]);

  // The words change the moment an ask comes, not at the next redraw.
  const coming = s ? comingTimes(s, now) : [];
  const next = coming[0] ?? null;
  useEffect(() => {
    const wait = next === null ? Infinity : next - nowFn();
    if (wait > 60_000) return;
    const id = setTimeout(() => setNow(nowFn()), Math.max(0, wait));
    return () => clearTimeout(id);
  }, [next, now, nowFn]);

  const me = card?.people.find((p) => p.me);
  const myName = me?.name ?? null;
  const state = s ? checkState(s, now) : "off";
  const phase = card ? phaseOf(card, now) : null;
  // Its day has come and nobody wrote down an hour: the night may well be on.
  const unknownHour = phase === "today" && !!card && cardTimes(card) === null;
  const marks = useNightMarks(planId, phase !== null && (isOn(phase) || isOver(phase) || unknownHour) && !n.fromCache);
  const turnOn = async (offset: number) => {
    const chosen = card && checkTime(card, offset);
    if (chosen === null) return;
    // Switched on after that time: the first check is now, never at a time already gone (and never "you didn't answer").
    const t = nowFn();
    setNow(t);
    await store({ ...HOME_SAFE_OFF, on: true, at: Math.max(chosen, t) });
  };

  const saveTrusted = async () => {
    if (!myId) return;
    const e164 = normalisePhone(phone);
    if (!e164) {
      setPhoneErr("Type a phone number, like 0712 345 678.");
      return;
    }
    const c2 = { name: name.trim(), phone: e164 };
    // There at once: a phone that saves late, or won't, takes no way to help away.
    setContact(c2);
    setEditing(false);
    setPhoneErr(null);
    await saveContact(kv, myId, c2).catch(() => say("Your phone couldn't save this contact. You can use it on this page now. Free some space, then save it again."));
  };

  const removeTrusted = async () => {
    if (!myId) return;
    try {
      await saveContact(kv, myId, null);
    } catch {
      return say("Your phone couldn't remove this contact, so it is still here. Try again.");
    }
    setContact(null);
    setEditing(false);
  };

  // A friend asked "Home safe?" (T42): the notification lands here, so "I'm home" is one tap away.
  const crewAsked = crewAskedMe(marks.view);
  const asking = state === "due" || state === "second" || state === "missed" || ((phase === "after" || phase === "ended") && state === "off") || (crewAsked && state !== "done");
  // Said already on another phone or on the website.
  const homeAt = marks.view?.me.homeSafeAt ?? null;
  const saidElsewhere = state !== "done" && homeAt !== null;
  // The check is still on here: it ends, and its alerts go.
  useEffect(() => {
    if (saidElsewhere && s?.on && !busy) homeElsewhere(Date.parse(homeAt!));
  });
  const done = state === "done" || saidElsewhere;
  const line = saidElsewhere ? "Your crew can see it on the night card. Sleep well." : doneLine;
  // While the night is on the button is always here, asked or not. After 6am it stays, quieter.
  const offer = !done && phase !== null && (asking || isOn(phase) || unknownHour || isOver(phase));

  // Spoken only once the person has tapped something here: opening the screen says nothing by itself.
  useSpoken(done ? `You're home. ${line}` : note?.text ?? null, busy || note !== null);

  // What the phone keeps is read before the check is drawn, so nothing jumps (M9-05).
  const ready = s !== null && contact !== undefined;
  /** The plan can be sent: it is read, and it was not called off. */
  const plans = card !== null && phase !== "called_off";
  /** What the contact is sent. Without a plan there is nothing to say, so their chat opens empty. */
  const toContact = done ? homeSafeText(myName) : plans ? sharePlanMessage(card, myName) : "";

  // The contact takes no press in the second after another one came, and the rides after the contact's part grew. What a
  // line above every page moves is not held here: `Steady` holds the places where another button stood, and no more.
  const lines = useLinesAbove();
  const [contactHigh, onContact] = useHeight();
  const contactHeld = useHeld(null, `${contact ? contact.phone : contact === undefined ? "?" : ""}|${editing}`, { first: SETTLE_MS });
  const ridesHeld = useHeld(contactHigh, "", { first: SETTLE_MS });

  const noted = note ? <View style={{ marginTop: 10 }} testID="home-note"><Notice tone={note.tone}>{note.text}</Notice></View> : null;

  return (
    <Screen testID="home-safe">
      <PlanHeader title="Home safe?" sub={!card ? NO_SUB : n.fromCache ? copyLine(card.savedAt, now) : card.venue?.name ?? card.title} onBack={goBack} />
      <Emergency />
      {myId ? (
        <View testID="home-ways">
        <Held held={contactHeld} part={onContact} testID="home-contact">
        <SectionLabel first>Trusted contact</SectionLabel>
        {contact && !editing ? (
          <View style={{ gap: 8 }} testID="contact">
            <Text variant="label">{`${contact.name || "Your contact"} · ${formatPhone(contact.phone)}`}</Text>
            <View style={{ flexDirection: "row", gap: 8 }}>
              <Button style={{ flex: 1 }} size="sm" variant="secondary" icon="whatsapp-logo" onPress={() => void device.open(whatsappToUrl(contact.phone, toContact))} testID="contact-whatsapp">
                {done ? "Tell them I'm home" : plans ? "Send my plan" : "WhatsApp"}
              </Button>
              <Button style={{ flex: 1 }} size="sm" variant="secondary" onPress={() => void device.open(smsUrl(contact.phone, toContact))} testID="contact-sms">Text instead</Button>
            </View>
            <Held held={ridesHeld} style={{ marginTop: -3, marginBottom: -13 }}><Button size="sm" variant="ghost" onPress={() => { setName(contact.name); setPhone(contact.phone); setEditing(true); }} testID="contact-edit">Change</Button></Held>
          </View>
        ) : contact === undefined ? <Skeleton height={106} radius={radius.md} /> : (
          <View style={{ gap: 10 }} testID="contact-form">
            <Text variant="caption" color="muted">Someone you'd want to know where you are. Kept on this phone only: Plansy never sees or messages them.</Text>
            {/* Side by side where they fit, so the rides under them stay near. */}
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>
              <View style={{ flexGrow: 1, flexShrink: 1, flexBasis: 130 }}><TextField label="Their name" value={name} onChangeText={setName} maxLength={40} outline testID="contact-name" /></View>
              <View style={{ flexGrow: 1, flexShrink: 1, flexBasis: 130 }}><TextField label="Their phone number" value={phone} onChangeText={(t) => { setPhone(t); setPhoneErr(null); }} keyboardType="phone-pad" outline error={phoneErr ?? undefined} testID="contact-phone" /></View>
            </View>
            <View style={{ flexDirection: "row", gap: 8 }}>
              <Button style={{ flex: 1 }} size="sm" variant="secondary" onPress={() => void saveTrusted()} testID="contact-save">Save</Button>
              {contact ? <Button style={{ flex: 1 }} size="sm" variant="ghost" onPress={() => void removeTrusted()} testID="contact-remove">Remove</Button> : null}
            </View>
          </View>
        )}

        </Held>
        <Held held={ridesHeld} testID="home-rides">
        <SectionLabel>Ride home</SectionLabel>
        <View style={{ flexDirection: "row", gap: 8 }}>
          {rideLinks(card?.venue ?? null, { home: true }).map((r) => (
            <Button key={r.key} style={{ flex: 1 }} size="sm" variant="secondary" onPress={() => { analytics.track("ride_link_tapped", {}, { planId }); void device.open(r.url); }} testID={`home-ride-${r.key}`}>{r.label}</Button>
          ))}
        </View>
        <Text variant="caption" color="muted" style={{ marginTop: 6 }}>Use the ride app's own "share trip" so someone can follow the ride.</Text>
        </Held>
        </View>
      ) : null}
      {!card ? <Held held={ridesHeld}><NoCard n={n} skeleton={<CheckSkeleton />} />{noted}</Held> : !ready ? <CheckSkeleton /> : (
      <Settle ms={TELLS_MS} testID="home-settle" style={{ marginTop: 22 }} what={`${lines}|${contactHigh}|${done}|${offer}|${asking}|${s.told}|${again}|${contact ? contact.phone : ""}|${editing}`}>
      <Appear>
        {done ? (
          <Card style={{ padding: 18 }}>
            <View style={{ gap: 6 }} testID="home-done">
              <Text variant="title-2" heading>You're home.</Text>
              <Text variant="body" color="text-2" testID="home-done-line" aria-live={liveOnWeb()}>{line}</Text>
              {/* One button either way. After a refusal it asks once more: the plan may be on again, or the person back on it. None once it is too late to send. */}
              {saidElsewhere || !again ? null : unsaved ? <TryOrCall onAgain={() => void tellAgain()} contact={contact} text={homeSafeText(myName)} testID={again} /> : <Button variant="secondary" size="sm" onPress={() => void tellAgain()} testID={again}>{again === "check-again" ? "Check again" : "Try again now"}</Button>}
            </View>
          </Card>
        ) : offer ? (
          <Card style={{ padding: 18 }}>
            {/* The button stands above every word that can change, so it stays where it is when a friend asks. */}
            <View style={{ gap: 12 }} testID="home-check">
              <Text variant="title-2" heading>Did you get home?</Text>
              <Button full variant={asking || !isOver(phase) ? "primary" : "secondary"} loading={busy} onPress={() => void imHome()} testID="im-home">I'm home</Button>
              <Text variant="body" color="text-2">{crewAsked ? "Someone in your crew asked. Tap once and they see you're home safe on the night card." : "Tap once and your crew sees you're home safe on the night card."}</Text>
              {asking ? <Button full variant="secondary" onPress={() => { const t = nowFn(); setNow(t); void notYet(t); }} testID="not-yet">Not yet</Button> : null}
              {state === "missed" ? <Notice tone="warning">You didn't answer the check. If you're OK, tap I'm home.</Notice> : null}
            </View>
          </Card>
        ) : null}
        {noted}

        {!done ? (
          <>
            <SectionLabel>The check</SectionLabel>
            <Toggle label="Ask if I got home" description={checkTime(card, 0) === null ? "The plan has no time yet, so there's nothing to set the check by." : "We ask once, then once more 30 minutes later. Your crew sees only that you're home."}
              disabled={checkTime(card, 0) === null} checked={!!s?.on} onChange={(v) => void (v ? turnOn(0) : store(HOME_SAFE_OFF))} />
            {s?.on && s.at !== null ? (
              <View style={{ gap: 8, marginTop: 6 }} testID="check-times">
                <Text variant="caption" color="muted">{firstCheckLine({ ...s, at: s.at }, state, now, card, alertsOn)}</Text>
                <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
                  {CHECK_OFFSETS.map((o) => {
                    const at = checkTime(card, o);
                    // A time already gone is not offered (the one already chosen stays, so it can be seen).
                    return at === null || (at <= now && s.at !== at) ? null : (
                      <Chip key={o} selectedLook="soft" selected={s.at === at} onPress={() => void (s.at !== at ? turnOn(o) : alertsOn === false ? setAgain() : undefined)}>{`${o === 0 ? "When it ends" : `${o / 60} h later`} (${whenText(at, card.planDate, card.tz)})`}</Chip>
                    );
                  })}
                </View>
                {alertsOn === false && coming.length ? <Notice tone="plain">Your phone didn't set the alerts, so the check waits here in Plansy. To get it on your lock screen, check notifications for Plansy in its settings.</Notice> : null}
                <NotifyAsk surface="home_safe" onAllowed={setAgain} alerts={coming.length ? alertsOn : null} />
              </View>
            ) : null}
            <Text variant="caption" color="muted" style={{ marginTop: 8 }}>
              If you don't answer either check, Plansy can't tell your trusted contact by itself yet. Send them your plan before you go, so they know where you are.
            </Text>
          </>
        ) : null}
        <View style={{ marginTop: 18 }}><SavedCopyNotice n={n} now={now} /></View>
      </Appear>
      </Settle>
      )}
    </Screen>
  );
}
