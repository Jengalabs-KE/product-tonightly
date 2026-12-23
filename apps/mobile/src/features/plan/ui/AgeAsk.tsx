/**
 * "Are you 18 or older?" for someone who signed up before the tick was saved, or joined from a plan link.
 * 18+ places need everyone's answer, so it sits on their plan. It is about them alone: only they see it, and
 * nothing here says whether anyone else has answered.
 */
import { Button, Card, Notice, Text } from "@tonightly/ui-native";
import { useEffect, useState } from "react";
import { View } from "react-native";
import { accountKeys } from "@/src/shell/prefs";
import { useApi, useSession, useShell } from "@/src/shell/Shell";

/** "Not now" is kept on this phone, per account, for 30 days. */
const QUIET_MS = 30 * 86_400_000;

export function AgeAsk() {
  const api = useApi();
  const { session: store, kv } = useShell();
  const s = useSession();
  const user = s.status === "signedIn" ? s.user : null;
  const askId = user && !user.declared18Plus && !user.deleteAt ? user.id : null;
  const [showFor, setShowFor] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!askId) return;
    let live = true;
    void (async () => {
      const since = Date.now() - Number((await kv.get(accountKeys.ageLater(askId)).catch(() => null)) ?? NaN);
      if (!live || (since >= 0 && since < QUIET_MS)) return;
      // What this phone holds can be old: they may have answered on the web.
      const me = await api.call("getMe");
      if (!live || me.id !== askId) return;
      if (me.declared18Plus) await store.setUser(me);
      else setShowFor(askId);
    })().catch(() => undefined);
    return () => {
      live = false;
    };
  }, [api, store, kv, askId]);

  if (!askId || showFor !== askId) return null;
  const yes = async () => {
    setBusy(true);
    setFailed(false);
    try {
      await store.setUser(await api.call("updateMe", { body: { declared18Plus: true } }));
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  };
  const later = () => {
    void kv.set(accountKeys.ageLater(askId), String(Date.now())).catch(() => undefined);
    setShowFor(null);
  };
  return (
    <View style={{ marginTop: 14 }} testID="age-ask">
      <Card flat style={{ padding: 14, gap: 10 }}>
        <Text variant="label">Are you 18 or older?</Text>
        <Text variant="caption" color="muted">Your account doesn't say you're 18 or older. Until it does, 18+ bars and clubs can't be picked for plans you're in. Only you see this.</Text>
        {failed ? <Notice tone="error">That didn't save. Try again.</Notice> : null}
        <View style={{ flexDirection: "row", gap: 8 }}>
          <Button size="sm" loading={busy} onPress={() => void yes()} testID="age-yes">I'm 18 or older</Button>
          <Button size="sm" variant="ghost" disabled={busy} onPress={later} testID="age-later">Not now</Button>
        </View>
      </Card>
    </View>
  );
}
