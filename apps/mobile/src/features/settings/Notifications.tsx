/**
 * Notifications per type (docs/product/11 screen 44; B24's routes): a master switch, quiet hours on
 * top of our own 23:00 to 09:00, and one switch per type, grouped. A switch off means off on every
 * channel (B24's rule). Some messages can't be switched off on their own (sign-in codes, a venue
 * that needs your answer); B24 lists only the ones that can.
 * The page says Off, with a button that asks, until the account has said yes (C-NOT), this phone
 * allows notifications and it is on the account's list: without all three, no push arrives.
 * A switch or a chip moves at once and is saved behind it, one after another; if a save fails it goes back and says so.
 */
import { Button, Chip, Notice, Sheet, space, Text, Toggle } from "../me/kit";
import { useState } from "react";
import { View } from "react-native";
import { notSaved, sayError as messageFor } from "@/src/features/me/data/say";
import { STILL_SENDING, useSends } from "@/src/features/me/data/sends";
import { accountClient } from "@/src/shell/api";
import { Screen } from "@/src/shell/Screen";
import { useAnalytics, useApi, useShell } from "@/src/shell/Shell";
import { wantedNow } from "../me/data/choices";
import { useLoad } from "../me/data/load";
import type { NotificationSettings, UpdateNotificationSettingBody } from "../me/data/types";
import { LoadError, Loading, OpensSoon, PageHeader, Section } from "../me/ui";
import { useOnce } from "../me/data/once";
import { ConsentAsk, recordAnswer } from "./ConsentAsk";
import { useConsents } from "./choices";
import { ASKS, latestConsents } from "./consents";
import { phonePushSwitch, turnOnPush, type PushResult, type PushSwitch } from "./pushSwitch";

const GROUPS: Array<{ key: NotificationSettings["types"][number]["group"]; title: string; note?: string }> = [
  { key: "plans", title: "Plans" },
  { key: "reminders", title: "Reminders" },
  { key: "bookings", title: "Bookings" },
  { key: "money", title: "Money" },
  { key: "safety", title: "Getting home" },
  { key: "ideas", title: "Ideas and alerts", note: "At most one a day and five a week." },
];

/** Quiet hours the person may add (minutes after midnight), on top of 23:00 to 09:00. */
export const QUIET: Array<{ label: string; value: { from: number; to: number } | null }> = [
  { label: "Only ours (11pm to 9am)", value: null },
  { label: "From 10pm", value: { from: 22 * 60, to: 9 * 60 } },
  { label: "From 9pm", value: { from: 21 * 60, to: 9 * 60 } },
  { label: "From 8pm", value: { from: 20 * 60, to: 9 * 60 } },
];

const NOT_SAID_YES = "Off. You haven't said yes to plan updates, so this phone gets no plan updates, reminders or ideas.";
const PHONE_NOT_ALLOWING = "Off. Your phone isn't letting Plansy send notifications.";
const PHONE_STILL_NOT = "Your phone hasn't allowed notifications yet; you can turn them on in its settings.";
const NOT_REACHABLE = {
  no_address: "Off. This phone couldn't be set up for notifications, so none will arrive.",
  not_listed: "Off. We couldn't add this phone to your list, so none will arrive.",
} as const;

export function NotificationsPage({ push = phonePushSwitch }: { push?: PushSwitch } = {}) {
  const api = useApi();
  const analytics = useAnalytics();
  const { kv, session } = useShell();
  const s = useLoad(() => api.call("getNotificationSettings"), "notify-settings");
  // "On" needs more than the switches: the account's yes and this phone's permission.
  const { consents, granted } = useConsents({ onFocus: true });
  // And this phone on the account's list: put there again each time the page is shown, so "On" is never a guess.
  // A phone that allows them already is not asked anything.
  const phone = useLoad<{ allowed: boolean; listed: PushResult | null }>(async () => {
    const userId = session.accountId();
    const allowed = await push.allowed();
    if (!allowed || !userId) return { allowed, listed: null };
    const answers = (await api.call("listConsents")).consents;
    // A yes that is being taken back never lists this phone again.
    if (!latestConsents(answers).get("notifications")?.granted || wantedNow("consent", "notifications") === false) return { allowed, listed: null };
    return { allowed, listed: await turnOnPush({ api, session, kv, userId }, push) };
  }, "push-phone", true, { onFocus: true });
  const yes = granted("notifications");
  const listed = phone.data?.listed ?? null;
  const gets = yes && phone.data?.allowed === true && listed === "on";
  const notReachable = yes && phone.data?.allowed === true && listed !== null && listed !== "on" ? NOT_REACHABLE[listed] : null;
  const [asking, setAsking] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const once = useOnce();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Each answer is the whole set of settings, so the saves go one at a time.
  const sends = useSends<unknown>("notify");
  const shown = <T,>(field: string, saved: T): T => (sends.wanted.has(field) ? (sends.wanted.get(field) as T) : saved);

  const update = (field: string, value: unknown, type: string, body: UpdateNotificationSettingBody, via = api) => {
    setError(null);
    return sends.send(field, value, () => via.call("updateNotificationSetting", { params: { type }, body }), {
      queue: "notify",
      ok: (next) => s.write(() => next),
      fail: (e) => setError(notSaved(e)),
    });
  };
  const setType = (type: string, on: boolean) => void update(type, on, type, on ? { push: true, whatsapp: true } : { push: false });

  /** Ask the phone, then show what it said. All for the account that tapped. */
  const askPhone = async (userId: string) => {
    const result = await turnOnPush({ api, session, kv, userId }, push);
    const allowed = await push.allowed();
    if (session.accountId() !== userId) return;
    phone.setData(() => ({ allowed, listed: allowed ? result : null }));
    if (!allowed) setNote(PHONE_STILL_NOT);
    // The person asked to have them on: a main switch left off would still send nothing.
    else if (result === "on" && s.data && !s.data.all.push) await update("all", true, "all", { push: true }, accountClient(session, api, userId));
  };
  const turnOn = () => {
    setNote(null);
    const userId = session.accountId();
    if (!userId) return;
    if (!yes) setAsking(true);
    else void once(async () => {
      setBusy(true);
      try {
        await askPhone(userId);
      } finally {
        setBusy(false);
      }
    });
  };
  const answer = (said: boolean) => once(async () => {
    const words = ASKS.notifications!;
    const userId = session.accountId();
    if (!userId) return;
    setBusy(true);
    try {
      await recordAnswer({ api: accountClient(session, api, userId), analytics }, words, said, "settings");
      await consents.reload();
      setAsking(false);
      if (said) await askPhone(userId);
    } catch (e) {
      setAsking(false);
      setError(messageFor(e));
      await consents.reload();
    } finally {
      setBusy(false);
    }
  });

  const data = s.data;
  const loading = s.loading || consents.loading || (phone.loading && !phone.data);
  const failed = s.error || consents.error || phone.error;
  const all = data ? shown("all", data.all.push) : false;
  const quiet = data ? shown("quiet", data.all.quietHours) : null;
  return (
    <Screen testID="settings-notifications-page"
      // At the bottom of the screen, so it is seen from any switch in the list.
      bottom={error || sends.slow ? (
        <View style={{ gap: space[2] }}>
          {error ? <Notice tone="error">{error}</Notice> : null}
          {sends.slow ? <Text variant="footnote" color="muted">{STILL_SENDING}</Text> : null}
        </View>
      ) : undefined}>
      <PageHeader title="Notifications" />
      {loading ? <Loading /> : s.notServed ? <OpensSoon plural what="Notification settings" still="Your phone's own Settings can turn Plansy notifications off." /> : failed || !data ? <LoadError message={failed ?? ""} onRetry={() => { void s.reload(); void consents.reload(); void phone.reload(); }} /> : (
        <View>
          <Section>
            <View style={{ paddingVertical: space[2] }}>
              {/* Off stops every channel (B24 also turns WhatsApp off); on turns both back on, as there is
                  no separate WhatsApp switch here (WhatsApp still needs its own consent per plan). */}
              {gets ? (
                <Toggle checked={all} disabled={busy} onChange={(v) => setType("all", v)}
                  label="Notifications" description={all ? "On. Choose below what you get." : "Off. We won't send you plan updates, reminders or ideas. Sign-in codes still come by text message."} />
              ) : (
                <View style={{ gap: space[3] }} testID="notify-off">
                  <Text variant="label">Notifications</Text>
                  <Text variant="body" color="text-2">{yes ? notReachable ?? PHONE_NOT_ALLOWING : NOT_SAID_YES}</Text>
                  <Button size="sm" variant="secondary" disabled={busy} onPress={turnOn} testID="notify-turn-on" style={{ alignSelf: "flex-start" }}>{notReachable ? "Try again" : "Turn on"}</Button>
                  {note ? <Notice tone="plain">{note}</Notice> : null}
                </View>
              )}
            </View>
          </Section>
          <Section title="Quiet hours" footer="We never send ideas or alerts between 11pm and 9am. Plan updates for tonight still come through.">
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space[2], paddingVertical: space[3] }} role="radiogroup" aria-label="Quiet hours">
              {QUIET.map((q) => {
                const on = JSON.stringify(q.value) === JSON.stringify(quiet);
                return <Chip key={q.label} size="sm" selected={on} onPress={() => void update("quiet", q.value, "all", { quietHours: q.value })}>{q.label}</Chip>;
              })}
            </View>
          </Section>
          {gets && all ? GROUPS.map((g) => {
            const types = data.types.filter((t) => t.group === g.key);
            if (!types.length) return null;
            return (
              <Section key={g.key} title={g.title} footer={g.note}>
                {types.map((t) => (
                  <View key={t.type} style={{ paddingVertical: space[1] }}>
                    <Toggle checked={shown(t.type, t.push)} label={t.label} onChange={(v) => setType(t.type, v)} />
                  </View>
                ))}
              </Section>
            );
          }) : null}
          <Text variant="caption" color="muted" style={{ marginTop: space[4] }}>WhatsApp reminders go only to plans where you said yes to them.</Text>
        </View>
      )}
      <Sheet open={asking} title="Turn on" onClose={() => setAsking(false)}>
        {asking ? <ConsentAsk words={ASKS.notifications!} icon="bell" busy={busy} onAnswer={(y) => void answer(y)} /> : null}
      </Sheet>
    </Screen>
  );
}
