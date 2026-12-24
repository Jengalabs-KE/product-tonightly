"use client";
// New plan (screen 21): occasion, day, time window, who can join. Defaults are set so one tap works.
// It is "Simply decide" unless the full vote is picked under "More options" (decision 36).
// Coming from a place, event or thing-to-do page, that spot is pitched as the first suggestion.
// With no account (`keep`), the same form keeps the plan in this browser: nothing is sent, so there is no crew,
// join approval or voting time to choose yet.
import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { ApiCallError, DECIDES_AT_CLOSE_LINE, decidesAtClose } from "@tonightly/contracts";
import { Text } from "@tonightly/ui-web/v2";
import { cityParts, dayLabel } from "../lib/format";
import { planWhen, thingWindow } from "../lib/things";
import { keepPlan } from "../kept/browserPlans";
import { browserStore } from "../session/browserKept";
import { cityDate, wallToIso } from "../lib/time";
import { errorText, useSession } from "../session/SessionProvider";
import { ActionButton, Chip, ChipRow, Heading, Notice, TextField, LinkButton, TimeRangeSlider, Toggle } from "./kit";
import { forgetPlans } from "./lastAnswer";
import { deadlineChoices } from "./PlanSections";
import { sendId, type SendRef } from "./sendId";
import { OCCASIONS, type Occasion } from "./words";

type Day = "today" | "tomorrow" | "other";
type Crew = { id: string; name: string; memberCount: number };
type Target = { name: string; category: string };

/** A name for one entry in this browser's list; it means nothing anywhere else. */
const newKeptId = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;

export const KEEP_FULL = "This browser already keeps as many plans as it can. Remove one in Plans first.";
export const KEEP_FAILED = "This browser won't keep it. Check that storage is on, or make an account.";

/** `initial` starts the form without the API (tests and the screenshot script); pages never pass it. */
export function NewPlan({ initial, askOn = false, keep }: { initial?: { target?: Target; crews?: Crew[] }; /** plan/25: "Ask the group" is switched on. */ askOn?: boolean; keep?: boolean } = {}) {
  const { api } = useSession();
  const router = useRouter();
  const sp = useSearchParams();
  const placeId = sp.get("placeId");
  const eventId = sp.get("eventId");
  const activityId = placeId || eventId ? null : sp.get("activityId");
  const now = useMemo(() => new Date(), []);
  const lateNow = cityParts(now).hh >= 21;

  const [target, setTarget] = useState<Target | null>(initial?.target ?? null);
  const [occasion, setOccasion] = useState<Occasion>(eventId ? "event" : "dinner");
  const [title, setTitle] = useState("");
  const [day, setDay] = useState<Day>(lateNow ? "tomorrow" : "today");
  const [otherDate, setOtherDate] = useState(cityDate(now, 2));
  const [window, setWindow] = useState<[number, number]>([19 * 60, 22 * 60]);
  const [mode, setMode] = useState<"simple" | "open">("simple");
  const [approval, setApproval] = useState(false);
  const [crews, setCrews] = useState<Crew[]>(initial?.crews ?? []);
  const [crewId, setCrewId] = useState("");
  const [deadline, setDeadline] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // A thing that is not there (hidden, taken down, a bad link) must not block starting a plan.
  const [noThing, setNoThing] = useState(false);
  const unanswered: SendRef = useRef(null);

  useEffect(() => {
    let gone = false;
    if (!keep) api.call("listCrews").then((r) => !gone && setCrews(r.crews), () => undefined);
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
    if (activityId)
      api.call("getActivity", { params: { activityId } }).then((r) => {
        if (gone) return;
        setTarget({ name: r.activity.title, category: r.activity.kind });
        const w = thingWindow(r.activity.dayParts);
        if (!w) return;
        setWindow(w);
        if (Date.parse(wallToIso(cityDate(now), w[0])) < now.getTime()) setDay("tomorrow");
      }, (e) => {
        if (gone) return;
        if (e instanceof ApiCallError && (e.status === 404 || e.status === 400)) setNoThing(true);
        else setError(errorText(e));
      });
    return () => { gone = true; };
  }, [api, keep, placeId, eventId, activityId, now]);

  const planDate = day === "today" ? cityDate(now) : day === "tomorrow" ? cityDate(now, 1) : otherDate;
  const startIso = wallToIso(planDate, window[0]);
  const startsInPast = Date.parse(startIso) < now.getTime();
  const choices = deadlineChoices(startIso, now.getTime());
  const picked = choices.find((c) => c.label === deadline);
  const deadlineOk = !deadline || !!picked;

  const keepHere = () => {
    const card = placeId ? { placeId } : eventId ? { eventId } : activityId && !noThing ? { activityId } : null;
    const kept = keepPlan(browserStore(), {
      id: newKeptId(),
      title: title.trim() || undefined,
      // Shown in the list only; the thing's name is never copied into the plan itself.
      targetName: card ? target?.name.slice(0, 80) : undefined,
      occasion,
      mode,
      tillyPicks: false,
      planDate,
      window: { start: startIso, end: wallToIso(planDate, window[1]) },
      cards: card ? [card] : [],
      savedAt: new Date().toISOString(),
    });
    if (kept === "kept") {
      // Stays busy until Plans opens, so a second tap can't keep it twice.
      setBusy(true);
      router.push("/plans");
    } else setError(kept === "full" ? KEEP_FULL : KEEP_FAILED);
  };

  const create = async () => {
    if (keep) return keepHere();
    setBusy(true);
    setError(null);
    try {
      // What the person chose, not the times worked out from it: a second try is the same plan.
      const chosen = [occasion, mode, title.trim(), planDate, window, crewId, deadline, approval, placeId, eventId, activityId];
      const { plan } = await api.call("createPlan", {
        body: {
          clientId: sendId(unanswered, JSON.stringify(chosen)),
          occasion,
          // Always sent, either way: a plan made with no mode has no page behind its guest link.
          mode,
          // The thing's own name is never copied in: a takedown must be able to remove it from the plan.
          title: title.trim() || undefined,
          ...planWhen(noThing ? null : activityId, planDate, { start: startIso, end: wallToIso(planDate, window[1]) }),
          crewId: crewId || undefined,
          deadline: picked ? deadlineChoices(startIso).find((c) => c.label === picked.label)?.iso : undefined,
          // Tilly's picks arrive with the finder (B28); until then plans start without them.
          settings: { approvalNeeded: approval, tillyPicks: false },
        },
      });
      unanswered.current = null;
      forgetPlans();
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
    <form className="plw-page plw-narrow" onSubmit={(e) => { e.preventDefault(); void create(); }}>
      <div className="plw-pad">
        <Heading level={1} variant="large-title">New plan</Heading>
        <Text variant="body" color="2" as="p" className="plw-intro plw-two-lines">
          {keep
            ? <>{target ? <>Starting with <b>{target.name}</b>. </> : null}No account yet: this plan stays in this browser. Make an account to invite friends and vote.</>
            : target ? <>Starting with <b>{target.name}</b> as the first pitch. {mode === "open" ? "Your crew can add more." : "You can add 2 more."}</>
            : mode === "open" ? "Pick a time, invite your crew, then everyone pitches and votes." : "Pick a time, add your places, then your crew picks one."}
        </Text>
      </div>
      {askOn && !activityId ? (
        <div className="plw-card plw-between">
          <div className="plw-grow">
            <Text variant="label" as="p">Already know where?</Text>
            <Text variant="footnote" color="muted" as="p">Ask who&apos;s in. No list and no vote: you decide.</Text>
          </div>
          <LinkButton href={`/plans/ask${placeId ? `?placeId=${encodeURIComponent(placeId)}` : eventId ? `?eventId=${encodeURIComponent(eventId)}` : ""}`} kind="tinted" size="sm">Ask the group</LinkButton>
        </div>
      ) : null}
      <div className="plw-card plw-stack">
        <fieldset className="plw-fieldset">
          <legend className="plw-label t-overline">What for?</legend>
          <ChipRow label="Occasion">
            {OCCASIONS.slice(0, 8).map((o) => <Chip key={o.value} selected={occasion === o.value} onClick={() => setOccasion(o.value)}>{o.label}</Chip>)}
          </ChipRow>
        </fieldset>
        <fieldset className="plw-fieldset">
          <legend className="plw-label t-overline">Which day?</legend>
          <ChipRow label="Day">
            <Chip selected={day === "today"} onClick={() => setDay("today")}>{lateNow ? "Today" : "Tonight"}</Chip>
            <Chip selected={day === "tomorrow"} onClick={() => setDay("tomorrow")}>Tomorrow</Chip>
            <Chip selected={day === "other"} onClick={() => setDay("other")}>Another day</Chip>
          </ChipRow>
          {day === "other" ? (
            <div className="plw-gap-top">
              <label className="plw-label t-overline" htmlFor="plan-date">Date</label>
              <input id="plan-date" className="plw-date t-body-lg" type="date" min={cityDate(now)} max={cityDate(now, 90)} value={otherDate} onChange={(e) => setOtherDate(e.target.value)} required />
            </div>
          ) : null}
        </fieldset>
        <TimeRangeSlider min={6 * 60} max={26 * 60} step={15} value={window} onChange={(v) => setWindow(v[1] - v[0] > 18 * 60 ? (v[0] !== window[0] ? [v[1] - 18 * 60, v[1]] : [v[0], v[0] + 18 * 60]) : v)} label={`Time window, ${dayLabel(`${planDate}T12:00:00+03:00`)}`} />
      </div>
      {noThing ? <Notice tone="warning">That thing to do isn&apos;t listed. You can still start the plan and pitch something else.</Notice> : null}
      {startsInPast ? <Notice tone="warning">That start time has passed. Move it later or pick another day.</Notice> : null}
      <div className="plw-card plw-stack">
        <TextField label="Name it (optional)" placeholder="Friday dinner" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={80} />
        {keep ? null : <Toggle checked={approval} onChange={setApproval} label="Ask me before someone joins" description="Off: anyone with the link can join." />}
        {keep ? null : <div>
          <label className="plw-label t-overline" htmlFor="plan-deadline">When voting closes</label>
          <select id="plan-deadline" className="plw-select t-body-lg" value={deadlineOk ? deadline : ""} onChange={(e) => setDeadline(e.target.value)}>
            <option value="">We&apos;ll pick a fair time (recommended)</option>
            {choices.map((c) => <option key={c.label} value={c.label}>{c.text}</option>)}
          </select>
          <Text variant="footnote" color="muted" as="p" className="plw-intro">You can change it later, or lock it early.{picked && decidesAtClose(picked.iso, startIso) ? ` ${DECIDES_AT_CLOSE_LINE}` : ""}</Text>
        </div>}
        <fieldset className="plw-fieldset">
          <legend className="plw-label t-overline">How do we decide?</legend>
          <Chip selected={mode === "simple"} onClick={() => setMode("simple")}>Simply decide</Chip>
          <Text variant="footnote" color="muted" as="p" className="plw-intro">You choose up to 3 places. Each person picks the one that works for them.</Text>
          <details>
            <summary className="t-label" style={{ padding: "12px 0", cursor: "pointer" }}>{mode === "open" ? "More options: Vote together is picked" : "More options"}</summary>
            <Chip selected={mode === "open"} onClick={() => setMode("open")}>Vote together</Chip>
            <Text variant="footnote" color="muted" as="p" className="plw-intro">Everyone votes In, Maybe or Pass. It decides when time is up.</Text>
          </details>
        </fieldset>
        {/* Last: the crews arrive after the form is up, and must not push what is being read (M9-11). */}
        {crews.length ? (
          <div>
            <label className="plw-label t-overline" htmlFor="plan-crew">Crew (optional)</label>
            <select id="plan-crew" className="plw-select t-body-lg" value={crewId} onChange={(e) => setCrewId(e.target.value)}>
              <option value="">No crew: I&apos;ll share a link</option>
              {crews.map((c) => <option key={c.id} value={c.id}>{c.name} ({c.memberCount})</option>)}
            </select>
          </div>
        ) : null}
      </div>
      {error ? <Notice tone="error">{error}</Notice> : null}
      <div className="plw-pad"><ActionButton type="submit" full loading={busy} disabled={startsInPast}>{keep ? "Keep it in this browser" : "Start the plan"}</ActionButton></div>
    </form>
  );
}
