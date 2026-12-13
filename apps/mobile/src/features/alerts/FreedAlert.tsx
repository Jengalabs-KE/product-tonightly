/**
 * pt28 (DECISIONS #50): "Tell me if a table frees up" on a place that takes Plansy bookings, and "Tell
 * me if tickets free up" on a sold-out event. An alert only: nothing is booked or held. At most 3 on;
 * switching one off is one tap. Prototype v3 screens `place-2` and `place-alert`.
 */
import { FREED_ALERTS_MAX, type FreedAlert } from "@tonightly/contracts";
import { useRouter } from "expo-router";
import { useEffect, useState } from "react";
import { View } from "react-native";
import { messageFor } from "@/src/shell/api";
import { useApi, useSession } from "@/src/shell/Shell";
import { Button, Chip, ChipRow, Notice, Sheet, Stepper, Surface, Text, space } from "@/src/ui";

type Target = { kind: "table"; placeId: string } | { kind: "ticket"; eventId: string };

/** The windows offered, as the prototype draws them ("7pm to 9pm"). */
export const WINDOWS: ReadonlyArray<{ from: string; to: string }> = [
  { from: "12:00", to: "14:00" },
  { from: "17:00", to: "19:00" },
  { from: "19:00", to: "21:00" },
  { from: "21:00", to: "23:00" },
];

/** "7pm", "7:30pm". */
export function clockWords(hhmm: string): string {
  const h = Number(hhmm.slice(0, 2));
  const m = hhmm.slice(3, 5);
  return `${h % 12 === 0 ? 12 : h % 12}${m === "00" ? "" : `:${m}`}${h < 12 ? "am" : "pm"}`;
}

/** "Fri 12 Dec" for a "YYYY-MM-DD". */
export function dayWords(iso: string): string {
  const [y, m, d] = iso.split("-").map(Number) as [number, number, number];
  const at = new Date(Date.UTC(y, m - 1, d, 12));
  return `${["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"][at.getUTCDay()]} ${d} ${["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][m - 1]}`;
}

/** The next 7 days in Nairobi (UTC+3, no daylight saving), "YYYY-MM-DD". */
export function nextDays(now: Date = new Date(), n = 7): string[] {
  const base = new Date(now.getTime() + 3 * 3_600_000);
  return Array.from({ length: n }, (_, i) => new Date(Date.UTC(base.getUTCFullYear(), base.getUTCMonth(), base.getUTCDate() + i)).toISOString().slice(0, 10));
}

/** "Fri 12 Dec, 7pm to 9pm, for 6", or "Tickets for this event". */
export function alertLine(a: Pick<FreedAlert, "kind" | "day" | "from" | "to" | "partySize">): string {
  if (a.kind === "ticket" || !a.day || !a.from || !a.to) return "Tickets for this event";
  return `${dayWords(a.day)}, ${clockWords(a.from)} to ${clockWords(a.to)}, for ${a.partySize}`;
}

export function FreedAlertRow({ target, name }: { target: Target; name: string }) {
  const api = useApi();
  const session = useSession();
  const router = useRouter();
  const member = session.status === "signedIn" && session.user.kind === "member";
  const [mine, setMine] = useState<FreedAlert | null>(null);
  const [onCount, setOnCount] = useState(0);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const days = nextDays();
  const [day, setDay] = useState(days[0]!);
  const [win, setWin] = useState(2);
  const [people, setPeople] = useState(2);
  const id = target.kind === "table" ? target.placeId : target.eventId;

  useEffect(() => {
    if (!member) return;
    let gone = false;
    api.call("listFreedAlerts").then((r) => {
      if (gone) return;
      setOnCount(r.alerts.length);
      setMine(r.alerts.find((a) => a.placeId === id || a.eventId === id) ?? null);
    }, () => undefined);
    return () => { gone = true; };
  }, [api, member, id]);

  if (session.status === "signedIn" && !member) return null;
  const label = target.kind === "table" ? "Tell me if a table frees up" : "Tell me if tickets free up";

  const turnOn = async () => {
    setBusy(true);
    setError(null);
    try {
      const w = WINDOWS[win]!;
      const body = target.kind === "table"
        ? { kind: "table" as const, placeId: target.placeId, day, from: w.from, to: w.to, partySize: people }
        : { kind: "ticket" as const, eventId: target.eventId };
      const r = await api.call("createFreedAlert", { body });
      if (!mine) setOnCount((n) => n + 1);
      setMine(r.alert);
      setOpen(false);
    } catch (e) {
      setError(messageFor(e));
    } finally {
      setBusy(false);
    }
  };
  const turnOff = async () => {
    if (!mine) return;
    setBusy(true);
    setError(null);
    try {
      await api.call("turnOffFreedAlert", { params: { alertId: mine.id } });
      setMine(null);
      setOnCount((n) => Math.max(0, n - 1));
    } catch (e) {
      setError(messageFor(e));
    } finally {
      setBusy(false);
    }
  };
  const start = () => {
    if (!member) return router.push("/welcome");
    if (target.kind === "ticket") return void turnOn();
    setOpen(true);
  };
  const full = onCount >= FREED_ALERTS_MAX;

  return (
    <View testID="freed-alert" style={{ gap: space[2] }}>
      {mine ? (
        <Surface flat style={{ padding: space[4], gap: space[2] }}>
          <Text variant="headline">Alert on</Text>
          <Text variant="footnote" color="text-2">{`${alertLine(mine)}. We tell you once if one frees up. We don't book or hold it.`}</Text>
          <Button kind="plain" size="sm" icon="x" loading={busy} onPress={() => void turnOff()} testID="freed-alert-off">Turn off alert</Button>
        </Surface>
      ) : (
        <View style={{ gap: space[1] }}>
          <Button kind="tinted" size="sm" icon="bell" loading={busy && !open} onPress={start} testID="freed-alert-on">{label}</Button>
          <Text variant="footnote" color="text-muted">Alerts only. We never book without your tap.</Text>
        </View>
      )}
      {error && !open ? <Notice tone="error" icon="warning-circle">{error}</Notice> : null}
      <Sheet open={open} title="Tell me if a table frees up" onClose={() => setOpen(false)}>
        <View style={{ gap: space[3], padding: space.gutter }}>
          <Text variant="headline">Day</Text>
          <ChipRow scroll label="Day">
            {days.map((d, i) => <Chip key={d} selected={d === day} onPress={() => setDay(d)}>{i === 0 ? "Today" : i === 1 ? "Tomorrow" : dayWords(d)}</Chip>)}
          </ChipRow>
          <Text variant="headline">Time</Text>
          <ChipRow label="Time">
            {WINDOWS.map((w, i) => <Chip key={w.from} selected={i === win} onPress={() => setWin(i)}>{`${clockWords(w.from)} to ${clockWords(w.to)}`}</Chip>)}
          </ChipRow>
          <Text variant="headline">People</Text>
          <Stepper value={people} onChange={setPeople} min={1} max={40} label="People" format={(n) => `${n} ${n === 1 ? "person" : "people"}`} />
          <Text variant="footnote" color="text-muted">
            {`If a Plansy booking at ${name} is cancelled in that window, you get one alert. We don't book or hold it for you. ${full ? `You have ${FREED_ALERTS_MAX} alerts on: switch one off first.` : `You can have ${FREED_ALERTS_MAX} on at a time.`}`}
          </Text>
          {error ? <Notice tone="error" icon="warning-circle">{error}</Notice> : null}
          <Button full loading={busy} disabled={full} onPress={() => void turnOn()} testID="freed-alert-confirm">Turn on alert</Button>
          <Button full kind="plain" onPress={() => setOpen(false)}>Not now</Button>
        </View>
      </Sheet>
    </View>
  );
}
