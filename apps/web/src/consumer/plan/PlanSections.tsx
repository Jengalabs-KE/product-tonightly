"use client";
// Invite, time answers and private needs on the plan home (screens 22, 24, 25).
// Each part may be given `initial` state: tests and the screenshot script use it to draw a state
// without the API. The pages never pass it.
import { useEffect, useRef, useState } from "react";
import type { ResponseOf } from "@tonightly/contracts";
import { Button, GroupedList, Text } from "@tonightly/ui-web/v2";
import { useSiteUrl } from "../lib/useSiteUrl";
import { clock, dayLabel } from "../lib/format";
import { wallToIso } from "../lib/time";
import { errorText, useSession } from "../session/SessionProvider";
import { Fold } from "./Fold";
import { ActionButton, Card, Chip, ChipRow, LinkButton, Notice, TextField, TimeRangeSlider } from "./kit";
import { organiserAlone, planLinkPath, planTitle, windowText, type Plan } from "./words";

// Me and Privacy import `Card` from this file. They are outside /plans and still on the old kit,
// so the card they get is the old one, exactly as it was. Plan files take their card from ./kit.
export { OldCard as Card } from "./kit";

// ---------- invite ----------

/** Free WhatsApp share: opens WhatsApp with the words ready and no number, so the person picks the chat. */
export const waShareUrl = (text: string) => `https://wa.me/?text=${encodeURIComponent(text)}`;

/** Votes can still come in: people are answering the time or voting on spots. Not a draft, not decided. */
export const voteIsOpen = (status: Plan["status"]): boolean => status === "gathering" || status === "voting";

/** A nudge for friends who have not voted. Names no one and holds no number; nothing is sent by the app. */
export function voteReminderMessage(title: string, url: string): string {
  return `Quick reminder: we still need your vote for ${title}. It takes a minute: ${url}`;
}

/** `main`: sharing is the one filled button of the page (the organiser, until votes are in). */
export function Invite({ plan, main }: { plan: Plan; main?: boolean }) {
  const [copied, setCopied] = useState(false);
  const site = useSiteUrl();
  if (!plan.linkCode || !plan.settings.anyoneWithLink) {
    return (
      <Card id="invite" title="Invite your crew">
        <Text variant="body" color="2" as="p">The share link is off for this plan, so only people you invite from the app can join.</Text>
      </Card>
    );
  }
  const url = `${site}${planLinkPath(plan.linkCode)}`;
  // Simply decide: friends pick (or answer, with one place). They add no places and cast no vote.
  const ask = plan.loop?.mode !== "simple" ? "Pitch a spot and vote" : plan.loop.shape === "pick_place" ? "Pick the place that works for you" : "Say if you're in";
  const message = `${planTitle(plan)}, ${windowText(plan)}. ${ask}: ${url}`;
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
      <div className="plw-stack">
        <LinkButton href={waShareUrl(message)} kind={main ? "filled" : "tinted"} icon="export" full external>Share on WhatsApp</LinkButton>
        <div className="plw-share">
          <code aria-label="Plan link">{url}</code>
          <Button kind="tinted" size="sm" onClick={() => void copy()}>{copied ? "Copied" : "Copy link"}</Button>
        </div>
        {/* Nobody to remind while it is just you. */}
        {voteIsOpen(plan.status) && !organiserAlone(plan) ? <div><LinkButton href={waShareUrl(voteReminderMessage(planTitle(plan), url))} kind="plain" external>Remind them to vote</LinkButton></div> : null}
        {plan.keycode ? <Text variant="footnote" color="muted" as="p">Or say the code out loud: <span className="c-keycode">{plan.keycode}</span></Text> : null}
        {plan.settings.approvalNeeded ? <Text variant="footnote" color="muted" as="p">{plan.myRole === "organiser" ? "You approve each person who joins by the link." : "The organiser approves each person who joins by the link."}</Text> : null}
      </div>
    </Card>
  );
}

// ---------- time ----------

type AvailabilityList = ResponseOf<"listAvailability">;
type TimeChoice = "works" | "other_time" | "cant";
export type TimeAnswerInitial = { list?: AvailabilityList; answer?: TimeChoice };

function minutesOf(iso: string, planDate: string): number {
  const base = Date.parse(wallToIso(planDate, 0));
  return Math.round((Date.parse(iso) - base) / 60000);
}

export function TimeAnswer({ plan, meId, tick, onChange, initial }: { plan: Plan; meId: string; tick: number; onChange: () => void; initial?: TimeAnswerInitial }) {
  const { api } = useSession();
  const [list, setList] = useState<AvailabilityList | null>(initial?.list ?? null);
  const [answer, setAnswer] = useState<TimeChoice | null>(initial?.answer ?? null);
  const date = plan.planDate ?? "";
  const pw = plan.proposedWindow;
  const [range, setRange] = useState<[number, number]>(() => (pw && date ? [minutesOf(pw.start, date), minutesOf(pw.end, date)] : [19 * 60, 22 * 60]));
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  // An answer being edited here is not overwritten by the 15-second refresh.
  const dirty = useRef(false);
  // Once answered it is one line. "Change" opens the question again.
  const [editing, setEditing] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  // The button that was pressed goes away with the change of shape: the keyboard goes on to what took its place.
  const moveTo = useRef<string | null>(null);
  useEffect(() => {
    if (!moveTo.current) return;
    const to = box.current?.querySelector<HTMLElement>(moveTo.current);
    if (!to) return;
    moveTo.current = null;
    if (document.activeElement === document.body) to.focus();
  });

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

  const save = async (a: TimeChoice) => {
    setBusy(a);
    setError(null);
    try {
      await api.call("putAvailability", {
        params: { planId: plan.id },
        body: a === "other_time" ? { answer: a, ranges: [{ start: wallToIso(date, range[0]), end: wallToIso(date, range[1]) }] } : { answer: a },
      });
      setAnswer(a);
      dirty.current = false;
      moveTo.current = "[data-change]";
      setEditing(false);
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
  const agreed = plan.agreedWindow ? <Notice tone="success">Time agreed: {windowText({ planDate: plan.planDate, proposedWindow: plan.agreedWindow })}</Notice> : null;
  const options = organiser && !plan.agreedWindow && list?.options.length ? (
    <GroupedList inset={16}>
      {list.options.slice(0, 3).map((o) => (
        <div key={o.range.start + o.range.end} className="li plw-wrap">
          <span className="grow t-label">{clock(o.range.start)} – {clock(o.range.end)} · {o.available.length} can make it</span>
          <ActionButton kind="tinted" size="sm" onClick={() => void confirm(o.range)} loading={busy === "confirm"}>Confirm this time</ActionButton>
        </div>
      ))}
    </GroupedList>
  ) : null;
  const failed = error ? <p className="plw-err t-label" role="alert">{error}</p> : null;
  // Answered before, and what was said is still on its way: the line has its place already.
  const known = answer ?? (!list && plan.members.some((m) => m.userId === meId && m.answered) ? "read" : null);
  if (known && !editing) {
    const said = { works: "You said the time works", other_time: `You said ${clock(wallToIso(date, range[0]))} – ${clock(wallToIso(date, range[1]))} works`, cant: "You said you can't do that day", read: "You answered the time" }[known];
    return (
      <section className="plw-card plw-stack" aria-labelledby="time-h" ref={box}>
        <h2 id="time-h" className="plw-sr">Does the time work?</h2>
        <div className="plw-between">
          <span className="t-body plw-grow">{said}</span>
          <button type="button" data-change className="btn plain" aria-label="Change your answer about the time" onClick={() => { moveTo.current = ".plw-chip"; setEditing(true); }}><span className="t-label">Change</span></button>
        </div>
        {agreed}
        {options}
        {failed}
      </section>
    );
  }
  return (
    <div ref={box} className="plw-contents">
    <Card id="time" title="Does the time work?" note={pw ? `Proposed: ${windowText({ planDate: plan.planDate, proposedWindow: pw })}` : undefined}>
      <div className="plw-stack">
        {agreed}
        <ChipRow label="Your answer">
          <Chip selected={answer === "works"} onClick={() => void save("works")} icon="check" disabled={!!busy}>Works for me</Chip>
          <Chip selected={answer === "other_time"} onClick={() => { dirty.current = true; setEditing(true); setAnswer("other_time"); }} icon="hourglass-medium" disabled={!!busy}>Different time</Chip>
          <Chip selected={answer === "cant"} onClick={() => void save("cant")} icon="x" disabled={!!busy}>Can&apos;t do that day</Chip>
        </ChipRow>
        {answer === "other_time" && date ? (
          <div className="plw-stack">
            <TimeRangeSlider min={6 * 60} max={26 * 60} step={15} value={range} onChange={(v) => { dirty.current = true; setRange(v); }} label="When works for you" />
            <div><ActionButton kind="tinted" size="sm" onClick={() => void save("other_time")} loading={busy === "other_time"}>Save my time</ActionButton></div>
          </div>
        ) : null}
        {list && list.answers.length ? (
          <Text variant="footnote" color="muted" as="p">
            {list.answers.filter((a) => plan.members.some((m) => m.userId === a.userId && m.joinApproved)).length} of {plan.members.filter((m) => m.joinApproved).length} answered.
            {best ? ` Best so far: ${dayLabel(best.range.start)}, ${clock(best.range.start)} – ${clock(best.range.end)} (${best.available.length} can make it).` : ""}
          </Text>
        ) : null}
        {options}
        {failed}
      </div>
    </Card>
    </div>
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

export type PrivateNeedsInitial = { budget?: string; tags?: string[]; saved?: "none" | "saved" };

export function PrivateNeeds({ plan, initial }: { plan: Plan; initial?: PrivateNeedsInitial }) {
  const { api } = useSession();
  const [budget, setBudget] = useState(initial?.budget ?? "");
  const [tags, setTags] = useState<string[]>(initial?.tags ?? []);
  const [saved, setSaved] = useState<"none" | "saved" | "loading">(initial?.saved ?? "loading");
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
    <Fold id="needs" title="Your private needs" note={saved === "saved" ? "Saved. Only you see these" : "Only you see these"} open={!!initial?.tags || !!initial?.budget}>
      <Text variant="footnote" color="muted" as="p" className="plw-gap-below">Your budget and no-gos. Only you see this. The crew sees “fits everyone” or a shorter list, never your answer.</Text>
      <form className="plw-stack" onSubmit={(e) => { e.preventDefault(); void save(); }}>
        <TextField label="Most I want to spend a head (KSh)" inputMode="numeric" placeholder="e.g. 2,500" value={budget} onChange={(e) => setBudget(e.target.value.replace(/[^0-9, ]/g, ""))} maxLength={9} error={bad ? "Enter an amount in shillings." : undefined} />
        <fieldset className="plw-fieldset">
          <legend className="plw-label t-overline">Not tonight</legend>
          <ChipRow label="Not tonight">
            {NOT_TONIGHT.map((n) => <Chip key={n.tag} selected={tags.includes(n.tag)} onClick={() => toggle(n.tag)}>{n.label}</Chip>)}
          </ChipRow>
        </fieldset>
        <div className="plw-row">
          <ActionButton type="submit" kind="tinted" loading={busy} disabled={bad}>{saved === "saved" ? "Update" : "Save privately"}</ActionButton>
          {saved === "saved" ? <Button kind="plain" onClick={() => void clear()} disabled={busy}>Clear</Button> : null}
          {saved === "saved" ? <Text variant="footnote" className="plw-ok">Saved. Only you can see it.</Text> : null}
        </div>
        {error ? <p className="plw-err t-label" role="alert">{error}</p> : null}
      </form>
    </Fold>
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
      <GroupedList inset={16}>
        {waiting.map((m) => (
          <div key={m.userId} className="li plw-wrap">
            <span className="grow t-label">{m.firstName ?? "Guest"}</span>
            <span className="plw-row">
              <ActionButton kind="tinted" size="sm" onClick={() => void act(m.userId, true)} loading={busy === m.userId}>Let them in</ActionButton>
              <Button kind="plain" onClick={() => void act(m.userId, false)} disabled={!!busy}>Not this time</Button>
            </span>
          </div>
        ))}
      </GroupedList>
      {error ? <p className="plw-err t-label plw-gap-top" role="alert">{error}</p> : null}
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

type DeadlineMsg = { tone: "success" | "error"; text: string };

export function DeadlineControl({ plan, onChange, initial }: { plan: Plan; onChange: () => void; initial?: { msg?: DeadlineMsg } }) {
  const { api } = useSession();
  const [choice, setChoice] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<DeadlineMsg | null>(initial?.msg ?? null);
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
      <form className="plw-formrow" onSubmit={(e) => { e.preventDefault(); void save(); }}>
        <div>
          <label className="plw-sr" htmlFor="deadline-choice">New deadline</label>
          <select id="deadline-choice" className="plw-select t-body-lg" value={choice} onChange={(e) => setChoice(e.target.value)}>
            <option value="">Change it to…</option>
            {choices.map((c) => <option key={c.label} value={c.label}>{c.text}</option>)}
          </select>
        </div>
        <ActionButton type="submit" kind="tinted" loading={busy} disabled={!choice}>Change</ActionButton>
      </form>
      {msg ? <div className="plw-gap-top"><Notice tone={msg.tone}>{msg.text}</Notice></div> : null}
    </Card>
  );
}

// ---------- most people and the line (T36; prototype v3 `waitlist`) ----------

const ORDINAL = ["First", "Second", "Third", "Fourth", "Fifth"];
/** "First in line", "Second in line", then "6th in line". */
export const lineWords = (position: number): string => `${ORDINAL[position - 1] ?? `${position}th`} in line`;
/** "8 of 8 going · 2 waiting", or "5 going" without a limit. */
export function seatsLine(seats: NonNullable<Plan["seats"]>): string {
  const going = seats.limit !== null ? `${seats.going} of ${seats.limit} going` : `${seats.going} going`;
  return seats.waiting > 0 ? `${going} · ${seats.waiting} waiting` : going;
}

export type SeatsInitial = { msg?: DeadlineMsg; draft?: string };

/**
 * The organiser sets "Most people" (part "limit", in Plan settings) and sees the line; anyone waiting sees their
 * place, and takes a seat offered to them or leaves the line. Others see the counts only.
 */
/** `main`: a seat that is kept is the one filled button of the page. */
export function Seats({ plan, part, main = true, onChange, initial }: { plan: Plan; part: "line" | "limit"; main?: boolean; onChange: () => void; initial?: SeatsInitial }) {
  const { api } = useSession();
  const [draft, setDraft] = useState(initial?.draft ?? "");
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<DeadlineMsg | null>(initial?.msg ?? null);
  const organiser = plan.myRole === "organiser";
  const seats = plan.seats ?? null;
  const live = !["cancelled", "expired", "happened"].includes(plan.status);
  if (!live || (part === "line" ? !seats : !organiser)) return null;

  const run = async (key: string, fn: () => Promise<unknown>, done?: string) => {
    setBusy(key);
    setMsg(null);
    try {
      await fn();
      if (done) setMsg({ tone: "success", text: done });
      onChange();
    } catch (e) {
      setMsg({ tone: "error", text: errorText(e) });
    } finally {
      setBusy(null);
    }
  };
  const setLimit = (limit: number | null) =>
    run("limit", () => api.call("updatePlan", { params: { planId: plan.id }, body: { seatLimit: limit } }),
      limit === null ? "No limit now. Anyone in line is offered a seat." : `Most people: ${limit}.`);
  const parsed = Number.parseInt(draft, 10);
  const draftOk = Number.isInteger(parsed) && parsed >= 1 && parsed <= 40;
  const you = seats?.you ?? null;

  return (
    <Card id={part === "line" ? "seats" : "seat-limit-box"} title={part === "line" ? "Who has a seat" : "Most people"} note={seats ? seatsLine(seats) : "No limit. Set one for a big table or a ticketed night."}>
      {part === "line" && you ? (
        you.offerUntil ? (
          <div className="plw-gap-top">
            <Notice tone="success">A seat came free. It&apos;s yours until {clock(you.offerUntil)}.</Notice>
            <div className="plw-row plw-gap-top">
              <ActionButton kind={main ? "filled" : "tinted"} onClick={() => void run("take", () => api.call("takePlanSeat", { params: { planId: plan.id } }), "You're going.")} loading={busy === "take"}>Take the seat</ActionButton>
              <Button kind="plain" onClick={() => void run("leave", () => api.call("leavePlanLine", { params: { planId: plan.id } }))} disabled={!!busy}>Not this time</Button>
            </div>
          </div>
        ) : (
          <div className="plw-gap-top">
            <Text variant="body" as="p">You&apos;re {lineWords(you.position).toLowerCase()}. If someone can&apos;t go, the first in line moves up and is told.</Text>
            <div className="plw-row plw-gap-top">
              <Button kind="plain" onClick={() => void run("leave", () => api.call("leavePlanLine", { params: { planId: plan.id } }))} disabled={!!busy}>Leave the line</Button>
            </div>
          </div>
        )
      ) : null}
      {part === "line" && organiser && seats?.line && seats.line.length > 0 ? (
        <>
        <Text variant="footnote" color="muted" as="p" className="plw-gap-top">Waiting in line · {seats.line.length}</Text>
        <GroupedList inset={16}>
          {seats.line.map((l) => (
            <div key={`${l.kind}:${l.id}`} className="li plw-wrap">
              <span className="grow t-label">{l.firstName ?? "Guest"}</span>
              <span className="t-label">{l.offerUntil ? `Seat offered until ${clock(l.offerUntil)}` : lineWords(l.position)}</span>
            </div>
          ))}
        </GroupedList>
        </>
      ) : null}
      {part === "line" && organiser && seats?.limit != null && seats.waiting > 0 && seats.limit + seats.waiting <= 40 ? (
        <div><Button kind="plain" onClick={() => void setLimit(seats.limit! + seats.waiting)} disabled={!!busy}>{`Raise the limit to ${seats.limit + seats.waiting}`}</Button></div>
      ) : null}
      {part === "limit" ? (
        <form className="plw-formrow plw-gap-top" onSubmit={(e) => { e.preventDefault(); if (draftOk) void setLimit(parsed); }}>
          <TextField id="seat-limit" label="Most people" hideLabel inputMode="numeric" value={draft}
            onChange={(e) => setDraft(e.target.value.replace(/\D/g, "").slice(0, 2))}
            placeholder={seats?.limit != null ? String(seats.limit) : "8"} />
          <ActionButton type="submit" kind="tinted" loading={busy === "limit"} disabled={!draftOk}>{seats?.limit != null ? "Change" : "Set"}</ActionButton>
          {seats?.limit != null ? <Button kind="plain" onClick={() => void setLimit(null)} disabled={!!busy}>No limit</Button> : null}
        </form>
      ) : null}
      {part === "limit" && seats?.limit != null ? (
        <Text variant="footnote" color="muted" as="p" className="plw-gap-top">If someone can&apos;t go, the first in line is offered the seat and has up to 2 hours to take it.</Text>
      ) : null}
      {msg ? <div className="plw-gap-top"><Notice tone={msg.tone}>{msg.text}</Notice></div> : null}
    </Card>
  );
}

// ---------- hide votes until the vote closes (T39) ----------

/** The organiser's switch. While on and the vote is open, members and guests see no counts. */
export function HideVotes({ plan, onChange }: { plan: Plan; onChange: () => void }) {
  const { api } = useSession();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (plan.myRole !== "organiser" || !(voteIsOpen(plan.status) || plan.status === "draft")) return null;
  const on = plan.settings.hideVotes === true;
  const flip = async () => {
    setBusy(true);
    setError(null);
    try {
      await api.call("updatePlan", { params: { planId: plan.id }, body: { settings: { hideVotes: !on } } });
      onChange();
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Card id="hide-votes" title="Hide votes until the vote closes" note={on ? "On: the crew sees no counts until the vote closes. You see them once you've voted." : "Off: people see the counts once they've voted."}>
      <div className="plw-row plw-gap-top">
        <label className="plw-row">
          <input type="checkbox" role="switch" aria-label="Hide votes" aria-checked={on} checked={on} disabled={busy} onChange={() => void flip()} />
          <span className="t-label">Hide votes</span>
        </label>
      </div>
      {error ? <p className="plw-err t-label plw-gap-top" role="alert">{error}</p> : null}
    </Card>
  );
}
