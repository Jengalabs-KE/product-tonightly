/** Your parties (listMyParties): ones you host and ones you answered, soonest first, and "Host a party". */
import { Button, Card, EmptyState, ErrorState, Icon, Text, useTheme } from "@tonightly/ui-native";
import { useFocusEffect, useRouter } from "expo-router";
import { useCallback, useState } from "react";
import { ActivityIndicator, Pressable, View } from "react-native";
import { isNetworkError } from "@/src/shell/api";
import { Screen } from "@/src/shell/Screen";
import { useApi } from "@/src/shell/Shell";
import { dayText, windowText } from "../../plan/logic/time";
import { PlanHeader, useBack } from "../../plan/ui/parts";
import { statusLine, type MyParty } from "../logic/party";

export const NEW_PARTY_PATH = "/party/new";

const answerText = (p: MyParty) => (p.role === "host" ? "You host" : p.answer === "going" ? "You're going" : p.answer === "maybe" ? "You said maybe" : p.answer === "cant" ? "You can't go" : "Not answered");

export function PartiesScreen() {
  const api = useApi();
  const router = useRouter();
  const c = useTheme().colors;
  const back = useBack("/plans");
  const [parties, setParties] = useState<MyParty[] | null>(null);
  const [error, setError] = useState<{ offline: boolean } | null>(null);

  const load = useCallback(() => {
    setError(null);
    api.call("listMyParties").then((r) => setParties(r.parties), (e) => setError({ offline: isNetworkError(e) }));
  }, [api]);
  useFocusEffect(load);

  const host = () => router.push(NEW_PARTY_PATH as never);
  return (
    <Screen testID="parties" bottom={parties?.length ? <Button full icon="plus" onPress={host} testID="parties-new">Host a party</Button> : undefined}>
      <PlanHeader title="Parties" onBack={back} />
      {error ? (
        <View testID="parties-error"><ErrorState kind={error.offline ? "network" : "broke"} onAction={load} /></View>
      ) : parties === null ? (
        <View style={{ paddingTop: 40, alignItems: "center" }} testID="parties-loading" aria-label="Loading"><ActivityIndicator color={c.primary} /></View>
      ) : parties.length === 0 ? (
        <View testID="parties-empty">
          <EmptyState kind="no-plans" title="No parties yet" body="Host one: guests RSVP from a link in WhatsApp, no app needed." action="Host a party" onAction={host} />
        </View>
      ) : (
        <View style={{ gap: 12 }}>
          {parties.map((p) => (
            <Pressable key={p.planId} role="button" aria-label={`${p.title}. ${dayText(p.planDate)}. ${answerText(p)}`} onPress={() => router.push(`/party/${p.planId}` as never)} testID={`party-row-${p.planId}`}>
              <Card style={{ padding: 16 }}>
                <Text variant="overline" color={p.status === "open" ? "primary" : "muted"}>{statusLine(p.status)}</Text>
                <Text variant="title-3" style={{ marginTop: 4 }}>{p.title}</Text>
                <Text variant="caption" color="muted">{`${dayText(p.planDate)}, ${windowText(p.window, p.planDate)} · ${answerText(p)}`}</Text>
                <View style={{ position: "absolute", right: 14, bottom: 16 }} aria-hidden>
                  <Icon name="caret-right" size={18} color={c["text-muted"]} />
                </View>
              </Card>
            </Pressable>
          ))}
        </View>
      )}
    </Screen>
  );
}
