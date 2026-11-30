/**
 * C-NOT, asked when someone creates or joins a Plan (docs/legal/07; B12 left it to B14). Our ask
 * comes first; the phone's own pop-up only after a yes. Asked once per account: if an answer is
 * already recorded, nothing shows.
 */
import { useEffect, useState } from "react";
import { Platform, View } from "react-native";
import * as Notifications from "expo-notifications";
import { ConsentCard } from "@/src/shell/ConsentCard";
import type { ConsentWords } from "@/src/shell/consents";
import { APP_VERSION, PLATFORM } from "@/src/shell/config";
import { useAnalytics, useApi } from "@/src/shell/Shell";

/** docs/legal/07 C-NOT v1, word for word; "[3]" is the cap the founder kept (decision 11). */
export const C_NOT = {
  id: "C-NOT",
  type: "notifications",
  version: "c-not-1",
  title: "Get plan updates?",
  body: "We'll tell you when friends vote, when the plan is locked, and before you head out. You choose what you get in Settings. No more than 3 a day unless your plan is tonight.",
  yes: "Turn on",
  no: "Not now",
  ifNo: "",
} as const;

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

export function NotifyAsk({ push = phonePush, surface }: { push?: PushPermission; surface: string }) {
  const api = useApi();
  const analytics = useAnalytics();
  const [show, setShow] = useState(false);
  const [answer, setAnswer] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ text: string; ok: boolean } | null>(null);
  useEffect(() => {
    let live = true;
    api
      .call("listConsents")
      .then((r) => live && setShow(!r.consents.some((c) => c.type === "notifications")))
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [api]);
  if (!show) return null;
  const onAnswer = async (yes: boolean) => {
    setBusy(true);
    try {
      await api.call("recordConsent", { body: { type: "notifications", granted: yes, wordingVersion: C_NOT.version, surface: `${PLATFORM}.${surface}` } });
      analytics.track(yes ? "consent_given" : "consent_declined", { type: "notifications" });
      setAnswer(yes);
      if (yes) {
        const token = await push.request();
        if (token) {
          await api.call("registerDevice", { body: { pushToken: token, platform: PLATFORM, appVersion: APP_VERSION } }).catch(() => undefined);
          setNote({ text: "Plan updates are on. Change it any time in Settings.", ok: true });
        } else {
          setNote({ text: "Saved. Your phone hasn't allowed notifications yet; you can turn them on in its settings.", ok: false });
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
  return (
    <View style={{ marginTop: 16 }}>
      <ConsentCard words={C_NOT as unknown as ConsentWords} icon="bell" answer={answer} busy={busy} onAnswer={(y) => void onAnswer(y)} note={note} />
    </View>
  );
}
