"use client";
// Start a plan with no account (prototype v3 `account-ask`): make an account, keep the plan in this browser,
// or sign in. Keeping it needs no account; signing up later turns it into a real plan.
import { Suspense, useState } from "react";
import { AccountAsk } from "../session/RequireSignIn";
import { ActionButton } from "./kit";
import { NewPlan } from "./NewPlan";

export function NewPlanSignedOut() {
  const [keep, setKeep] = useState(false);
  if (keep) return <Suspense><NewPlan keep /></Suspense>;
  return (
    <AccountAsk
      title="Start a plan"
      body="Your crew joins by a link, no app needed. You just need a phone number to start one."
      extra={<ActionButton kind="tinted" onClick={() => setKeep(true)}>Start without an account</ActionButton>}
    />
  );
}
