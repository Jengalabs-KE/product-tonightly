"use client";
// The plan's header: the poster (who, what, when, the deadline), the steps, and your own answer.
// "Can't make it" is always visible (design principle 5).
import { useEffect, useState } from "react";
import { comingGuests, comingOf, comingText } from "./lightContract";
import { AvatarStack, Tag, Text } from "@tonightly/ui-web/v2";
import { errorText, useSession } from "../session/SessionProvider";
import { isPast, nightStage, type NightStage } from "../lib/night";
import { Chip, Heading, Icon } from "./kit";
import { closesText, isDecided, isOpen, occasionLabel, planTitle, stageText, stillAhead, windowText, type Plan } from "./words";

type Step = { label: string; state: "done" | "now" | "next" };

/**
 * The steps, each ticked only when it is so: Time once a time is agreed, or the plan is decided. One step is the
 * current one while people vote; once it is decided none is, unless a table is being asked for. "Booked" is left out
 * when there is no place to book, and once the planned end has passed or somebody is there: the plan does not say
 * then if there was a table. A plan that is off has no steps left.
 */
export function planSteps(p: Pick<Plan, "status" | "agreedWindow">, pitches: number, bookable: boolean, over = false): Step[] {
  if (p.status === "cancelled" || p.status === "expired") return [];
  const decided = isDecided(p.status);
  const done: Array<[string, boolean]> = [
    ["Time", decided || !!p.agreedWindow],
    ["Suggest", decided || pitches > 0],
    ["Vote", decided],
    ["Decided", decided],
  ];
  if (p.status !== "happened" && (bookable || !decided || (p.status === "booking" && !over) || p.status === "booked")) done.push(["Booked", p.status === "booked"]);
  // Voting runs beside the time question: with places in, the vote is what is going on.
  const now = decided ? (p.status === "booking" ? 4 : -1) : pitches === 0 ? done.findIndex(([, d]) => !d) : 2;
  return done.map(([label, d], i) => ({ label, state: d ? "done" : i === now ? "now" : "next" }));
}

/** When voting closes, kept right while the page is open. */
function Closes({ at }: { at: string }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(t);
  }, []);
  return <span className="plw-closes"><Icon name="timer" size={14} />{closesText(at, now)}</span>;
}

export function PlanHeader({ plan, pitchCount, offTag, bookable = true, stage = nightStage(plan), onChange }: { plan: Plan; pitchCount: number; offTag?: string | null; bookable?: boolean; stage?: NightStage | null; onChange: () => void }) {
  const { api } = useSession();
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const organiser = plan.members.find((m) => m.role === "organiser");
  const members = plan.members.filter((m) => m.joinApproved);
  const coming = comingOf(plan);
  const guests = comingGuests(coming);
  const invited = members.filter((m) => m.state !== "in" && m.state !== "maybe" && m.state !== "out").length;
  // Once it is past nobody is still coming.
  const people = isPast(stage) ? comingText(coming).replace(" coming", " in") : comingText(coming);
  const counts = `${people}${invited ? ` · ${invited} invited` : ""}`;
  const answered = members.filter((m) => m.answered).length;
  const steps = planSteps(plan, pitchCount, bookable, isPast(stage));
  const open = isOpen(plan.status);

  const setState = async (state: "in" | "maybe" | "out") => {
    setBusy(state);
    setError(null);
    try {
      await api.call("setMyState", { params: { planId: plan.id }, body: { state } });
      onChange();
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(null);
    }
  };

  return (
    <header className="plw-stack">
      <div className="plw-hero">
        <div className="plw-hero-top">
          <Text variant="footnote" color="on-photo-2" as="p">
            {[plan.myRole === "organiser" ? "You're organising" : organiser?.firstName ? `${organiser.firstName} is organising` : null, occasionLabel(plan.occasion)].filter(Boolean).join(" · ")}
          </Text>
          {open && plan.deadline ? <Closes at={plan.deadline} /> : <Tag kind="glass">{(plan.status === "locked" || plan.status === "booking" || plan.status === "booked") && offTag ? offTag : stageText(plan.status, stage)}</Tag>}
        </div>
        <Heading level={1} variant="title-1">{planTitle(plan)}</Heading>
        <Text variant="body" color="on-photo-2" as="p">{windowText(plan)}</Text>
        <div className="plw-hero-people">
          <AvatarStack people={[...members.map((m) => ({ name: m.firstName ?? "Guest", out: m.state === "out" })), ...guests.map((name) => ({ name, out: false }))]} size={30} ring="transparent" label={[people, coming.names.map((n) => n.firstName).join(", ")].filter(Boolean).join(": ")} />
          <Text variant="footnote" color="on-photo">{counts}{open && !plan.agreedWindow ? ` · ${answered} of ${members.length} answered the time` : ""}</Text>
        </div>
      </div>
      {steps.length ? (
        <ol className="plw-steps" aria-label="Plan progress">
          {steps.map((s) => (
            <li key={s.label} className={s.state === "done" ? "plw-done t-footnote" : "t-footnote"} aria-current={s.state === "now" ? "step" : undefined}>
              <span className="plw-step-dot" aria-hidden>{s.state === "done" ? <Icon name="check" size={14} /> : null}</span>
              <span><span className="plw-sr">{s.state === "done" ? "Done: " : s.state === "now" ? "Now: " : "Not yet: "}</span>{s.label}</span>
            </li>
          ))}
        </ol>
      ) : null}
      {stillAhead(plan.status) ? (
        <div className="plw-chips plw-pad" role="group" aria-label="Are you coming?">
          <Chip vote="in" selected={plan.myState === "in"} onClick={() => void setState("in")} disabled={busy === "in"}>I&apos;m in</Chip>
          <Chip vote="maybe" selected={plan.myState === "maybe"} onClick={() => void setState("maybe")} disabled={busy === "maybe"}>Maybe</Chip>
          <Chip vote="pass" selected={plan.myState === "out"} onClick={() => void setState("out")} disabled={busy === "out"}>Can&apos;t make it</Chip>
        </div>
      ) : null}
      {plan.myState === "out" ? <Text variant="footnote" color="2" as="p" className="plw-pad">You said you can&apos;t make it.{open ? " Your pitches and votes don't count." : ""} You can change your mind here.</Text> : null}
      {error ? <p className="plw-err t-label plw-pad" role="alert">{error}</p> : null}
    </header>
  );
}
