// The last answer the plan pages got (M6-12): going back draws it at once, and it is read again straight
// away. In this tab's memory only, for the person it was given to. Nothing is written to the browser.
import { subscribeKeptPlans } from "../kept/keptList";

let owner = "";
const kept = new Map<string, unknown>();

const signedInAs = (userId: string) => {
  try {
    return !!localStorage.getItem("tn.session.v1")?.includes(userId);
  } catch {
    return false;
  }
};
// Every end of a sign-in (SessionProvider's endSession) takes the session away and then tells the kept-plans
// list; another tab's sign-out arrives the same way. Everything goes then. lastAnswer.test.tsx holds this.
if (typeof window !== "undefined") subscribeKeptPlans(() => { if (!signedInAs(owner)) kept.clear(); });

export const recall = <T>(userId: string, key: string): T | null => (userId === owner ? ((kept.get(key) as T | undefined) ?? null) : null);

export function remember(userId: string, key: string, value: unknown): void {
  // Not after a sign-out: an answer still on its way then is not kept.
  if (!userId || !signedInAs(userId)) return;
  if (userId !== owner) kept.clear();
  owner = userId;
  kept.set(key, value);
}

/** The list of plans changed (made, joined or left), and with `planId` that plan is no longer theirs to see. */
export function forgetPlans(planId?: string): void {
  kept.delete("plans");
  if (planId) kept.delete(planId);
}
