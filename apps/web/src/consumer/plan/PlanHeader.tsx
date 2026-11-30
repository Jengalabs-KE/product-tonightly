"use client";
// The plan's header: night gradient, who and when, the deadline, the steps, and your own answer.
// "Can't make it" is always visible (design principle 5).
import { useState } from "react";
import { AvatarStack, Badge, Button, Countdown, Text } from "@tonightly/ui-web";
import { errorText, useSession } from "../session/SessionProvider";
import { isOpen, occasionLabel, planTitle, STATUS_TEXT, windowText, type Plan } from "./words";

const STEPS = ["Time", "Suggest", "Vote", "Decided", "Booked"] as const;

function stepIndex(p: Plan, pitches: number): number {
  if (p.status === "booked" || p.status === "happened") return 4;
  if (p.status === "locked" || p.status === "booking") return 3;
  if (p.status === "voting") return 2;
  if (pitches > 0) return 2;
  return p.agreedWindow ? 1 : 0;
}

export function PlanHeader({ plan, pitchCount, onChange }: { plan: Plan; pitchCount: number; onChange: () => void }) {
  const { api } = useSession();
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const organiser = plan.members.find((m) => m.role === "organiser");
  const members = plan.members.filter((m) => m.joinApproved);
  const coming = members.filter((m) => m.state !== "out");
  const answered = members.filter((m) => m.answered).length;
  const step = stepIndex(plan, pitchCount);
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
    <header className="c-plan-head">
      <div className="c-row-between" style={{ alignItems: "flex-start" }}>
        <div>
          <Text variant="caption" color="inherit" as="p" className="tn-c-muted">
            {plan.myRole === "organiser" ? "You're organising" : `${organiser?.firstName ?? "Someone"} is organising`} · {occasionLabel(plan.occasion)}
          </Text>
          <Text variant="title-1" color="inherit" as="h1" style={{ marginTop: 2 }}>{planTitle(plan)}</Text>
          <Text variant="body" color="inherit" as="p" style={{ marginTop: 4 }}>{windowText(plan)}</Text>
        </div>
        {open && plan.deadline ? <Countdown to={Date.parse(plan.deadline)} prefix="Votes close in" /> : <Badge tone="glass">{STATUS_TEXT[plan.status]}</Badge>}
      </div>
      <div className="c-row-between" style={{ marginTop: "1rem" }}>
        <span className="c-wrap-row">
          <span style={{ ["--surface" as string]: "#2A2140" }}>
            <AvatarStack people={members.map((m) => ({ name: m.firstName ?? "Guest", away: m.state === "out" }))} size={30} label={`${coming.length} coming: ${coming.map((m) => m.firstName ?? "Guest").join(", ")}`} />
          </span>
          <Text variant="caption" color="inherit">{coming.length} coming{open && !plan.agreedWindow ? ` · ${answered} of ${members.length} answered the time` : ""}</Text>
        </span>
      </div>
      <ol className="c-steps" aria-label="Plan progress">
        {STEPS.map((s, i) => (
          <li key={s} className={i < step ? "c-done" : undefined} aria-current={i === step ? "step" : undefined}>
            <span className="tn-sr">{i < step ? "Done: " : i === step ? "Now: " : "Next: "}</span>{s}
          </li>
        ))}
      </ol>
      {open || plan.status === "locked" ? (
        <div className="c-wrap-row" style={{ marginTop: "1rem" }} role="group" aria-label="Are you coming?">
          <Button size="sm" variant={plan.myState === "in" ? "white" : "dark"} onClick={() => setState("in")} loading={busy === "in"} aria-pressed={plan.myState === "in"}>I&apos;m in</Button>
          <Button size="sm" variant={plan.myState === "maybe" ? "white" : "dark"} onClick={() => setState("maybe")} loading={busy === "maybe"} aria-pressed={plan.myState === "maybe"}>Maybe</Button>
          <Button size="sm" variant={plan.myState === "out" ? "white" : "dark"} icon="calendar-x" iconWeight="regular" onClick={() => setState("out")} loading={busy === "out"} aria-pressed={plan.myState === "out"}>Can&apos;t make it</Button>
        </div>
      ) : null}
      {plan.myState === "out" ? <Text variant="caption" color="inherit" as="p" style={{ marginTop: 8 }}>You said you can&apos;t make it. Your pitches and votes don&apos;t count. You can change your mind here.</Text> : null}
      {error ? <p className="c-error" role="alert" style={{ color: "#FFB3BA", marginTop: 8 }}>{error}</p> : null}
    </header>
  );
}
