/**
 * Notifications per type (docs/product/11 screen 44; B24's routes): a master switch, quiet hours on
 * top of our own 23:00 to 09:00, and one switch per type, grouped, each group with its limit
 * (decisions #11 and #13, pb7), then what is always sent. A switch off means off on every
 * channel (B24's rule). Some messages can't be switched off on their own (sign-in codes, a venue
 * that needs your answer); B24 lists only the ones that can.
 */
import { Chip, Notice, space, Text, Toggle } from "../me/kit";
import { useState } from "react";
import { View } from "react-native";
import { sayError as messageFor } from "@/src/features/me/data/say";
import { Screen } from "@/src/shell/Screen";
import { useApi } from "@/src/shell/Shell";
import { useLoad } from "../me/data/load";
import type { NotificationSettings, UpdateNotificationSettingBody } from "../me/data/types";
import { LoadError, Loading, OpensSoon, PageHeader, Row, Section } from "../me/ui";
import { NOTIFY_ALWAYS, NOTIFY_GROUP_WORDS, NOTIFY_GROUPS, quietWords } from "@tonightly/contracts";

/** Each group with its limit, in the words the web uses too (contracts: decisions #11 and #13). */
const GROUPS: Array<{ key: NotificationSettings["types"][number]["group"]; title: string; note: string }> = NOTIFY_GROUPS.map((key) => ({ key, ...NOTIFY_GROUP_WORDS[key], note: NOTIFY_GROUP_WORDS[key].limit }));

/** Quiet hours the person may add (minutes after midnight), on top of 23:00 to 09:00. */
export const QUIET: Array<{ label: string; value: { from: number; to: number } | null }> = [
  { label: "Only ours (11pm to 9am)", value: null },
  { label: "From 10pm", value: { from: 22 * 60, to: 9 * 60 } },
  { label: "From 9pm", value: { from: 21 * 60, to: 9 * 60 } },
  { label: "From 8pm", value: { from: 20 * 60, to: 9 * 60 } },
];

export function NotificationsPage() {
  const api = useApi();
  const s = useLoad(() => api.call("getNotificationSettings"), "notify-settings");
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

  const data = s.data;
  return (
    <Screen testID="settings-notifications-page">
      <PageHeader title="Notifications" />
      {s.loading ? <Loading /> : s.notServed ? <OpensSoon plural what="Notification settings" still="Your phone's own Settings can turn Plansy notifications off." /> : s.error || !data ? <LoadError message={s.error ?? ""} onRetry={() => void s.reload()} /> : (
        <View>
          <Section>
            <View style={{ paddingVertical: space[2] }}>
              {/* Off stops every channel (B24 also turns WhatsApp off); on turns both back on, as there is
                  no separate WhatsApp switch here (WhatsApp still needs its own consent per plan). */}
              <Toggle checked={data.all.push} disabled={busy !== null} onChange={(v) => void update("all", v ? { push: true, whatsapp: true } : { push: false })}
                label="Notifications" description={data.all.push ? "On. Choose below what you get." : "Off. We won't send you plan updates, reminders or ideas. Sign-in codes still come by text message."} />
            </View>
          </Section>
          <Section title="Quiet hours" footer={`${quietWords(data.all.quietHours)} Messages about tonight's plan still come, from 3 hours before it until it's over.`}>
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space[2], paddingVertical: space[3] }} role="radiogroup" aria-label="Quiet hours">
              {QUIET.map((q) => {
                const on = JSON.stringify(q.value) === JSON.stringify(data.all.quietHours);
                return <Chip key={q.label} size="sm" selected={on} onPress={busy !== null ? undefined : () => void update("all", { quietHours: q.value })}>{q.label}</Chip>;
              })}
            </View>
          </Section>
          {data.all.push ? GROUPS.map((g) => {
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
          {/* What nobody switches off on its own (B24 lists only switchable types). */}
          <Section title="Always sent" footer="These still stop if you turn notifications off above, except sign-in codes.">
            {NOTIFY_ALWAYS.map((a, i) => <Row key={a.label} label={a.label} detail={a.why} last={i === NOTIFY_ALWAYS.length - 1} testID={`notify-always-${i}`} />)}
          </Section>
          {error ? <View style={{ marginTop: space[3] }}><Notice tone="error">{error}</Notice></View> : null}
          <Text variant="caption" color="muted" style={{ marginTop: space[4] }}>WhatsApp reminders go only to plans where you said yes to them.</Text>
        </View>
      )}
    </Screen>
  );
}
