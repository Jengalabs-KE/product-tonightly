"use client";
// Invite, time answers and private needs on the plan home (screens 22, 24, 25).
import { useEffect, useRef, useState } from "react";
import type { ResponseOf } from "@tonightly/contracts";
import { Button, Chip, ChipRow, Notice, Text, TextField, TimeRangeSlider } from "@tonightly/ui-web";
import { ButtonLink } from "../components/links";
import { SITE_URL } from "../lib/config";
import { clock, dayLabel } from "../lib/format";
import { wallToIso } from "../lib/time";
import { errorText, useSession } from "../session/SessionProvider";
import { planLinkPath, planTitle, windowText, type Plan } from "./words";

export function Card({ title, id, children, note }: { title: string; id: string; children: React.ReactNode; note?: string }) {
  return (
    <section className="c-panel-flat" aria-labelledby={`${id}-h`}>
      <Text variant="title-3" as="h2" id={`${id}-h`}>{title}</Text>
      {note ? <Text variant="caption" color="muted" as="p" style={{ marginTop: 2 }}>{note}</Text> : null}
      <div style={{ marginTop: "0.875rem" }}>{children}</div>
    </section>
  );
}

// ---------- invite ----------

export function Invite({ plan }: { plan: Plan }) {
  const [copied, setCopied] = useState(false);
  if (!plan.linkCode || !plan.settings.anyoneWithLink) {
    return (
      <Card id="invite" title="Invite your crew">
        <Text variant="body" color="text-2" as="p">The share link is off for this plan, so only people you invite from the app can join.</Text>
      </Card>
    );
  }
  const url = `${SITE_URL}${planLinkPath(plan.linkCode)}`;
  const message = `${planTitle(plan)}, ${windowText(plan)}. Pitch a spot and vote: ${url}`;
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      setCopied(false);
    }
  };
  return (
    <Card id="invite" title="Invite your crew" note="They vote from the link. No app needed.">
      <div className="c-stack" style={{ gap: "0.75rem" }}>
        <ButtonLink href={`https://wa.me/?text=${encodeURIComponent(message)}`} variant="whatsapp" icon="whatsapp-logo" full external>Share on WhatsApp</ButtonLink>
        <div className="c-share">
          <code aria-label="Plan link">{url}</code>
          <Button size="sm" variant="secondary" icon="link" onClick={copy}>{copied ? "Copied" : "Copy link"}</Button>
        </div>
        {plan.keycode ? <Text variant="caption" color="muted" as="p">Or say the code out loud: <span className="c-keycode" style={{ fontSize: "1.125rem" }}>{plan.keycode}</span></Text> : null}
        {plan.settings.approvalNeeded ? <Text variant="caption" color="muted" as="p">{plan.myRole === "organiser" ? "You approve each person who joins by the link." : "The organiser approves each person who joins by the link."}</Text> : null}
      </div>
    </Card>
  );
}

// ---------- time ----------

type AvailabilityList = ResponseOf<"listAvailability">;

function minutesOf(iso: string, planDate: string): number {
  const base = Date.parse(wallToIso(planDate, 0));
  return Math.round((Date.parse(iso) - base) / 60000);
}

export function TimeAnswer({ plan, meId, tick, onChange }: { plan: Plan; meId: string; tick: number; onChange: () => void }) {
  const { api } = useSession();
  const [list, setList] = useState<AvailabilityList | null>(null);
  const [answer, setAnswer] = useState<"works" | "other_time" | "cant" | null>(null);
  const date = plan.planDate ?? "";
  const pw = plan.proposedWindow;
  const [range, setRange] = useState<[number, number]>(() => (pw && date ? [minutesOf(pw.start, date), minutesOf(pw.end, date)] : [19 * 60, 22 * 60]));
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  // An answer being edited here is not overwritten by the 15-second refresh.
  const dirty = useRef(false);

  const load = () =>
    api.call("listAvailability", { params: { planId: plan.id } }).then((r) => {
      setList(r);
      const mine = r.answers.find((a) => a.userId === meId);
      if (mine && !dirty.current) {
        setAnswer(mine.answer);
        if (mine.answer === "other_time" && mine.ranges[0] && date) setRange([minutesOf(mine.ranges[0].start, date), minutesOf(mine.ranges[0].end, date)]);
      }
    }, () => undefined);
  useEffect(() => { void load(); }, [plan.id, tick]); // eslint-disable-line react-hooks/exhaustive-deps

  const save = async (a: "works" | "other_time" | "cant") => {
    setBusy(a);
    setError(null);
    try {
      await api.call("putAvailability", {
        params: { planId: plan.id },
        body: a === "other_time" ? { answer: a, ranges: [{ start: wallToIso(date, range[0]), end: wallToIso(date, range[1]) }] } : { answer: a },
      });
      setAnswer(a);
      dirty.current = false;
      await load();
      onChange();
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(null);
    }
  };

  const confirm = async (r: { start: string; end: string }) => {
    setBusy("confirm");
    setError(null);
    try {
      await api.call("confirmWindow", { params: { planId: plan.id }, body: r });
      onChange();
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(null);
    }
  };

  const best = list?.options[0];
  const organiser = plan.myRole === "organiser";
  return (
    <Card id="time" title="Does the time work?" note={pw ? `Proposed: ${windowText({ planDate: plan.planDate, proposedWindow: pw })}` : undefined}>
      {plan.agreedWindow ? (
        <Notice tone="success">Time agreed: {windowText({ planDate: plan.planDate, proposedWindow: plan.agreedWindow })}</Notice>
      ) : null}
      <ChipRow label="Your answer">
        <Chip selected={answer === "works"} onClick={() => save("works")} icon="check-circle" disabled={!!busy}>Works for me</Chip>
        <Chip selected={answer === "other_time"} onClick={() => { dirty.current = true; setAnswer("other_time"); }} icon="clock" disabled={!!busy}>Different time</Chip>
        <Chip selected={answer === "cant"} onClick={() => save("cant")} icon="calendar-x" disabled={!!busy}>Can&apos;t do that day</Chip>
      </ChipRow>
      {answer === "other_time" && date ? (
        <div className="c-soft" style={{ marginTop: "0.75rem" }}>
          <TimeRangeSlider min={6 * 60} max={26 * 60} step={15} value={range} onChange={(v) => { dirty.current = true; setRange(v); }} label="When works for you" />
          <Button size="sm" style={{ marginTop: "0.75rem" }} onClick={() => save("other_time")} loading={busy === "other_time"}>Save my time</Button>
        </div>
      ) : null}
      {list && list.answers.length ? (
        <Text variant="caption" color="muted" as="p" style={{ marginTop: "0.75rem" }}>
          {list.answers.filter((a) => plan.members.some((m) => m.userId === a.userId && m.joinApproved)).length} of {plan.members.filter((m) => m.joinApproved).length} answered.
          {best ? ` Best so far: ${dayLabel(best.range.start)}, ${clock(best.range.start)} – ${clock(best.range.end)} (${best.available.length} can make it).` : ""}
        </Text>
      ) : null}
      {organiser && !plan.agreedWindow && list?.options.length ? (
        <div className="c-stack" style={{ marginTop: "0.75rem", gap: "0.5rem" }}>
          {list.options.slice(0, 3).map((o) => (
            <div key={o.range.start + o.range.end} className="c-row-between c-soft" style={{ padding: "0.625rem 0.875rem" }}>
              <Text variant="label" as="span">{clock(o.range.start)} – {clock(o.range.end)} · {o.available.length} can make it</Text>
              <Button size="xs" variant="secondary" onClick={() => confirm(o.range)} loading={busy === "confirm"}>Confirm this time</Button>
            </div>
          ))}
        </div>
      ) : null}
      {error ? <p className="c-error" role="alert">{error}</p> : null}
    </Card>
  );
}

// ---------- private needs ----------

const NOT_TONIGHT: Array<{ tag: string; label: string }> = [
  { tag: "seafood", label: "Seafood" },
  { tag: "steak", label: "Steak" },
  { tag: "party-music", label: "Loud music" },
  { tag: "live-music", label: "Live music" },
  { tag: "late-night", label: "A late one" },
  { tag: "outdoor", label: "Sitting outside" },
  { tag: "rooftop", label: "Rooftops" },
  { tag: "dress-code", label: "A dress code" },
  { tag: "fine-dining", label: "Fine dining" },
];

export function PrivateNeeds({ plan }: { plan: Plan }) {
  const { api } = useSession();
  const [budget, setBudget] = useState("");
  const [tags, setTags] = useState<string[]>([]);
  const [saved, setSaved] = useState<"none" | "saved" | "loading">("loading");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let gone = false;
    api.call("getNeeds", { params: { planId: plan.id } }).then((r) => {
      if (gone) return;
      if (r.needs) {
        setBudget(r.needs.budgetCapMinor ? String(Math.round(r.needs.budgetCapMinor / 100)) : "");
        setTags(r.needs.notTonight);
        setSaved("saved");
      } else setSaved("none");
    }, () => !gone && setSaved("none"));
    return () => { gone = true; };
  }, [api, plan.id]);

  const toggle = (t: string) => setTags((xs) => (xs.includes(t) ? xs.filter((x) => x !== t) : [...xs, t]));
  const digits = budget.replace(/[^0-9]/g, "");
  const cap = digits ? Math.round(Number(digits)) : null;
  const bad = cap !== null && (!Number.isFinite(cap) || cap < 0 || cap > 1_000_000);

  const save = async () => {
    setBusy(true);
    setError(null);
    try {
      await api.call("putNeeds", { params: { planId: plan.id }, body: { budgetCapMinor: cap === null ? null : cap * 100, currency: cap === null ? null : "KES", notTonight: tags } });
      setSaved("saved");
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  };
  const clear = async () => {
    setBusy(true);
    setError(null);
    try {
      await api.call("deleteNeeds", { params: { planId: plan.id } });
      setBudget("");
      setTags([]);
      setSaved("none");
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card id="needs" title="Just for you: budget and no-gos" note="Only you see this. The crew sees “fits everyone” or a shorter list, never your answer.">
      <form className="c-stack" onSubmit={(e) => { e.preventDefault(); void save(); }}>
        <TextField label="Most I want to spend a head (KSh)" inputMode="numeric" placeholder="e.g. 2,500" value={budget} onChange={(e) => setBudget(e.target.value.replace(/[^0-9, ]/g, ""))} maxLength={9} error={bad ? "Enter an amount in shillings." : undefined} />
        <fieldset className="c-fieldset">
          <legend className="c-label">Not tonight</legend>
          <ChipRow label="Not tonight">
            {NOT_TONIGHT.map((n) => <Chip key={n.tag} size="sm" selected={tags.includes(n.tag)} onClick={() => toggle(n.tag)}>{n.label}</Chip>)}
          </ChipRow>
        </fieldset>
        <div className="c-wrap-row">
          <Button type="submit" size="sm" loading={busy} disabled={bad}>{saved === "saved" ? "Update" : "Save privately"}</Button>
          {saved === "saved" ? <Button type="button" size="sm" variant="ghost" onClick={clear} disabled={busy}>Clear</Button> : null}
          {saved === "saved" ? <Text variant="caption" color="success">Saved. Only you can see it.</Text> : null}
        </div>
        {error ? <p className="c-error" role="alert">{error}</p> : null}
      </form>
    </Card>
  );
}

// ---------- people waiting to join (organiser, "Ask me before someone joins") ----------

export function PendingJoins({ plan, onChange }: { plan: Plan; onChange: () => void }) {
  const { api } = useSession();
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const waiting = plan.members.filter((m) => !m.joinApproved);
  if (plan.myRole !== "organiser" || !waiting.length) return null;
  const act = async (userId: string, approve: boolean) => {
    setBusy(userId);
    setError(null);
    try {
      if (approve) await api.call("approveMember", { params: { planId: plan.id, userId } });
      else await api.call("removeMember", { params: { planId: plan.id, userId } });
      onChange();
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(null);
    }
  };
  return (
    <Card id="waiting" title="Waiting to join" note="You asked to approve each person who joins by the link.">
      <ul className="c-stack" style={{ listStyle: "none", padding: 0, margin: 0, gap: "0.5rem" }}>
        {waiting.map((m) => (
          <li key={m.userId} className="c-row-between c-soft" style={{ padding: "0.625rem 0.875rem" }}>
            <Text variant="label" as="span">{m.firstName ?? "Guest"}</Text>
            <span className="c-wrap-row">
              <Button size="xs" onClick={() => act(m.userId, true)} loading={busy === m.userId}>Let them in</Button>
              <Button size="xs" variant="ghost" onClick={() => act(m.userId, false)} disabled={!!busy}>Not this time</Button>
            </span>
          </li>
        ))}
      </ul>
      {error ? <p className="c-error" role="alert">{error}</p> : null}
    </Card>
  );
}

// ---------- deadline (organiser) ----------

/** Choices for when voting closes, relative to the start or to now; only ones still ahead are offered. */
export function deadlineChoices(startIso: string, now = Date.now()): Array<{ label: string; iso: string; text: string }> {
  const start = Date.parse(startIso);
  const opts: Array<[string, number]> = [
    ["In 1 hour", now + 3600_000],
    ["In 3 hours", now + 3 * 3600_000],
    ["6 hours before it starts", start - 6 * 3600_000],
    ["2 hours before it starts", start - 2 * 3600_000],
    ["30 minutes before it starts", start - 30 * 60_000],
  ];
  return opts
    .filter(([, t]) => t > now + 15 * 60_000 && t < start)
    .sort((a, b) => a[1] - b[1])
    .map(([label, t]) => {
      const iso = new Date(Math.floor(t / 60_000) * 60_000).toISOString();
      const sameDay = dayLabel(iso) === dayLabel(new Date(now));
      return { label, iso, text: `${label} (${sameDay ? "" : `${dayLabel(iso).split(" ")[0]} `}${clock(iso)})` };
    });
}

export function DeadlineControl({ plan, onChange }: { plan: Plan; onChange: () => void }) {
  const { api } = useSession();
  const [choice, setChoice] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ tone: "success" | "error"; text: string } | null>(null);
  const start = plan.agreedWindow?.start ?? plan.proposedWindow?.start;
  // During the 30-minute extension the API adds it to any new deadline; leave it alone then.
  if (plan.myRole !== "organiser" || !start || plan.extended) return null;
  const choices = deadlineChoices(start);
  if (!choices.length) return null;
  const save = async () => {
    // The choice is kept by its label; its time is worked out now, as "in 1 hour" moves.
    const picked = deadlineChoices(start).find((c) => c.label === choice);
    if (!picked) return setChoice("");
    setBusy(true);
    setMsg(null);
    try {
      await api.call("updatePlan", { params: { planId: plan.id }, body: { deadline: picked.iso } });
      setMsg({ tone: "success", text: "Voting deadline changed. The crew sees the new time." });
      setChoice("");
      onChange();
    } catch (e) {
      setMsg({ tone: "error", text: errorText(e) });
    } finally {
      setBusy(false);
    }
  };
  return (
    <Card id="deadline" title="When voting closes" note={plan.deadline ? `Closes ${dayLabel(plan.deadline)}, ${clock(plan.deadline)}` : undefined}>
      <form className="c-searchrow" onSubmit={(e) => { e.preventDefault(); void save(); }}>
        <div>
          <label className="tn-sr" htmlFor="deadline-choice">New deadline</label>
          <select id="deadline-choice" className="c-select" value={choice} onChange={(e) => setChoice(e.target.value)}>
            <option value="">Change it to…</option>
            {choices.map((c) => <option key={c.label} value={c.label}>{c.text}</option>)}
          </select>
        </div>
        <Button type="submit" size="sm" style={{ minHeight: 52 }} loading={busy} disabled={!choice}>Change</Button>
      </form>
      {msg ? <div style={{ marginTop: "0.75rem" }}><Notice tone={msg.tone}>{msg.text}</Notice></div> : null}
    </Card>
  );
}
