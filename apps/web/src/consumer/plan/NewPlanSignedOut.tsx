"use client";
// Start a plan with no account (prototype v3 `account-ask`): make an account, keep the plan in this browser,
// or sign in. Keeping it needs no account; signing up later turns it into a real plan.
import { Suspense, useState } from "react";
import { usePathname } from "next/navigation";
import { AccountAsk } from "../session/RequireSignIn";
import { ActionButton } from "./kit";
import { NewPlan } from "./NewPlan";

export function NewPlanSignedOut() {
  const [keep, setKeep] = useState(false);
  const path = usePathname() ?? "/plans/new";
  if (keep) return <Suspense><NewPlan keep /></Suspense>;
  // Drawn in the browser only (the session loads there), so ?placeId= and the like are known.
  const here = typeof window === "undefined" ? path : window.location.pathname + window.location.search;
  return (
    <AccountAsk
      title="Sign in to start a plan"
      body="Your crew joins by a link, no app needed. You just need a phone number to start one."
      here={here}
      extra={<ActionButton kind="tinted" onClick={() => setKeep(true)}>Keep the plan in this browser</ActionButton>}
    />
  );
}
