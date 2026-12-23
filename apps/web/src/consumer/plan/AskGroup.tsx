"use client";
// "Ask the group" (plan/25): one place, a day and a time, then a link to send. No list and no vote.
// Coming from a place or event page the place is chosen; from New plan it is searched for here.
import { useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { ApiCallError, type ResponseOf } from "@tonightly/contracts";
import { GroupedList, Text } from "@tonightly/ui-web/v2";
import { cityParts, clock, dayLabel, joinMeta, kindLabel } from "../lib/format";
import { cityDate, wallToIso } from "../lib/time";
import { errorText, useSession } from "../session/SessionProvider";
import { ActionButton, Chip, ChipRow, Heading, Notice, TextField, Toggle } from "./kit";

export type AskTarget = { kind: "place" | "event"; id: string; name: string; startsAt: string | null; days: boolean; calledOff?: boolean };
type Hit = ResponseOf<"searchPlaces">["places"][number];
type Day = "today" | "tomorrow" | "other";

/** `initial` starts the form without the API (tests); pages never pass it. */
export function AskGroup({ initial }: { initial?: { target?: AskTarget; hits?: Hit[] } } = {}) {
  const { api } = useSession();
  const router = useRouter();
  const sp = useSearchParams();
  const placeId = sp.get("placeId");
  const eventId = placeId ? null : sp.get("eventId");
  const now = useMemo(() => new Date(), []);
  const lateNow = cityParts(now).hh >= 19;

  const [target, setTarget] = useState<AskTarget | null>(initial?.target ?? null);
  const [missing, setMissing] = useState(false);
  const [q, setQ] = useState("");
  const [hits, setHits] = useState<Hit[] | null>(initial?.hits ?? null);
  const [day, setDay] = useState<Day>(lateNow ? "tomorrow" : "today");
  const [otherDate, setOtherDate] = useState(cityDate(now, 2));
  const [time, setTime] = useState("19:00");
  const [showName, setShowName] = useState(false);
  const [busy, setBusy] = useState<"search" | "make" | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let gone = false;
    const failed = (e: unknown) => {
      if (gone) return;
      if (e instanceof ApiCallError && (e.status === 404 || e.status === 400)) setMissing(true);
      else setError(errorText(e));
    };
    if (placeId)
      api.call("getPlace", { params: { placeId } }).then((r) => !gone && setTarget({ kind: "place", id: r.place.id, name: r.place.name, startsAt: null, days: false }), failed);
    if (eventId)
      api.call("getEvent", { params: { eventId } }).then((r) => {
        if (gone) return;
        const { id, title, startsAt, endsAt, status } = r.event;
        // An event that runs for days (over 18 hours) needs a day and a time, as the API asks.
        setTarget({ kind: "event", id, name: title, startsAt, days: !!endsAt && Date.parse(endsAt) - Date.parse(startsAt) > 18 * 3600_000, calledOff: status === "cancelled" });
      }, failed);
    return () => { gone = true; };
  }, [api, placeId, eventId]);

  const picksTime = target !== null && (target.kind === "place" || target.days);
  const date = day === "today" ? cityDate(now) : day === "tomorrow" ? cityDate(now, 1) : otherDate;
  const [hh, mm] = time.split(":").map(Number);
  const passed = picksTime && !!date && !!time && Date.parse(wallToIso(date, (hh ?? 0) * 60 + (mm ?? 0))) < now.getTime();

  const search = async () => {
    if (q.trim().length < 2) return;
    setBusy("search");
    setError(null);
    try {
      const r = await api.call("searchPlaces", { query: { q: q.trim(), limit: 12 } });
      setHits(r.places.filter((p) => p.status === "open" || p.status === "unverified"));
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(null);
    }
  };
  const make = async () => {
    if (!target) return;
    setBusy("make");
    setError(null);
    try {
      const { plan } = await api.call("createIDecide", {
        body: { ...(target.kind === "place" ? { placeId: target.id } : { eventId: target.id }), ...(picksTime ? { when: { day: date, time } } : {}), showName },
      });
      router.push(`/plans/${plan.id}?send=ask`);
    } catch (e) {
      setError(errorText(e));
      setBusy(null);
    }
  };

  return (
    <div className="plw-page plw-narrow">
      <div className="plw-pad">
        <Heading level={1} variant="large-title">Ask the group</Heading>
        <Text variant="body" color="2" as="p" className="plw-intro">Your friends say yes, no, or suggest something. You decide.</Text>
      </div>
      {missing ? <Notice tone="warning">That one isn&apos;t listed. Look for another place below.</Notice> : null}
      {target?.calledOff ? <Notice tone="warning">This event was called off. Look for a place below.</Notice> : null}
      {(!target && (!(placeId || eventId) || missing)) || target?.calledOff ? (
        <div className="plw-card plw-stack">
          <form className="plw-formrow" role="search" onSubmit={(e) => { e.preventDefault(); void search(); }}>
            <TextField label="Which place?" icon="magnifying-glass" placeholder="Search places by name" value={q} onChange={(e) => setQ(e.target.value)} maxLength={80} />
            <ActionButton type="submit" kind="tinted" loading={busy === "search"} disabled={q.trim().length < 2}>Search</ActionButton>
          </form>
          {hits && !hits.length ? <Text variant="body" color="muted" as="p">Nothing by that name. Try another spelling.</Text> : null}
          {hits?.length ? (
            <GroupedList inset={16}>
              {hits.map((p) => (
                <div key={p.id} className="li plw-wrap">
                  <span className="grow"><span className="t-label plw-block">{p.name}</span><span className="t-footnote c-muted">{joinMeta([kindLabel(p.category, p.subcategory)])}</span></span>
                  <ActionButton kind="tinted" size="sm" aria-label={`Ask about ${p.name}`} onClick={() => { setMissing(false); setTarget({ kind: "place", id: p.id, name: p.name, startsAt: null, days: false }); }}>Pick</ActionButton>
                </div>
              ))}
            </GroupedList>
          ) : null}
        </div>
      ) : null}
      {target && !target.calledOff ? (
        <form className="plw-stack" onSubmit={(e) => { e.preventDefault(); void make(); }}>
          <div className="plw-card plw-stack">
            <div className="plw-between">
              <div className="plw-grow">
                <Heading variant="title-2">{target.name}</Heading>
                {target.startsAt && !target.days ? <Text variant="body" color="2" as="p">{dayLabel(target.startsAt)}, {clock(target.startsAt)}. The event sets the time.</Text> : null}
              </div>
              {target.kind === "place" ? <ActionButton kind="plain" size="sm" onClick={() => { setTarget(null); setHits(null); setMissing(false); if (placeId) router.replace("/plans/ask"); }}>Change</ActionButton> : null}
            </div>
            {picksTime ? (
              <>
                <fieldset className="plw-fieldset">
                  <legend className="plw-label t-overline">Which day?</legend>
                  <ChipRow label="Day">
                    <Chip selected={day === "today"} onClick={() => setDay("today")}>Today</Chip>
                    <Chip selected={day === "tomorrow"} onClick={() => setDay("tomorrow")}>Tomorrow</Chip>
                    <Chip selected={day === "other"} onClick={() => setDay("other")}>Another day</Chip>
                  </ChipRow>
                  {day === "other" ? (
                    <div className="plw-gap-top">
                      <label className="plw-label t-overline" htmlFor="ask-date">Date</label>
                      <input id="ask-date" className="plw-date t-body-lg" type="date" min={cityDate(now)} max={cityDate(now, 89)} value={otherDate} onChange={(e) => setOtherDate(e.target.value)} required />
                    </div>
                  ) : null}
                </fieldset>
                <div>
                  <label className="plw-label t-overline" htmlFor="ask-clock">What time?</label>
                  <input id="ask-clock" className="plw-date t-body-lg" type="time" value={time} onChange={(e) => setTime(e.target.value)} required />
                </div>
              </>
            ) : null}
            <Toggle checked={showName} onChange={setShowName} label="Show my first name on the link" description="Off: the link says that you decide, but not who you are." />
          </div>
          {passed ? <Notice tone="warning">That time has passed. Pick a later one.</Notice> : null}
          {error ? <Notice tone="error">{error}</Notice> : null}
          <div className="plw-pad"><ActionButton type="submit" full loading={busy === "make"} disabled={!!passed || busy !== null || (picksTime && (!date || !time))}>Make the link</ActionButton></div>
        </form>
      ) : error ? <Notice tone="error">{error}</Notice> : null}
    </div>
  );
}
