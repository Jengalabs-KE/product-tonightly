"use client";
// "Your plans" on Home, for signed-in people: live plans first, one action each (design principle 1).
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Section } from "../components/Section";
import { errorText, useSession } from "../session/SessionProvider";
import { formatDeadline } from "./deadline";
// Home is not on the v2 kit yet, so this strip draws with the old kit's parts, through kit.tsx.
import { HomeEmptyState as EmptyState, HomePlanCard as PlanCard } from "./kit";
import { isActive, onTheNight, planHref, planTitle, statusText, windowText, type PlanSummary } from "./words";

export function MyPlansStrip() {
  const { state, api } = useSession();
  const router = useRouter();
  const [plans, setPlans] = useState<PlanSummary[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (state.status !== "signed-in") return;
    let gone = false;
    api.call("listPlans").then(
      (r) => !gone && setPlans(r.plans.filter((p) => isActive(p.status))),
      (e) => !gone && setError(errorText(e)),
    );
    return () => { gone = true; };
  }, [api, state.status]);

  if (state.status !== "signed-in") return null;
  if (error) return null;
  if (!plans) return null;
  return (
    <Section id="my-plans" title="Your plans" icon="users-three" more={{ href: "/plans", label: "All plans" }}>
      {plans.length ? (
        <div className="c-grid-2">
          {/* Tonight's plan is never the one left off. */}
          {[...plans].sort((a, b) => Number(onTheNight(b)) - Number(onTheNight(a))).slice(0, 2).map((p) => (
            <PlanCard
              key={p.id}
              title={planTitle(p)}
              crew={`${p.memberCount} ${p.memberCount === 1 ? "person" : "people"} · ${statusText(p)}`}
              when={p.planDate ? windowText({ planDate: p.planDate, proposedWindow: null }) : "Date to be set"}
              deadline={p.deadline && (p.status === "voting" || p.status === "gathering") ? formatDeadline(p.deadline) ?? undefined : undefined}
              people={[]}
              status={p.myRole === "organiser" ? "You're organising" : "You're in it"}
              actionLabel={p.status === "voting" && !p.iDecide ? "Vote" : onTheNight(p) ? "Open the night" : "Open"}
              onAction={() => router.push(planHref(p))}
            />
          ))}
        </div>
      ) : (
        <div className="c-panel-flat"><EmptyState kind="no-plans" onAction={() => router.push("/plans/new")} /></div>
      )}
    </Section>
  );
}
