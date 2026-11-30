"use client";
// New plan (screen 21): occasion, day, time window, who can join. Defaults are set so one tap works.
// Coming from a place or event page, that spot is pitched as the first suggestion.
import { useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Button, Chip, ChipRow, Notice, Text, TextField, TimeRangeSlider, Toggle } from "@tonightly/ui-web";
import { cityParts, dayLabel } from "../lib/format";
import { cityDate, wallToIso } from "../lib/time";
import { errorText, useSession } from "../session/SessionProvider";
import { deadlineChoices } from "./PlanSections";
import { OCCASIONS, type Occasion } from "./words";

type Day = "today" | "tomorrow" | "other";
type Crew = { id: string; name: string; memberCount: number };

export function NewPlan() {
  const { api } = useSession();
  const router = useRouter();
  const sp = useSearchParams();
  const placeId = sp.get("placeId");
  const eventId = sp.get("eventId");
  const now = useMemo(() => new Date(), []);
  const lateNow = cityParts(now).hh >= 21;

  const [target, setTarget] = useState<{ name: string; category: string } | null>(null);
  const [occasion, setOccasion] = useState<Occasion>(eventId ? "event" : "dinner");
  const [title, setTitle] = useState("");
  const [day, setDay] = useState<Day>(lateNow ? "tomorrow" : "today");
  const [otherDate, setOtherDate] = useState(cityDate(now, 2));
  const [window, setWindow] = useState<[number, number]>([19 * 60, 22 * 60]);
  const [approval, setApproval] = useState(false);
  const [crews, setCrews] = useState<Crew[]>([]);
  const [crewId, setCrewId] = useState("");
  const [deadline, setDeadline] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let gone = false;
    api.call("listCrews").then((r) => !gone && setCrews(r.crews), () => undefined);
    if (placeId)
      api.call("getPlace", { params: { placeId } }).then((r) => {
        if (gone) return;
        setTarget({ name: r.place.name, category: r.place.category });
        if (r.place.category === "drinks" || r.place.category === "nightlife") setOccasion(r.place.category === "drinks" ? "drinks" : "night_out");
      }, () => undefined);
    if (eventId)
      api.call("getEvent", { params: { eventId } }).then((r) => {
        if (gone) return;
        setTarget({ name: r.event.title, category: r.event.category });
        // An event before 6am belongs to the night before (a 00:30 party is a Friday night out).
        const p = cityParts(r.event.startsAt);
        const early = p.hh < 6;
        const at = new Date(Date.parse(r.event.startsAt) - (early ? 86_400_000 : 0));
        const q = cityParts(at);
        const date = `${q.y}-${String(q.m).padStart(2, "0")}-${String(q.d).padStart(2, "0")}`;
        if (date === cityDate(now)) setDay("today");
        else if (date === cityDate(now, 1)) setDay("tomorrow");
        else { setDay("other"); setOtherDate(date); }
        const start = p.hh * 60 + p.mm + (early ? 24 * 60 : 0);
        const a = Math.min(Math.max(6 * 60, start - 60), 26 * 60 - 60);
        setWindow([a, Math.min(26 * 60, Math.max(a + 60, start + 120))]);
      }, () => undefined);
    return () => { gone = true; };
  }, [api, placeId, eventId, now]);

  const planDate = day === "today" ? cityDate(now) : day === "tomorrow" ? cityDate(now, 1) : otherDate;
  const startIso = wallToIso(planDate, window[0]);
  const startsInPast = Date.parse(startIso) < now.getTime();
  const choices = deadlineChoices(startIso, now.getTime());
  const picked = choices.find((c) => c.label === deadline);
  const deadlineOk = !deadline || !!picked;

  const create = async () => {
    setBusy(true);
    setError(null);
    try {
      const { plan } = await api.call("createPlan", {
        body: {
          occasion,
          title: title.trim() || undefined,
          planDate,
          proposedWindow: { start: startIso, end: wallToIso(planDate, window[1]) },
          crewId: crewId || undefined,
          deadline: picked ? deadlineChoices(startIso).find((c) => c.label === picked.label)?.iso : undefined,
          // Tilly's picks arrive with the finder (B28); until then plans start without them.
          settings: { approvalNeeded: approval, tillyPicks: false },
        },
      });
      let pitchFailed = false;
      if (placeId || eventId) {
        try {
          await api.call("createPitch", { params: { planId: plan.id }, body: { ...(placeId ? { placeId } : { eventId: eventId! }), source: "search" } });
        } catch {
          // The plan exists; the plan page says the first pitch didn't go in.
          pitchFailed = true;
        }
      }
      router.push(`/plans/${plan.id}?invite=1${pitchFailed ? "&pitch=failed" : ""}`);
    } catch (e) {
      setError(errorText(e));
      setBusy(false);
    }
  };

  return (
    <form className="c-wrap c-narrow c-form" style={{ paddingTop: "1.5rem", maxWidth: 640 }} onSubmit={(e) => { e.preventDefault(); void create(); }}>
      <div>
        <Text variant="title-1" as="h1">New plan</Text>
        <Text variant="body" color="text-2" as="p" style={{ marginTop: 4 }}>
          {target ? <>Starting with <b>{target.name}</b> as the first pitch. Your crew can add more.</> : "Pick a time, invite your crew, then everyone pitches and votes."}
        </Text>
      </div>
      <fieldset className="c-fieldset">
        <legend className="c-label">What for?</legend>
        <ChipRow label="Occasion">
          {OCCASIONS.slice(0, 8).map((o) => <Chip key={o.value} size="sm" selected={occasion === o.value} onClick={() => setOccasion(o.value)}>{o.label}</Chip>)}
        </ChipRow>
      </fieldset>
      <fieldset className="c-fieldset">
        <legend className="c-label">Which day?</legend>
        <ChipRow label="Day">
          <Chip size="sm" selected={day === "today"} onClick={() => setDay("today")}>{lateNow ? "Today" : "Tonight"}</Chip>
          <Chip size="sm" selected={day === "tomorrow"} onClick={() => setDay("tomorrow")}>Tomorrow</Chip>
          <Chip size="sm" selected={day === "other"} onClick={() => setDay("other")}>Another day</Chip>
        </ChipRow>
        {day === "other" ? (
          <div style={{ marginTop: "0.75rem" }}>
            <label className="c-label" htmlFor="plan-date">Date</label>
            <input id="plan-date" className="c-date" type="date" min={cityDate(now)} max={cityDate(now, 90)} value={otherDate} onChange={(e) => setOtherDate(e.target.value)} required />
          </div>
        ) : null}
      </fieldset>
      <div className="c-soft">
        <TimeRangeSlider min={6 * 60} max={26 * 60} step={15} value={window} onChange={(v) => setWindow(v[1] - v[0] > 18 * 60 ? (v[0] !== window[0] ? [v[1] - 18 * 60, v[1]] : [v[0], v[0] + 18 * 60]) : v)} label={`Time window, ${dayLabel(`${planDate}T12:00:00+03:00`)}`} />
      </div>
      {startsInPast ? <Notice tone="warning">That start time has passed. Move it later or pick another day.</Notice> : null}
      <TextField label="Name it (optional)" placeholder="Friday dinner" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={80} />
      {crews.length ? (
        <div>
          <label className="c-label" htmlFor="plan-crew">Crew (optional)</label>
          <select id="plan-crew" className="c-select" value={crewId} onChange={(e) => setCrewId(e.target.value)}>
            <option value="">No crew: I&apos;ll share a link</option>
            {crews.map((c) => <option key={c.id} value={c.id}>{c.name} ({c.memberCount})</option>)}
          </select>
        </div>
      ) : null}
      <div className="c-panel-flat c-stack">
        <Toggle checked={approval} onChange={setApproval} label="Ask me before someone joins" description="Off: anyone with the link can join." />
      </div>
      <div>
        <label className="c-label" htmlFor="plan-deadline">When voting closes</label>
        <select id="plan-deadline" className="c-select" value={deadlineOk ? deadline : ""} onChange={(e) => setDeadline(e.target.value)}>
          <option value="">We&apos;ll pick a fair time (recommended)</option>
          {choices.map((c) => <option key={c.label} value={c.label}>{c.text}</option>)}
        </select>
        <Text variant="caption" color="muted" as="p" style={{ marginTop: 4 }}>You can change it later, or lock early once enough people have voted.</Text>
      </div>
      {error ? <Notice tone="error">{error}</Notice> : null}
      <Button type="submit" variant="glow" full loading={busy} disabled={startsInPast}>Start the plan</Button>
    </form>
  );
}
