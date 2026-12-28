/**
 * Privacy and consents (pb6, prototype v3 `privacy` and its turn-off and turn-on screens; Journey 27).
 * Three switches: Contacts, Location and Health facts, each showing the real state from GET /me/consents.
 *   - Turning one off asks first (a sheet), then records the withdrawal against the words that were agreed to
 *     (docs/legal/07 rule 7). The API deletes what the note says: contact matches, and the saved food needs (B09).
 *     The switch moves at once and says "Saving…" until the server has recorded it; nothing is ever shown as given
 *     before that.
 *   - Turning location back on shows the same consent words again; nothing is recorded until Yes. Contacts
 *     cannot be turned on while contact matching does not exist (OPENS_SOON): no question is asked.
 *   - Turning health facts back on opens the allergies, diet and faith form with nothing ticked, behind its own tick.
 * Kenya Data Protection Act 2019: consent can be withdrawn at any time.
 */
import { useRouter } from "expo-router";
import { useRef, useState } from "react";
import { View } from "react-native";
import type { ComponentProps } from "react";
import { IconTile, ListGroup, ListRow, NavBar } from "@/src/ui";

type TileIcon = ComponentProps<typeof IconTile>["icon"];
import { sayError as messageFor } from "@/src/features/me/data/say";
import { useSends } from "@/src/features/me/data/sends";
import { PLATFORM } from "@/src/shell/config";
import { C_SEN } from "@/src/shell/consents";
import { Screen } from "@/src/shell/Screen";
import { useAnalytics, useApi } from "@/src/shell/Shell";
import { Button, Notice, Sheet, space, Text } from "../me/kit";
import { useLoad } from "../me/data/load";
import { useOnce } from "../me/data/once";
import { nav } from "../me/nav";
import { LoadError, Loading } from "../me/ui";
import { ConsentAsk, recordAnswer } from "./ConsentAsk";
import { ASKS, latestConsents, OPENS_SOON, SETTINGS_LINES, type ConsentType } from "./consents";

type Kind = "contacts" | "location" | "sensitive_profile";

const ROWS: Array<{ type: Kind; id: string; title: string; icon: TileIcon; line: string }> = [
  { type: "contacts", id: "contacts", title: "Contacts", icon: "users-three", line: SETTINGS_LINES.find((l) => l.type === "contacts")!.line },
  { type: "location", id: "location", title: "Location", icon: "navigation-arrow", line: SETTINGS_LINES.find((l) => l.type === "location")!.line },
  { type: "sensitive_profile", id: "health", title: "Health facts", icon: "fork-knife", line: "Allergies, diet and faith. Only used to filter places." },
];

/** What turning each one off says, does and leaves (the result line). */
export const OFF: Record<Kind, { title: string; body: string; button: string; done: string }> = {
  contacts: {
    title: "Turn off contacts?",
    body: "Plansy stops using your contacts to find friends. Turning it off deletes your matches.",
    button: "Turn off and delete",
    done: "Contacts are off. Your matches are deleted.",
  },
  location: {
    title: "Turn off location?",
    body: "Plansy stops using where you are. Distances stop showing everywhere. We never keep a history of where you've been.",
    button: "Turn off",
    done: "Location is off. Distances stop showing everywhere.",
  },
  sensitive_profile: {
    title: "Turn off health facts?",
    body: "Your allergies, diet and faith rules are deleted at once and we stop filtering places for them. Your spending limit and the areas you can't travel to are cleared too. You can add them again any time.",
    button: "Turn off and delete",
    done: "Health facts are off. Your food needs, spending limit and areas are deleted.",
  },
};

export function ConsentsPage() {
  const router = useRouter();
  const api = useApi();
  const analytics = useAnalytics();
  const consents = useLoad(() => api.call("listConsents"), "consents", true, { onFocus: true });
  const latest = latestConsents(consents.data?.consents ?? []);
  const [off, setOff] = useState<Kind | null>(null);
  const [ask, setAsk] = useState<"location" | null>(null);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ tone: "success" | "error" | "plain"; text: string } | null>(null);
  const once = useOnce();
  /** Withdrawals on their way. */
  const sends = useSends("consents");
  const going = useRef(new Set<Kind>());

  const saving = (t: Kind) => sends.wanted.has(t);
  const isOn = (t: Kind) => sends.wanted.get(t) ?? latest.get(t)?.granted === true;

  const tap = (t: Kind) => {
    setNote(null);
    if (isOn(t)) setOff(t);
    else if (t === "sensitive_profile") router.push(nav.settings("food-on") as never);
    else if (t === "location") setAsk(t);
  };

  const turnOff = () => {
    const type = off;
    if (!type || going.current.has(type)) return;
    going.current.add(type);
    // A withdrawal is its own row, against the words that were agreed to (rule 7).
    const version = latest.get(type)?.wordingVersion ?? (type === "sensitive_profile" ? C_SEN.version : ASKS[type]!.version);
    setOff(null);
    setNote(null);
    void sends.send(type, false, async () => {
      try {
        await api.call("recordConsent", { body: { type, granted: false, wordingVersion: version, surface: `${PLATFORM}.settings` } });
        analytics.track("consent_declined", { type });
      } finally {
        // The withdrawal may be on record even if the answer failed: reload, so a retry does not record it twice.
        await consents.reload();
        going.current.delete(type);
      }
    }, {
      queue: "consent",
      ok: () => setNote({ tone: "success", text: OFF[type].done }),
      fail: (e) => setNote({ tone: "error", text: `We couldn't confirm that was saved. ${messageFor(e)}` }),
    });
  };

  const answer = (yes: boolean) => once(async () => {
    const words = ask ? ASKS[ask as ConsentType] : undefined;
    if (!words) return;
    // A No changes nothing: it is already off, so nothing is recorded. Say what still works (rule 4).
    if (!yes) {
      setAsk(null);
      if (words.ifNo) setNote({ tone: "plain", text: words.ifNo });
      return;
    }
    setBusy(true);
    try {
      await recordAnswer({ api, analytics }, words, true, "settings");
      setAsk(null);
      await consents.reload();
    } catch (e) {
      setAsk(null);
      setNote({ tone: "error", text: messageFor(e) });
      // The yes may be on record even if the answer failed: reload, so the switch shows the truth.
      await consents.reload();
    } finally {
      setBusy(false);
    }
  });

  return (
    <Screen testID="settings-consents-page" padded={false}>
      <NavBar title="Privacy and consents" onBack={() => (router.canGoBack() ? router.back() : router.replace("/me"))} />
      <View style={{ gap: space.section, marginTop: space[3] }}>
        {consents.loading ? <Loading /> : consents.error ? (
          <View style={{ paddingHorizontal: space.gutter }}><LoadError message={consents.error} onRetry={() => void consents.reload()} /></View>
        ) : (
          <ListGroup lead footer="Turn any of these off in one tap. Saying no never stops the rest of the app working.">
            {ROWS.map((r) => {
              const soon = isOn(r.type) ? undefined : OPENS_SOON[r.type];
              return (
                <ListRow key={r.type} testID={`consent-${r.id}`} title={r.title} subtitle={saving(r.type) ? "Saving…" : soon ? `${r.line} ${soon}` : r.line} lead={<IconTile icon={r.icon} />}
                  toggle={{ checked: isOn(r.type), onChange: () => tap(r.type), disabled: busy || saving(r.type) || !!soon }} />
              );
            })}
          </ListGroup>
        )}
        {note ? <View style={{ paddingHorizontal: space.gutter }}><Notice tone={note.tone}>{note.text}</Notice></View> : null}
        <ListGroup>
          <ListRow testID="consents-more" title="More permissions" subtitle="Microphone, Tilly, picks and messages" accessory="chevron" onPress={() => router.push(nav.settings("permissions") as never)} />
          <ListRow testID="consents-who-sees" title="Who sees what" subtitle="Your visits, Takes and plans" accessory="chevron" onPress={() => router.push(nav.settings("privacy") as never)} />
        </ListGroup>
      </View>

      <Sheet open={!!off} title={off ? OFF[off].title : ""} onClose={() => setOff(null)}>
        {off ? (
          <View style={{ gap: space[3] }} testID={`turn-off-${off}`}>
            <Text variant="body" color="text-2">{OFF[off].body}</Text>
            <Button variant="danger" full onPress={turnOff} testID="turn-off-confirm">{OFF[off].button}</Button>
            <Button variant="ghost" full onPress={() => setOff(null)}>Keep it on</Button>
          </View>
        ) : null}
      </Sheet>
      <Sheet open={!!ask} title="Turn on" onClose={() => setAsk(null)}>
        {ask && ASKS[ask] ? <ConsentAsk words={ASKS[ask]!} icon="navigation-arrow" busy={busy} onAnswer={(y) => void answer(y)} /> : null}
      </Sheet>
    </Screen>
  );
}
