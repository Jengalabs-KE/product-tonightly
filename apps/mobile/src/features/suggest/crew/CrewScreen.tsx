/**
 * The crew page (UI plan G6 and the Tilly button): the crew's name and people, "Plan with this crew", and "Ideas for
 * this crew" under them. Tilly is the nav-bar button (`Screen`'s `tilly` prop, row pui10), never a floating button.
 */
import { AvatarStack, Button, ErrorState, GlassButton, Skeleton, Text, tokens } from "@tonightly/ui-native/v2";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { View } from "react-native";
import { contextFor } from "@/src/features/ask/anywhere";
import { messageFor } from "@/src/shell/api";
import { Screen } from "@/src/shell/Screen";
import { useApi } from "@/src/shell/Shell";
import type { Crew } from "@/src/features/plan/logic/types";
import { CrewIdeas } from "./CrewIdeas";

const space = tokens.space;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

type Load = { status: "loading" } | { status: "ready"; crew: Crew } | { status: "missing" } | { status: "error"; message: string };

export function CrewScreen() {
  const { crewId } = useLocalSearchParams<{ crewId: string }>();
  const api = useApi();
  const router = useRouter();
  const [answer, setAnswer] = useState<{ ask: string; load: Load } | null>(null);
  const [round, setRound] = useState(0);
  const retry = useCallback(() => setRound((n) => n + 1), []);
  const back = () => (router.canGoBack() ? router.back() : router.replace("/plans" as never));
  const valid = !!crewId && UUID.test(crewId);
  // One ask is a crew and a round. An answer to an older ask is never shown.
  const ask = `${crewId ?? ""}|${round}`;
  const load: Load = !valid ? { status: "missing" } : answer && answer.ask === ask ? answer.load : { status: "loading" };

  useEffect(() => {
    if (!valid || !crewId) return;
    let live = true;
    api.call("getCrew", { params: { crewId } }).then(
      (r) => live && setAnswer({ ask, load: { status: "ready", crew: r.crew } }),
      (e: unknown) => {
        if (!live) return;
        const status = (e as { status?: number } | null)?.status;
        setAnswer({ ask, load: status === 403 || status === 404 ? { status: "missing" } : { status: "error", message: messageFor(e) } });
      },
    );
    return () => {
      live = false;
    };
  }, [api, crewId, valid, ask]);

  const crew = load.status === "ready" ? load.crew : null;
  const people = (crew?.members ?? []).map((m) => ({ name: m.firstName ?? "Friend" }));
  const memberNames = (crew?.members ?? []).map((m) => m.firstName ?? "").filter(Boolean);

  return (
    <Screen testID="crew-page" tilly={contextFor("crew", { name: crew?.name, id: crew?.id ?? crewId })}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: space[3], marginBottom: space[4] }}>
        <GlassButton icon="caret-left" label="Back" onPress={back} />
        <View style={{ flex: 1 }}>
          <Text variant="title-3" heading lines={1}>{crew ? crew.name : "Crew"}</Text>
        </View>
      </View>

      {load.status === "loading" ? (
        <View testID="crew-loading" role="progressbar" aria-label="Loading" aria-busy style={{ gap: space[3] }}>
          <Skeleton width="60%" height={space[6]} />
          <Skeleton width="40%" height={space[4]} />
          <Skeleton height={space[16]} />
        </View>
      ) : null}
      {load.status === "missing" ? (
        <ErrorState title="This crew isn't open to you" body="It may have ended, or you're not in it." actions={["Your plans"]} onAction={() => router.replace("/plans" as never)} />
      ) : null}
      {load.status === "error" ? <ErrorState title="Couldn't load this crew" body={load.message} onAction={retry} /> : null}

      {crew ? (
        <View style={{ gap: space[6] }}>
          <View style={{ gap: space[2] }}>
            {people.length ? <AvatarStack people={people} size={space[10]} max={5} /> : null}
            <Text variant="footnote" color="text-muted">{people.length === 1 ? "1 person" : `${people.length} people`}</Text>
            <View style={{ marginTop: space[1] }}>
              <Button kind="tinted" size="sm" icon="plus" onPress={() => router.push(`/crew/${crew.id}/new-plan` as never)}>Plan with this crew</Button>
            </View>
          </View>
          <CrewIdeas crewId={crew.id} crewName={crew.name} memberNames={memberNames} />
        </View>
      ) : null}
    </Screen>
  );
}
