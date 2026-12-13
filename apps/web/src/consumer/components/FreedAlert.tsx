"use client";
// pt28 (DECISIONS #50): "Tell me if a table frees up" on a place that takes Plansy bookings, and "Tell
// me if tickets free up" on a sold-out event. An alert only: nothing is booked or held. At most 3 on;
// switching one off is one tap. Prototype v3 screen `place-alert`.
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { FREED_ALERTS_MAX, type FreedAlert } from "@tonightly/contracts";
import { Button, Notice, Sheet, Text } from "@tonightly/ui-web";
import { errorText, useSession } from "../session/SessionProvider";
import { alertLine, clockWords, TIMES } from "../lib/freed-alert";

type Target = { kind: "table"; placeId: string } | { kind: "ticket"; eventId: string };

const FIELD = { minHeight: 44, padding: "0 0.75rem", borderRadius: "var(--radius-md)", border: "1px solid var(--line)", background: "var(--surface)", color: "var(--text)", font: "500 1rem/1.2 var(--font-body)" } as const;

/** Today in Nairobi, "YYYY-MM-DD". */
function nairobiToday(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Nairobi", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
}

export function FreedAlertButton({ target, name }: { target: Target; name: string }) {
  const { state, api } = useSession();
  const router = useRouter();
  const member = state.status === "signed-in" && state.me.kind === "member";
  const [mine, setMine] = useState<FreedAlert | null>(null);
  const [onCount, setOnCount] = useState(0);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const today = nairobiToday();
  const [day, setDay] = useState(today);
  const [from, setFrom] = useState("19:00");
  const [to, setTo] = useState("21:00");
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

  if (state.status === "signed-in" && !member) return null;
  const label = target.kind === "table" ? "Tell me if a table frees up" : "Tell me if tickets free up";

  const turnOn = async () => {
    setBusy(true);
    setError(null);
    try {
      const body = target.kind === "table"
        ? { kind: "table" as const, placeId: target.placeId, day, from, to, partySize: people }
        : { kind: "ticket" as const, eventId: target.eventId };
      const r = await api.call("createFreedAlert", { body });
      if (!mine) setOnCount((n) => n + 1);
      setMine(r.alert);
      setOpen(false);
    } catch (e) {
      setError(errorText(e));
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
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  };
  const start = () => {
    if (state.status !== "signed-in") return router.push(`/sign-in?next=${encodeURIComponent(location.pathname + location.search)}`);
    if (target.kind === "ticket") return void turnOn();
    setOpen(true);
  };

  return (
    <div className="c-soft c-stack" style={{ gap: "0.5rem" }} data-testid="freed-alert">
      {mine ? (
        <>
          <Text variant="label" as="p">Alert on</Text>
          <Text variant="caption" color="muted" as="p">{alertLine(mine)}. We tell you once if one frees up. We don&apos;t book or hold it.</Text>
          <div><Button size="sm" variant="ghost" icon="x" onClick={turnOff} loading={busy}>Turn off alert</Button></div>
        </>
      ) : (
        <>
          <Button size="sm" variant="secondary" icon="bell" onClick={start} loading={busy && !open}>{label}</Button>
          <Text variant="caption" color="muted" as="p">Alerts only. We never book without your tap.</Text>
        </>
      )}
      {error && !open ? <span className="c-error" role="alert">{error}</span> : null}
      <Sheet open={open} title="Tell me if a table frees up" onClose={() => setOpen(false)}>
        <div className="c-stack">
          <label className="tn-t-label">Day{" "}
            <input type="date" value={day} min={today} onChange={(e) => setDay(e.currentTarget.value)} className="tn-focus" style={FIELD} />
          </label>
          <label className="tn-t-label">From{" "}
            <select value={from} onChange={(e) => { const v = e.currentTarget.value; setFrom(v); if (v > to) setTo(v); }} style={FIELD}>
              {TIMES.map((t) => <option key={t} value={t}>{clockWords(t)}</option>)}
            </select>
          </label>
          <label className="tn-t-label">To{" "}
            <select value={to} onChange={(e) => setTo(e.currentTarget.value)} style={FIELD}>
              {TIMES.filter((t) => t >= from).map((t) => <option key={t} value={t}>{clockWords(t)}</option>)}
            </select>
          </label>
          <label className="tn-t-label">People{" "}
            <select value={people} onChange={(e) => setPeople(Number(e.currentTarget.value))} style={FIELD}>
              {Array.from({ length: 20 }, (_, i) => i + 1).map((n) => <option key={n} value={n}>{n}</option>)}
            </select>
          </label>
          <Text variant="caption" color="muted" as="p">
            If a Plansy booking at {name} is cancelled in that window, you get one alert. We don&apos;t book or hold it for you.
            {onCount >= FREED_ALERTS_MAX ? ` You have ${FREED_ALERTS_MAX} alerts on: switch one off first.` : ` You can have ${FREED_ALERTS_MAX} on at a time.`}
          </Text>
          {error ? <Notice tone="error">{error}</Notice> : null}
          <Button onClick={turnOn} loading={busy} disabled={onCount >= FREED_ALERTS_MAX}>Turn on alert</Button>
          <Button variant="ghost" onClick={() => setOpen(false)}>Not now</Button>
        </div>
      </Sheet>
    </div>
  );
}
