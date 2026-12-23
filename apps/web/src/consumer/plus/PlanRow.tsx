"use client";
// The plan row in Me, in its own file so that page loads this row and not the Plus screens (Plus.tsx).
import Link from "next/link";
import { Text } from "@tonightly/ui-web";

export const plusHref = { compare: "/plus", upgrade: "/plus/upgrade", notOpen: "/plus/not-open", plan: "/me/plan" };

export const LINK = { minHeight: 44, display: "inline-flex", alignItems: "center" } as const;

/** The plan row in Me. Plus is offered here, at a limit and on the comparison only. */
export function PlanRow() {
  return (
    <section className="c-panel-flat c-row-between" aria-labelledby="plan-row-h">
      <span>
        <Text variant="label" as="h2" id="plan-row-h">Plansy plan</Text>
        <Text variant="caption" color="muted" as="span">Free</Text>
      </span>
      <Link href={plusHref.plan} className="tn-t-label" style={LINK} data-testid="open-plansy-plan">See your plan</Link>
    </section>
  );
}
