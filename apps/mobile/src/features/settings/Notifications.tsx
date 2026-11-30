/**
 * Notifications per type (docs/product/11 screen 44; B24's routes): a master switch, quiet hours on
 * top of our own 23:00 to 09:00, and one switch per type, grouped. A switch off means off on every
 * channel (B24's rule). Some messages can't be switched off on their own (sign-in codes, a venue
 * that needs your answer); B24 lists only the ones that can.
 */
import { Chip, Notice, Text, Toggle } from "@tonightly/ui-native";
import { useState } from "react";
import { View } from "react-native";
import { messageFor } from "@/src/shell/api";
import { Screen } from "@/src/shell/Screen";
import { useB17 } from "../me/data/client";
import { useLoad } from "../me/data/load";
import type { NotificationSettings, UpdateNotificationSettingBody } from "../me/data/types";
import { LoadError, Loading, OpensSoon, PageHeader, Section } from "../me/ui";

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

export function NotificationsPage() {
  const b17 = useB17();
  const s = useLoad(() => b17.call("getNotificationSettings"), "notify-settings");
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const update = async (type: string, body: UpdateNotificationSettingBody) => {
    setBusy(type);
    setError(null);
    try {
      const next = await b17.call("updateNotificationSetting", { params: { type }, body });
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
      {s.loading ? <Loading /> : s.notServed ? <OpensSoon what="Notification settings" still="Your phone's own Settings can turn Plansy notifications off." /> : s.error || !data ? <LoadError message={s.error ?? ""} onRetry={() => void s.reload()} /> : (
        <View>
          <Section>
            <View style={{ paddingVertical: 6 }}>
              <Toggle checked={data.all.push} disabled={busy !== null} onChange={(v) => void update("all", { push: v })}
                label="Push notifications" description={data.all.push ? "On. Choose below what you get." : "Off. Everything still shows in Activity."} />
            </View>
          </Section>
          <Section title="Quiet hours" footer="We never send ideas or alerts between 11pm and 9am. Plan updates for tonight still come through.">
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, paddingVertical: 10 }} role="radiogroup" aria-label="Quiet hours">
              {QUIET.map((q) => {
                const on = JSON.stringify(q.value) === JSON.stringify(data.all.quietHours);
                return <Chip key={q.label} size="sm" selected={on} onPress={() => void update("all", { quietHours: q.value })}>{q.label}</Chip>;
              })}
            </View>
          </Section>
          {data.all.push ? GROUPS.map((g) => {
            const types = data.types.filter((t) => t.group === g.key);
            if (!types.length) return null;
            return (
              <Section key={g.key} title={g.title} footer={g.note}>
                {types.map((t) => (
                  <View key={t.type} style={{ paddingVertical: 4 }}>
                    <Toggle checked={t.push} disabled={busy !== null} label={t.label} onChange={(v) => void update(t.type, { push: v, whatsapp: v ? t.whatsapp : false })} />
                  </View>
                ))}
              </Section>
            );
          }) : null}
          {error ? <View style={{ marginTop: 12 }}><Notice tone="error">{error}</Notice></View> : null}
          <Text variant="caption" color="muted" style={{ marginTop: 14 }}>WhatsApp reminders are set per plan, when you join one.</Text>
        </View>
      )}
    </Screen>
  );
}
