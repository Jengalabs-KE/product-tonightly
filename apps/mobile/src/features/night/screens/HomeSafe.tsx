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
import { View } from "react-native";
import { Screen } from "@/src/shell/Screen";
import { useLinesAbove } from "@/src/shell/LinesAbove";
import { useAnalytics, useShell } from "@/src/shell/Shell";
import { formatPhone, normalisePhone } from "@/src/shell/phone";
import { Appear, radius, Settle, SETTLE_MS, Skeleton, Steady, TELLS_MS, useHeld } from "@/src/ui";
import { NotifyAsk } from "../../plan/ui/NotifyAsk";
import { whatsappToUrl } from "../../plan/logic/invite";
import { cardTimes, isOn, isOver, phaseOf, type NightCard } from "../logic/card";
import { CHECK_OFFSETS, HOME_SAFE_OFF, checkState, checkTime, crewAskedMe, homeSafeText, sharePlanMessage, type TrustedContact } from "../logic/homeSafe";
import { EMERGENCY_NUMBERS, rideLinks, smsUrl, telUrl } from "../logic/links";
import { whenText } from "../logic/reminders";
import { useNightPorts } from "../data/ports";
import { loadContact, saveContact } from "../data/store";
import { useHomeSafe } from "../data/useHomeSafe";
import { useNight, type UseNight } from "../data/useNight";
import { useNightMarks } from "../data/useNightMarks";
import { copyLine, Held, HELP, NO_SUB, NoCard, PlanHeader, SavedCopyNotice, SectionLabel, useBack, useHeight } from "../ui/parts";
import { CheckSkeleton } from "../ui/skeletons";
import { liveOnWeb, useSpoken } from "../ui/spoken";

export function HomeSafeScreen() {
  const { planId } = useLocalSearchParams<{ planId: string }>();
  const { now } = useNightPorts();
  const n = useNight(planId, { now });
  return <Steady help={HELP}><HomeSafe planId={planId} n={n} card={n.loading ? null : n.card} /></Steady>;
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
  const { s, busy, note, alertsOn, store, imHome, tellAgain, notYet, reload, doneLine, again } = useHomeSafe({ myId: myId ?? "", planId }, now);
  useEffect(() => (myId ? reload() : undefined), [reload, myId]);

  useEffect(() => {
    let live = true;
    if (myId) void loadContact(kv, myId).then((x) => live && setContact(x));
    const id = setInterval(() => setNow(nowFn()), 30_000);
    return () => {
      live = false;
      clearInterval(id);
    };
  }, [kv, myId, nowFn]);

  const me = card?.people.find((p) => p.me);
  const myName = me?.name ?? null;
  const state = s ? checkState(s, now) : "off";
  const phase = card ? phaseOf(card, now) : null;
  // Its day has come and nobody wrote down an hour: the night may well be on.
  const unknownHour = phase === "today" && !!card && cardTimes(card) === null;
  const marks = useNightMarks(planId, phase !== null && (isOn(phase) || isOver(phase) || unknownHour) && !n.fromCache);
  const turnOn = async (offset: number) => {
    const at = card && checkTime(card, offset);
    if (at === null) return;
    await store({ ...HOME_SAFE_OFF, on: true, at });
  };

  const saveTrusted = async () => {
    if (!myId) return;
    const e164 = normalisePhone(phone);
    if (!e164) {
      setPhoneErr("Type a phone number, like 0712 345 678.");
      return;
    }
    const c2 = { name: name.trim(), phone: e164 };
    await saveContact(kv, myId, c2);
    setContact(c2);
    setEditing(false);
    setPhoneErr(null);
  };

  const removeTrusted = async () => {
    if (!myId) return;
    await saveContact(kv, myId, null);
    setContact(null);
    setEditing(false);
  };

  // A friend asked "Home safe?" (T42): the notification lands here, so "I'm home" is one tap away.
  const crewAsked = crewAskedMe(marks.view);
  const asking = state === "due" || state === "second" || state === "missed" || ((phase === "after" || phase === "ended") && state === "off") || (crewAsked && state !== "done");
  // Said already on another phone or on the website.
  const saidElsewhere = state === "off" && !!marks.view?.me.homeSafeAt;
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
      {!card ? <Held held={ridesHeld}><NoCard n={n} skeleton={<CheckSkeleton />} /></Held> : !ready ? <CheckSkeleton /> : (
      <Settle ms={TELLS_MS} testID="home-settle" style={{ marginTop: 22 }} what={`${lines}|${contactHigh}|${done}|${offer}|${asking}|${s.told}|${again}|${contact ? contact.phone : ""}|${editing}`}>
      <Appear>
        {done ? (
          <Card style={{ padding: 18 }}>
            <View style={{ gap: 6 }} testID="home-done">
              <Text variant="title-2" heading>You're home.</Text>
              <Text variant="body" color="text-2" testID="home-done-line" aria-live={liveOnWeb()}>{line}</Text>
              {/* One button either way. After a refusal it asks once more: the plan may be on again, or the person back on it. None once it is too late to send. */}
              {saidElsewhere || !again ? null : <Button variant="secondary" size="sm" onPress={() => void tellAgain()} testID={again}>{again === "check-again" ? "Check again" : "Try again now"}</Button>}
            </View>
          </Card>
        ) : offer ? (
          <Card style={{ padding: 18 }}>
            {/* The button stands above every word that can change, so it stays where it is when a friend asks. */}
            <View style={{ gap: 12 }} testID="home-check">
              <Text variant="title-2" heading>Did you get home?</Text>
              <Button full variant={asking || !isOver(phase) ? "primary" : "secondary"} loading={busy} onPress={() => void imHome()} testID="im-home">I'm home</Button>
              <Text variant="body" color="text-2">{crewAsked ? "Someone in your crew asked. Tap once and they see you're home safe on the night card." : "Tap once and your crew sees you're home safe on the night card."}</Text>
              {asking ? <Button full variant="secondary" onPress={() => void notYet()} testID="not-yet">Not yet</Button> : null}
              {state === "missed" ? <Notice tone="warning">You didn't answer the check. If you're OK, tap I'm home.</Notice> : null}
            </View>
          </Card>
        ) : null}
        {note ? <View style={{ marginTop: 10 }} testID="home-note"><Notice tone={note.tone === "plain" ? "plain" : note.tone}>{note.text}</Notice></View> : null}

        {!done ? (
          <>
            <SectionLabel>The check</SectionLabel>
            <Toggle label="Ask if I got home" description={checkTime(card, 0) === null ? "The plan has no time yet, so there's nothing to set the check by." : "We ask once, then once more 30 minutes later. Your crew sees only that you're home."}
              disabled={checkTime(card, 0) === null} checked={!!s?.on} onChange={(v) => void (v ? turnOn(0) : store(HOME_SAFE_OFF))} />
            {s?.on && s.at !== null ? (
              <View style={{ gap: 8, marginTop: 6 }} testID="check-times">
                <Text variant="caption" color="muted">{`First check at ${whenText(s.at, card.planDate, card.tz)}.`}</Text>
                <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
                  {CHECK_OFFSETS.map((o) => {
                    const at = checkTime(card, o);
                    return at === null ? null : (
                      <Chip key={o} selectedLook="soft" selected={s.at === at} onPress={() => void turnOn(o)}>{o === 0 ? `When it ends (${whenText(at, card.planDate, card.tz)})` : `${o / 60} h later`}</Chip>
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
        <View style={{ marginTop: 18 }}><SavedCopyNotice n={n} now={now} /></View>
      </Appear>
      </Settle>
      )}
    </Screen>
  );
}
