/**
 * "Did you go?" (plan/13 V12, the review nudge): asked once after a Plan.
 *
 * - `DidYouGoCard`: a card for Tonight or Activity. It asks the API which Plan to ask about, tells the
 *   API it was shown (so it is asked once), and on "Yes" saves the answer and opens the Take composer
 *   for the place the Plan chose (`/plan/<id>/take`); on "No" saves the answer and thanks the person.
 *   While it loads, when there is nothing to ask, or when the API cannot be reached, it shows nothing:
 *   a nudge never gets in the way.
 * - `DidYouGoQuestion`: the question itself, also used by the `/plan/<id>/take` screen (PlanTake).
 */
import { Button, Card, IconButton, Notice, space, Text } from "../me/kit";
import { useRouter } from "expo-router";
import { useEffect, useMemo, useRef, useState } from "react";
import { View } from "react-native";
import { API_URL } from "@/src/shell/config";
import { useShell } from "@/src/shell/Shell";
import { askLine, askSub, makeDidYouGoClient, type DidYouGoAsk, type DidYouGoClient } from "./didYouGoClient";

export function useDidYouGoClient(): DidYouGoClient {
  const { session, deviceId } = useShell();
  return useMemo(() => makeDidYouGoClient(session, deviceId, API_URL), [session, deviceId]);
}

/** The question with Yes and No. `error` shows above the buttons; `busy` disables them. */
export function DidYouGoQuestion({ ask, onYes, onNo, busy, error, onClose }: {
  ask: Pick<DidYouGoAsk, "target" | "title">;
  onYes: () => void;
  onNo: () => void;
  busy: "yes" | "no" | null;
  error: string | null;
  onClose?: () => void;
}) {
  return (
    <View testID="did-you-go" style={{ gap: space[3] }}>
      <View style={{ flexDirection: "row", alignItems: "flex-start", gap: space[2] }}>
        <View style={{ flex: 1, gap: space[1] }}>
          <Text variant="title-3" heading testID="did-you-go-question">{askLine(ask)}</Text>
          <Text variant="body" color="text-2">{askSub(ask)}</Text>
        </View>
        {onClose ? <IconButton icon="x" label="Not now" onPress={onClose} /> : null}
      </View>
      {error ? <Notice tone="warning">{error}</Notice> : null}
      <View style={{ flexDirection: "row", gap: space[2] }}>
        <Button variant="primary" onPress={onYes} loading={busy === "yes"} disabled={busy !== null} testID="did-you-go-yes" style={{ flex: 1 }}>
          {ask.target ? "Yes, rate it" : "Yes"}
        </Button>
        <Button variant="secondary" onPress={onNo} loading={busy === "no"} disabled={busy !== null} testID="did-you-go-no" style={{ flex: 1 }}>
          No, I didn&apos;t go
        </Button>
      </View>
    </View>
  );
}

const SAVE_FAILED = "We couldn't save that. Check your connection and try again.";

export function DidYouGoCard() {
  const api = useDidYouGoClient();
  const router = useRouter();
  const [ask, setAsk] = useState<DidYouGoAsk | null>(null);
  const [state, setState] = useState<"asking" | "thanks" | "gone">("asking");
  const [busy, setBusy] = useState<"yes" | "no" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const told = useRef<string | null>(null);

  useEffect(() => {
    let gone = false;
    api.get().then((r) => { if (!gone) setAsk(r.ask); }, () => undefined);
    return () => { gone = true; };
  }, [api]);

  // Shown: the API will not ask about this Plan again.
  useEffect(() => {
    if (!ask || told.current === ask.planId) return;
    told.current = ask.planId;
    api.seen(ask.planId).catch(() => undefined);
  }, [api, ask]);

  if (!ask || state === "gone") return null;
  if (state === "thanks") {
    return (
      <Card>
        <View testID="did-you-go-thanks" style={{ padding: space[4], flexDirection: "row", alignItems: "center", gap: space[2] }}>
          <Text variant="body" style={{ flex: 1 }}>Thanks. We won&apos;t ask about this one again.</Text>
          <IconButton icon="x" label="Close" onPress={() => setState("gone")} />
        </View>
      </Card>
    );
  }

  const answer = async (went: boolean) => {
    setBusy(went ? "yes" : "no");
    setError(null);
    try {
      await api.went(ask.planId, went);
    } catch {
      // "Yes" still opens the composer when the answer can't be kept: the Take is what matters.
      // "No" must be kept, or the person would think we listened.
      if (!went) {
        setBusy(null);
        setError(SAVE_FAILED);
        return;
      }
    }
    setBusy(null);
    if (went && ask.target) {
      setState("gone");
      router.push(`/plan/${ask.planId}/take` as never);
      return;
    }
    setState("thanks");
  };

  return (
    <Card>
      <View style={{ padding: space[4] }}>
        <DidYouGoQuestion ask={ask} busy={busy} error={error} onYes={() => void answer(true)} onNo={() => void answer(false)} onClose={() => setState("gone")} />
      </View>
    </Card>
  );
}
