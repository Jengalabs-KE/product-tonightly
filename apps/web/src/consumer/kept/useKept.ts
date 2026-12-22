"use client";
// The two lists kept in this browser, kept up to date as they change here or in another tab. Empty on the server.
import { useMemo, useSyncExternalStore } from "react";
import { linkPlansSnapshot, parseLinkPlans, subscribeLinkPlans } from "../../../app/(guest)/_lib/linkPlans";
import { browserStore } from "../session/browserKept";
import { BROWSER_PLANS_KEY, parseKeptPlans, subscribeKeptPlans } from "./browserPlans";

function plansSnapshot(): string {
  try {
    return browserStore()?.getItem(BROWSER_PLANS_KEY) ?? "";
  } catch {
    return "";
  }
}

export function useKeptPlans() {
  const raw = useSyncExternalStore(subscribeKeptPlans, plansSnapshot, () => "");
  return useMemo(() => parseKeptPlans(raw), [raw]);
}

export function useLinkPlans() {
  const raw = useSyncExternalStore(subscribeLinkPlans, linkPlansSnapshot, () => "");
  return useMemo(() => parseLinkPlans(raw), [raw]);
}
