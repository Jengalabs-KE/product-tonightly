"use client";
/** Opening hours, holidays and one-off days, and "closed for now". */
import { useState } from "react";
import { Button, Freshness, TextField, Toggle, Text } from "@tonightly/ui-web";
import { ago, cityDate, dayText } from "../../_lib/format";
import { DAYS, checkHours, checkSpecialDays, fromEdit, normTime, toEdit, type DayEdit } from "../../_lib/hours";
import type { Listing, SpecialDay } from "../../_lib/types";
import { useUnsaved } from "../../_lib/leave";
import { Check, Section, SourceNote, Status } from "../ui";
import { useSave } from "./useSave";

export function HoursCard({ listing, canEdit }: { listing: Listing; canEdit: boolean }) {
  const [days, setDays] = useState<DayEdit[]>(() => toEdit(listing.fields.hours));
  const [special, setSpecial] = useState<SpecialDay[]>(listing.fields.specialDays);
  const [problems, setProblems] = useState<string[]>([]);
  const { save, confirm, state, busy } = useSave();
  const src = listing.sources.hours;
  const stale = listing.stale.includes("hours");
  const today = cityDate();
  useUnsaved("hours", JSON.stringify([fromEdit(days), [...special].sort((a, b) => a.date.localeCompare(b.date))]) !== JSON.stringify([fromEdit(toEdit(listing.fields.hours)), [...listing.fields.specialDays].sort((a, b) => a.date.localeCompare(b.date))]));

  const set = (i: number, f: (d: DayEdit) => DayEdit) => setDays((ds) => ds.map((d, j) => (j === i ? f(d) : d)));

  async function onSave() {
    const p = [...checkHours(days).map((x) => x.text), ...checkSpecialDays(special, today)];
    setProblems(p);
    if (p.length) return;
    await save({ hours: fromEdit(days), specialDays: special });
  }

  return (
    <Section id="hours" title="Opening hours" tone={stale ? "warn" : undefined}
      aside={src ? <Freshness pill stale={stale}>{src.kind === "venue" ? `Confirmed ${ago(src.at)}` : `From ${src.label}`}</Freshness> : <Freshness pill stale>Not set</Freshness>}
      intro="Nairobi time. A closing time after midnight is fine (6:00pm to 2:00am).">
      <fieldset className="v-fieldset" disabled={!canEdit}>
        <legend className="tn-sr">Weekly hours</legend>
        <div className="v-hours">
          {days.map((d, i) => (
            <div key={d.day} className="v-hours-row">
              <Text variant="label" as="span" className="v-hours-day">{DAYS[d.day]}</Text>
              <Check checked={d.closed} onChange={(v) => set(i, (x) => ({ ...x, closed: v }))}>Closed</Check>
              {!d.closed ? (
                <div className="v-hours-ranges">
                  {d.ranges.map((r, k) => (
                    <div key={k} className="v-hours-range">
                      <TextField label={`${DAYS[d.day]} opens`} hideLabel type="time" step={900} value={r.open} outline
                        onChange={(e) => set(i, (x) => ({ ...x, ranges: x.ranges.map((y, n) => (n === k ? { ...y, open: e.target.value } : y)) }))} />
                      <span className="tn-c-muted" aria-hidden>to</span>
                      <TextField label={`${DAYS[d.day]} closes`} hideLabel type="time" step={900} value={r.close} outline
                        onChange={(e) => set(i, (x) => ({ ...x, ranges: x.ranges.map((y, n) => (n === k ? { ...y, close: e.target.value } : y)) }))} />
                      {d.ranges.length > 1 ? (
                        <Button variant="ghost" size="xs" aria-label={`Remove this ${DAYS[d.day]} time`} onClick={() => set(i, (x) => ({ ...x, ranges: x.ranges.filter((_, n) => n !== k) }))}>Remove</Button>
                      ) : null}
                    </div>
                  ))}
                  {d.ranges.length < 3 ? (
                    <Button variant="ghost" size="xs" icon="plus" onClick={() => set(i, (x) => ({ ...x, ranges: [...x.ranges, { open: "18:00", close: "23:00" }] }))}>
                      Add a time (split day)
                    </Button>
                  ) : null}
                </div>
              ) : null}
            </div>
          ))}
        </div>
        <Button variant="ghost" size="sm" icon="repeat" onClick={() => setDays((ds) => ds.map((d) => ({ ...d, closed: ds[0]!.closed, ranges: ds[0]!.ranges.map((r) => ({ ...r })) })))}>
          Copy Monday to every day
        </Button>

        <div className="v-sub">
          <Text variant="label" as="h3">Holidays and one-off days</Text>
          {special.length === 0 ? <Text variant="caption" color="muted" as="p">None. Add Christmas, Jamhuri Day or a private event.</Text> : null}
          <ul className="v-special">
            {special.map((s, i) => (
              <li key={i} className="v-special-row">
                <TextField label="Date" type="date" min={today} value={s.date} outline onChange={(e) => setSpecial((xs) => xs.map((x, j) => (j === i ? { ...x, date: e.target.value } : x)))} />
                <Check checked={s.ranges.length === 0} onChange={(closed) => setSpecial((xs) => xs.map((x, j) => (j === i ? { ...x, ranges: closed ? [] : ["12:00-22:00"] } : x)))}>Closed all day</Check>
                {s.ranges.length ? (
                  <div className="v-hours-range">
                    <TextField label="Opens" type="time" value={s.ranges[0]!.slice(0, 5)} outline onChange={(e) => { const t = normTime(e.target.value); if (t) setSpecial((xs) => xs.map((x, j) => (j === i ? { ...x, ranges: [`${t}-${x.ranges[0]!.slice(6)}`] } : x))); }} />
                    <TextField label="Closes" type="time" value={s.ranges[0]!.slice(6)} outline onChange={(e) => { const t = normTime(e.target.value); if (t) setSpecial((xs) => xs.map((x, j) => (j === i ? { ...x, ranges: [`${x.ranges[0]!.slice(0, 5)}-${t}`] } : x))); }} />
                  </div>
                ) : null}
                <TextField label="Note (optional)" maxLength={80} placeholder="Christmas Day" value={s.note ?? ""} outline onChange={(e) => setSpecial((xs) => xs.map((x, j) => (j === i ? { ...x, note: e.target.value || null } : x)))} />
                <Button variant="ghost" size="xs" onClick={() => setSpecial((xs) => xs.filter((_, j) => j !== i))} aria-label={`Remove ${s.date ? dayText(s.date) : "this day"}`}>Remove</Button>
              </li>
            ))}
          </ul>
          <Button variant="secondary" size="sm" icon="plus" onClick={() => setSpecial((xs) => [...xs, { date: today, ranges: [], note: null }])}>Add a day</Button>
        </div>

        {problems.length ? (
          <ul className="v-problems" role="alert">{problems.map((p) => <li key={p} className="tn-t-caption tn-c-error">{p}</li>)}</ul>
        ) : null}
        <div className="v-save">
          <SourceNote source={src} />
          <span className="tn-grow" />
          {src && listing.fields.hours ? <Button variant="ghost" size="sm" disabled={busy} onClick={() => void confirm(["hours"])}>Still right</Button> : null}
          <Button size="sm" loading={busy} onClick={() => void onSave()}>Save hours</Button>
        </div>
        <Status state={state} />
      </fieldset>
    </Section>
  );
}

/** Open or closed for now (refurbishment, a family event). Closed for good is a request (Help). */
export function OpenStatusCard({ listing, canEdit }: { listing: Listing; canEdit: boolean }) {
  const [closed, setClosed] = useState(listing.fields.status === "closed_temporarily");
  const [until, setUntil] = useState(listing.fields.reopensOn ?? "");
  const { save, state, busy } = useSave();
  const today = cityDate();
  const changed = closed !== (listing.fields.status === "closed_temporarily") || (closed && until !== (listing.fields.reopensOn ?? ""));
  useUnsaved("status", changed);
  const readOnlyStatus = listing.fields.status !== "open" && listing.fields.status !== "closed_temporarily";
  if (readOnlyStatus) {
    const said = { opening_soon: "Opening soon", closed_permanently: "Closed for good", unverified: "Not checked yet" }[listing.fields.status as "opening_soon" | "closed_permanently" | "unverified"];
    return (
      <Section title="Open or closed for now" intro={`Guests see this place as "${said}". To change that, send us a request (Help).`}>
        <p className="v-note">{said}</p>
      </Section>
    );
  }
  return (
    <Section title="Open or closed for now" intro="Closed for a while? Guests see it at once, and Tilly stops suggesting you until you open again.">
      <fieldset className="v-fieldset" disabled={!canEdit}>
        <legend className="tn-sr">Open status</legend>
        <Toggle checked={closed} onChange={setClosed} label="Closed for now" description={closed ? "Shown as \"Closed for now\" on your page." : "You're shown as open in your hours."} disabled={!canEdit} />
        {closed ? <TextField label="Opening again on (optional)" type="date" min={today} value={until} outline onChange={(e) => setUntil(e.target.value)} /> : null}
        <div className="v-save">
          <span className="tn-grow" />
          <Button size="sm" loading={busy} disabled={!changed} onClick={() => void save(closed ? { status: "closed_temporarily", reopensOn: until || null } : { status: "open", reopensOn: null })}>Save</Button>
        </div>
        <Status state={state} />
      </fieldset>
    </Section>
  );
}
