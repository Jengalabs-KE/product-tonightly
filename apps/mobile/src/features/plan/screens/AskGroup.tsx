/**
 * "Ask the group" (plan/25): one place, a day and a time, then the phone's share sheet with the message and the link.
 * No list and no vote. From a place or an event it is chosen already; from New plan it is searched for here.
 */
import { ApiCallError } from "@tonightly/contracts";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useEffect, useState } from "react";
import { View } from "react-native";
import { messageFor } from "@/src/shell/api";
import { askOn } from "@/src/shell/config";
import { Screen } from "@/src/shell/Screen";
import { useApi, useSession } from "@/src/shell/Shell";
import { Button, EmptyState, LoadingState, Notice, space, Switch, Text } from "@/src/ui";
import { LAST_DAY } from "../logic/iDecide";
import { addDays, DEFAULT_TZ, dayOf, isoAt, minutesOf } from "../logic/time";
import { PlanHeader, useBack } from "../ui/parts";
import { Block, PlaceFinder, WhenPicker, whenWords } from "../ui/iDecide";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const ASK_PATH = "/plan/ask";
/** An event that runs for longer than this needs a day and a time, as the API asks. */
export const LONG_EVENT_MS = 18 * 3600_000;

type Target = { kind: "place" | "event"; id: string; name: string; startsAt: string | null; timeZone: string; /** The days an event runs, when it runs for days. */ run: [string, string] | null };

export function AskGroupScreen({ now: nowProp }: { now?: Date } = {}) {
  const api = useApi();
  const router = useRouter();
  const s = useSession();
  const back = useBack("/plans");
  const p = useLocalSearchParams<{ placeId?: string; eventId?: string }>();
  const placeId = p.placeId && UUID.test(p.placeId) ? p.placeId : null;
  const eventId = !placeId && p.eventId && UUID.test(p.eventId) ? p.eventId : null;
  const [now] = useState(() => nowProp ?? new Date());
  const today = dayOf(now);

  const [target, setTarget] = useState<Target | null>(null);
  const [searching, setSearching] = useState(!placeId && !eventId);
  const [missing, setMissing] = useState(false);
  // From 7pm on, the first day offered is tomorrow.
  const [when, setWhen] = useState(() => ({ day: minutesOf(now.toISOString(), today) >= 19 * 60 ? addDays(today, 1) : today, time: "19:00" }));
  const [showName, setShowName] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let gone = false;
    const failed = (e: unknown) => {
      if (gone) return;
      if (e instanceof ApiCallError && (e.status === 404 || e.status === 400)) { setMissing(true); setSearching(true); }
      else setError(messageFor(e));
    };
    if (placeId)
      api.call("getPlace", { params: { placeId } }).then((r) => !gone && setTarget({ kind: "place", id: r.place.id, name: r.place.name, startsAt: null, timeZone: DEFAULT_TZ, run: null }), failed);
    if (eventId)
      api.call("getEvent", { params: { eventId } }).then(({ event: e }) => {
        if (gone) return;
        const tz = e.timeZone ?? DEFAULT_TZ;
        const long = !!e.endsAt && Date.parse(e.endsAt) - Date.parse(e.startsAt) > LONG_EVENT_MS;
        const run: Target["run"] = long ? [dayOf(new Date(e.startsAt), tz), dayOf(new Date(e.endsAt!), tz)] : null;
        setTarget({ kind: "event", id: e.id, name: e.title, startsAt: e.startsAt, timeZone: tz, run });
        if (run) setWhen((w) => (w.day < run[0] ? { ...w, day: run[0] } : w));
      }, failed);
    return () => { gone = true; };
  }, [api, placeId, eventId]);

  const picksTime = target !== null && (target.kind === "place" || target.run !== null);
  const minutes = Number(when.time.slice(0, 2)) * 60 + Number(when.time.slice(3));
  const passed = picksTime && Date.parse(isoAt(when.day, minutes, target.timeZone)) < now.getTime();
  const last = addDays(today, LAST_DAY);

  const make = async () => {
    if (!target || busy) return;
    setBusy(true);
    setError(null);
    try {
      const { plan } = await api.call("createIDecide", { body: { ...(target.kind === "place" ? { placeId: target.id } : { eventId: target.id }), ...(picksTime ? { when } : {}), showName } });
      // The plan page opens the share sheet. Stays busy, so a second tap can't ask twice.
      router.replace(`/plan/${plan.id}?send=ask` as never);
    } catch (e) {
      setError(messageFor(e));
      setBusy(false);
    }
  };

  const header = <PlanHeader title="Ask the group" onBack={back} close />;
  if (!askOn())
    return <Screen testID="ask-group">{header}<EmptyState title="Not open yet" body="You can't ask the group from the app yet. Start a plan instead." action="Start a plan" onAction={() => router.replace("/crew/pick/new-plan" as never)} /></Screen>;
  if (s.status !== "signedIn")
    return <Screen testID="ask-group">{header}<EmptyState title="Sign in to ask your group" body="The link and the answers are kept in your account. It takes a phone number and a code." action="Sign in" onAction={() => router.push("/welcome")} /></Screen>;
  return (
    <Screen testID="ask-group" style={{ gap: space[4] }} bottom={target ? <Button full loading={busy} disabled={passed} onPress={() => void make()} testID="make-link">Make the link</Button> : undefined}>
      <View>
        {header}
        <Text variant="body" color="text-2">Your friends say yes, no, or suggest something. You decide.</Text>
      </View>
      {missing ? <Notice tone="warning">That one isn&apos;t listed. Look for another place below.</Notice> : null}
      {searching && !target ? (
        <Block><PlaceFinder action="Pick" labelFor={(n) => `Ask about ${n}`} onPick={(h) => { setMissing(false); setTarget({ kind: "place", id: h.id, name: h.name, startsAt: null, timeZone: DEFAULT_TZ, run: null }); }} /></Block>
      ) : !target && !error ? <LoadingState label="Loading the place" rows={2} /> : null}
      {target ? (
        <>
          <Block>
            <View style={{ flexDirection: "row", alignItems: "center", gap: space[3] }}>
              <View style={{ flex: 1, gap: space[1] }}>
                <Text variant="title-2" heading>{target.name}</Text>
                {target.startsAt && !target.run ? <Text variant="body" color="text-2">{`${whenWords({ start: target.startsAt, timeZone: target.timeZone })}. The event sets the time.`}</Text> : null}
              </View>
              {target.kind === "place" ? <Button kind="plain" onPress={() => { setTarget(null); setSearching(true); }} testID="ask-change">Change</Button> : null}
            </View>
            {picksTime ? <WhenPicker value={when} onChange={setWhen} today={today} from={target.run && target.run[0] > today ? target.run[0] : today} to={target.run && target.run[1] < last ? target.run[1] : last} /> : null}
          </Block>
          <Block><Switch checked={showName} onChange={setShowName} label="Show my first name on the link" description="Off: the link says that you decide, but not who you are." /></Block>
          {passed ? <Notice tone="warning">That time has passed. Pick a later one.</Notice> : null}
        </>
      ) : null}
      {error ? <Notice tone="error">{error}</Notice> : null}
    </Screen>
  );
}
