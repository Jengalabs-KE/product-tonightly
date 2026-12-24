/**
 * Notifications per type (docs/product/11 screen 44; B24's routes): a master switch, quiet hours on
 * top of our own 23:00 to 09:00, and one switch per type, grouped. A switch off means off on every
 * channel (B24's rule). Some messages can't be switched off on their own (sign-in codes, a venue
 * that needs your answer); B24 lists only the ones that can.
 * The page says Off, with a button that asks, until the account has said yes (C-NOT) and this phone
 * allows notifications: without both, no push is sent.
 */
import { Button, Chip, Notice, Sheet, space, Text, Toggle } from "../me/kit";
import { useState } from "react";
import { View } from "react-native";
import { sayError as messageFor } from "@/src/features/me/data/say";
import { Screen } from "@/src/shell/Screen";
import { useAnalytics, useApi, useShell } from "@/src/shell/Shell";
import { useLoad } from "../me/data/load";
import type { NotificationSettings, UpdateNotificationSettingBody } from "../me/data/types";
import { LoadError, Loading, OpensSoon, PageHeader, Section } from "../me/ui";
import { useOnce } from "../me/data/once";
import { ConsentAsk, recordAnswer } from "./ConsentAsk";
import { ASKS, latestConsents } from "./consents";
import { phonePushSwitch, turnOnPush, type PushSwitch } from "./pushSwitch";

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

export function NotificationsPage({ push = phonePushSwitch }: { push?: PushSwitch } = {}) {
  const api = useApi();
  const analytics = useAnalytics();
  const { kv, session } = useShell();
  const s = useLoad(() => api.call("getNotificationSettings"), "notify-settings");
  // "On" needs more than the switches: the account's yes and this phone's permission.
  const consents = useLoad(() => api.call("listConsents"), "consents", true, { onFocus: true });
  const allowed = useLoad(() => push.allowed(), "push-allowed", true, { onFocus: true });
  const yes = latestConsents(consents.data?.consents ?? []).get("notifications")?.granted === true;
  const gets = yes && allowed.data === true;
  const [asking, setAsking] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const once = useOnce();
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const update = async (type: string, body: UpdateNotificationSettingBody) => {
    setBusy(type);
    setError(null);
    try {
      const next = await api.call("updateNotificationSetting", { params: { type }, body });
      s.setData(() => next);
    } catch (e) {
      setError(messageFor(e));
    } finally {
      setBusy(null);
    }
  };

  /** Ask the phone, then show what it said. */
  const askPhone = async () => {
    await turnOnPush({ api, kv, userId: session.accountId() }, push);
    if (!(await push.allowed())) setNote(PHONE_STILL_NOT);
    // The person asked to have them on: a main switch left off would still send nothing.
    else if (s.data && !s.data.all.push) await update("all", { push: true });
    await allowed.reload();
  };
  const turnOn = () => {
    setNote(null);
    if (yes) void once(askPhone);
    else setAsking(true);
  };
  const answer = (said: boolean) => once(async () => {
    const words = ASKS.notifications!;
    setBusy("ask");
    try {
      await recordAnswer({ api, analytics }, words, said, "settings");
      await consents.reload();
      setAsking(false);
      if (said) await askPhone();
    } catch (e) {
      setAsking(false);
      setError(messageFor(e));
      await consents.reload();
    } finally {
      setBusy(null);
    }
  });

  const data = s.data;
  const loading = s.loading || consents.loading || allowed.loading;
  const failed = s.error || consents.error;
  return (
    <Screen testID="settings-notifications-page">
      <PageHeader title="Notifications" />
      {loading ? <Loading /> : s.notServed ? <OpensSoon plural what="Notification settings" still="Your phone's own Settings can turn Plansy notifications off." /> : failed || !data ? <LoadError message={failed ?? ""} onRetry={() => { void s.reload(); void consents.reload(); }} /> : (
        <View>
          <Section>
            <View style={{ paddingVertical: space[2] }}>
              {/* Off stops every channel (B24 also turns WhatsApp off); on turns both back on, as there is
                  no separate WhatsApp switch here (WhatsApp still needs its own consent per plan). */}
              {gets ? (
                <Toggle checked={data.all.push} disabled={busy !== null} onChange={(v) => void update("all", v ? { push: true, whatsapp: true } : { push: false })}
                  label="Notifications" description={data.all.push ? "On. Choose below what you get." : "Off. We won't send you plan updates, reminders or ideas. Sign-in codes still come by text message."} />
              ) : (
                <View style={{ gap: space[3] }} testID="notify-off">
                  <Text variant="label">Notifications</Text>
                  <Text variant="body" color="text-2">{yes ? PHONE_NOT_ALLOWING : NOT_SAID_YES}</Text>
                  <Button size="sm" variant="secondary" disabled={busy !== null} onPress={turnOn} testID="notify-turn-on" style={{ alignSelf: "flex-start" }}>Turn on</Button>
                  {note ? <Notice tone="plain">{note}</Notice> : null}
                </View>
              )}
            </View>
          </Section>
          <Section title="Quiet hours" footer="We never send ideas or alerts between 11pm and 9am. Plan updates for tonight still come through.">
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space[2], paddingVertical: space[3] }} role="radiogroup" aria-label="Quiet hours">
              {QUIET.map((q) => {
                const on = JSON.stringify(q.value) === JSON.stringify(data.all.quietHours);
                return <Chip key={q.label} size="sm" selected={on} onPress={busy !== null ? undefined : () => void update("all", { quietHours: q.value })}>{q.label}</Chip>;
              })}
            </View>
          </Section>
          {gets && data.all.push ? GROUPS.map((g) => {
            const types = data.types.filter((t) => t.group === g.key);
            if (!types.length) return null;
            return (
              <Section key={g.key} title={g.title} footer={g.note}>
                {types.map((t) => (
                  <View key={t.type} style={{ paddingVertical: space[1] }}>
                    <Toggle checked={t.push} disabled={busy !== null} label={t.label} onChange={(v) => void update(t.type, v ? { push: true, whatsapp: true } : { push: false })} />
                  </View>
                ))}
              </Section>
            );
          }) : null}
          {error ? <View style={{ marginTop: space[3] }}><Notice tone="error">{error}</Notice></View> : null}
          <Text variant="caption" color="muted" style={{ marginTop: space[4] }}>WhatsApp reminders go only to plans where you said yes to them.</Text>
        </View>
      )}
      <Sheet open={asking} title="Turn on" onClose={() => setAsking(false)}>
        {asking ? <ConsentAsk words={ASKS.notifications!} icon="bell" busy={busy !== null} onAnswer={(y) => void answer(y)} /> : null}
      </Sheet>
    </Screen>
  );
}
