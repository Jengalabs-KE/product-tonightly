"use client";
// The plan's header: the poster (who, what, when, the deadline), the steps, and your own answer.
// "Can't make it" is always visible (design principle 5).
import { useState } from "react";
import { comingGuests, comingOf, comingText } from "@tonightly/contracts";
import { AvatarStack, Tag, Text } from "@tonightly/ui-web/v2";
import { errorText, useSession } from "../session/SessionProvider";
import { Chip, Countdown, Heading, Icon } from "./kit";
import { isOpen, occasionLabel, planTitle, STATUS_TEXT, stillAhead, windowText, type Plan } from "./words";

const STEPS = ["Time", "Suggest", "Vote", "Decided", "Booked"] as const;

function stepIndex(p: Plan, pitches: number): number {
  if (p.status === "booked" || p.status === "happened") return 4;
  if (p.status === "locked" || p.status === "booking") return 3;
  if (p.status === "voting") return 2;
  if (pitches > 0) return 2;
  return p.agreedWindow ? 1 : 0;
}

export function PlanHeader({ plan, pitchCount, offTag, onChange }: { plan: Plan; pitchCount: number; offTag?: string | null; onChange: () => void }) {
  const { api } = useSession();
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const organiser = plan.members.find((m) => m.role === "organiser");
  const members = plan.members.filter((m) => m.joinApproved);
  const coming = comingOf(plan);
  const guests = comingGuests(coming);
  const invited = members.filter((m) => m.state !== "in" && m.state !== "maybe" && m.state !== "out").length;
  const counts = `${comingText(coming)}${invited ? ` · ${invited} invited` : ""}`;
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
    <header className="plw-stack">
      <div className="plw-hero">
        <div className="plw-hero-top">
          <div className="plw-grow">
            <Text variant="footnote" color="on-photo-2" as="p">
              {[plan.myRole === "organiser" ? "You're organising" : organiser?.firstName ? `${organiser.firstName} is organising` : null, occasionLabel(plan.occasion)].filter(Boolean).join(" · ")}
            </Text>
            <Heading level={1} variant="title-1">{planTitle(plan)}</Heading>
            <Text variant="body" color="on-photo-2" as="p">{windowText(plan)}</Text>
          </div>
          {open && plan.deadline ? <Countdown to={Date.parse(plan.deadline)} prefix="Votes close in" /> : <Tag kind="glass">{(plan.status === "locked" || plan.status === "booking" || plan.status === "booked") && offTag ? offTag : STATUS_TEXT[plan.status]}</Tag>}
        </div>
        <div className="plw-hero-people">
          <AvatarStack people={[...members.map((m) => ({ name: m.firstName ?? "Guest", out: m.state === "out" })), ...guests.map((name) => ({ name, out: false }))]} size={30} ring="transparent" label={[comingText(coming), coming.names.map((n) => n.firstName).join(", ")].filter(Boolean).join(": ")} />
          <Text variant="footnote" color="on-photo">{counts}{open && !plan.agreedWindow ? ` · ${answered} of ${members.length} answered the time` : ""}</Text>
        </div>
      </div>
      <ol className="plw-steps" aria-label="Plan progress">
        {STEPS.map((s, i) => (
          <li key={s} className={i < step ? "plw-done t-footnote" : "t-footnote"} aria-current={i === step ? "step" : undefined}>
            <span className="plw-step-dot" aria-hidden>{i < step ? <Icon name="check" size={14} /> : null}</span>
            <span><span className="plw-sr">{i < step ? "Done: " : i === step ? "Now: " : "Next: "}</span>{s}</span>
          </li>
        ))}
      </ol>
      {stillAhead(plan.status) ? (
        <div className="plw-chips plw-pad" role="group" aria-label="Are you coming?">
          <Chip selected={plan.myState === "in"} onClick={() => void setState("in")} disabled={busy === "in"}>I&apos;m in</Chip>
          <Chip selected={plan.myState === "maybe"} onClick={() => void setState("maybe")} disabled={busy === "maybe"}>Maybe</Chip>
          <Chip selected={plan.myState === "out"} onClick={() => void setState("out")} disabled={busy === "out"}>Can&apos;t make it</Chip>
        </div>
      ) : null}
      {plan.myState === "out" ? <Text variant="footnote" color="2" as="p" className="plw-pad">You said you can&apos;t make it.{open ? " Your pitches and votes don't count." : ""} You can change your mind here.</Text> : null}
      {error ? <p className="plw-err t-label plw-pad" role="alert">{error}</p> : null}
    </header>
  );
}
