/**
 * C-NOT, asked when someone creates or joins a Plan (docs/legal/07; B12 left it to B14). Our ask
 * comes first; the phone's own pop-up only after a yes. Asked once per account: if an answer is
 * already recorded, nothing shows. If that answer is yes, the phone registers its push token again
 * without asking: turning notifications off deletes the token, and they can be turned on again in Settings.
 */
import { useEffect, useState } from "react";
import { Platform, View } from "react-native";
import * as Notifications from "expo-notifications";
import { accountClient } from "@/src/shell/api";
import { ConsentCard } from "@/src/shell/ConsentCard";
import type { ConsentWords } from "@/src/shell/consents";
import { PLATFORM } from "@/src/shell/config";
import { registerPush } from "@/src/shell/push";
import { useAnalytics, useApi, useShell } from "@/src/shell/Shell";
import { C_NOT } from "./cNot";

export { C_NOT };

/** Asks the phone and returns a push token, or null (no permission, web, or no build project yet). */
export interface PushPermission {
  request(): Promise<string | null>;
}

export const phonePush: PushPermission = {
  async request() {
    if (Platform.OS === "web") return null;
    try {
      const p = await Notifications.requestPermissionsAsync();
      if (!p.granted) return null;
      // Needs the build's project ID (B36); until then this throws and push stays off.
      const t = await Notifications.getExpoPushTokenAsync();
      return t.data ?? null;
    } catch {
      return null;
    }
  },
};

export function NotifyAsk({ push = phonePush, surface, onAllowed, alerts }: { push?: PushPermission; surface: string; /** The phone has been asked, after a yes: the page can set its own alerts now. True when it did. */ onAllowed?: () => Promise<boolean>; /** Whether the phone has the page's alerts now, null when that can't be said: the card's words about them go once they no longer hold. */ alerts?: boolean | null }) {
  const api = useApi();
  const { kv, session } = useShell();
  const analytics = useAnalytics();
  const [show, setShow] = useState(false);
  const [answer, setAnswer] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);
  // `local`: the words speak of the page's own alerts, and say whether they were set.
  const [note, setNote] = useState<{ text: string; ok: boolean; local?: boolean } | null>(null);
  useEffect(() => {
    let live = true;
    const userId = session.accountId();
    api
      .call("listConsents")
      .then(async (r) => {
        // One row per type: the latest answer.
        const answered = r.consents.find((c) => c.type === "notifications");
        if (live) setShow(!answered);
        if (!live || !answered?.granted) return;
        const token = await push.request();
        if (live) void onAllowed?.();
        if (token && userId) await registerPush(accountClient(session, api, userId), kv, userId, token);
      })
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [api, kv, session, push, onAllowed]);
  if (!show) return null;
  const onAnswer = async (yes: boolean) => {
    // The answer and this phone's place on the list belong to the account that tapped.
    const userId = session.accountId();
    if (!userId) return;
    const mine = accountClient(session, api, userId);
    setBusy(true);
    try {
      await mine.call("recordConsent", { body: { type: "notifications", granted: yes, wordingVersion: C_NOT.version, surface: `${PLATFORM}.${surface}` } });
      analytics.track(yes ? "consent_given" : "consent_declined", { type: "notifications" });
      setAnswer(yes);
      if (yes) {
        const token = await push.request();
        const own = onAllowed?.();
        if (token) {
          await registerPush(mine, kv, userId, token).catch(() => undefined);
          setNote({ text: "Plan updates are on. Change it any time in Settings.", ok: true });
        } else if (await own) {
          // No address for plan updates yet, but the phone does show this page's own alerts.
          setNote({ text: "Saved. Your phone will alert you for this check.", ok: true, local: true });
        } else {
          // A page with alerts of its own: they may be refused, or the phone may have failed to set them. The words fit both.
          setNote({ text: onAllowed ? "Saved. Your phone didn't set the alert. Check notifications for Plansy in its settings." : "Saved. Your phone hasn't allowed notifications yet; you can turn them on in its settings.", ok: false, local: false });
        }
      } else {
        setNote({ text: "No problem. You'll see updates here in the plan.", ok: true });
      }
    } catch {
      setNote({ text: "That didn't save. We'll ask again next time.", ok: false });
      setAnswer(false);
    } finally {
      setBusy(false);
    }
  };
  // Words that no longer hold give way to the card's own "Saved. Change it any time in Settings."
  const stale = note?.local !== undefined && alerts !== undefined && alerts !== note.local;
  return (
    <View style={{ marginTop: 16 }}>
      <ConsentCard words={C_NOT as unknown as ConsentWords} icon="bell" answer={answer} busy={busy} onAnswer={(y) => void onAnswer(y)} note={stale ? null : note} />
    </View>
  );
}
