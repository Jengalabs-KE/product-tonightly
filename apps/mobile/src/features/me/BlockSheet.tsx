/**
 * "Block Amina?" (from a person's profile and from their Take). It says what happens and that they are not told,
 * and names the plans and crews of yours they leave. A booking is never changed by a block, so for a booked plan it
 * asks you to change the number with the venue. If that list cannot be read, blocking still works, and the same
 * things are said in general words.
 */
import { useState } from "react";
import { View } from "react-native";
import { sayError as messageFor } from "@/src/features/me/data/say";
import { longDay } from "../plan/logic/time";
import { useB17 } from "./data/client";
import { useLoad } from "./data/load";
import { useOnce } from "./data/once";
import { Button, Notice, Sheet, space, Text } from "./kit";
import { Loading, Row } from "./ui";

export const BLOCKED_WORDS = "Blocked. You won't see each other's Takes, comments or profile. Undo it in Settings › Privacy › Blocked people.";

export function BlockSheet({ userId, name, onClose, onBlocked }: { userId: string; name: string; onClose: () => void; onBlocked: () => void }) {
  const b17 = useB17();
  const effects = useLoad(() => b17.call("getBlockEffects", { params: { userId } }), `block-effects:${userId}`);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const once = useOnce();
  const block = () => once(async () => {
    setBusy(true);
    setError(null);
    try {
      await b17.call("blockUser", { params: { userId } });
      onBlocked();
    } catch (e) {
      setError(messageFor(e));
    } finally {
      setBusy(false);
    }
  });
  const e = effects.data;
  const mine = e ? [
    ...e.plans.map((p) => ({ key: p.planId, icon: "calendar-check" as const, label: p.title ?? "Your plan", detail: [p.planDate ? longDay(p.planDate) : null, p.booked ? "Booked" : null].filter(Boolean).join(" · ") || null })),
    ...e.crews.map((c) => ({ key: c.crewId, icon: "users-three" as const, label: c.name, detail: "Crew" })),
  ] : [];
  return (
    <Sheet open title={`Block ${name}?`} onClose={onClose}>
      <View style={{ gap: space[3] }}>
        <Text variant="body" color="text-2">You won't see each other's Takes, comments or profile, and you stop following each other. Neither of you can invite or add the other. We don't tell them.</Text>
        <Text variant="body" color="text-2">Invitations and party answers between you are cancelled. In plans and crews somebody else runs, you both stay, but you don't see each other's messages.</Text>
        {effects.loading ? <Loading /> : e ? (mine.length ? (
          <View testID="block-effects">
            <Text variant="label">They are taken out of your:</Text>
            {mine.map((m, i) => <Row key={m.key} icon={m.icon} label={m.label} detail={m.detail} last={i === mine.length - 1} />)}
          </View>
        ) : null) : <Text variant="body" color="text-2" testID="block-effects-unknown">They are taken out of plans and crews you run. If one of those plans is booked, the booking still counts them: change the number with the venue.</Text>}
        {e?.plans.some((p) => p.booked) ? <Notice tone="warning">A booking still counts them. We don't change it, so change the number with the venue.</Notice> : null}
        {e?.plans.some((p) => p.bill) ? <Notice tone="warning">They paid a bill that is still open in one of these plans. When they go, it closes for everyone, so settle it first.</Notice> : null}
        {error ? <Notice tone="error">{error}</Notice> : null}
        <Button variant="danger" full loading={busy} onPress={() => void block()} testID="block-confirm">Block</Button>
        <Button variant="ghost" full onPress={onClose}>Cancel</Button>
      </View>
    </Sheet>
  );
}
