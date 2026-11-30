import { Redirect } from "expo-router";
import { useEffect, useState } from "react";
import { useSession, useShell } from "./Shell";

export type GateTarget = "/first-open" | "/persona" | "/tonight";

/** Where the app opens: the first-open moment once, onboarding for a new account, else Tonight. */
export async function decideStart(opts: {
  firstOpenSeen: boolean;
  signedInUserId: string | null;
  pendingFor: string | null;
}): Promise<GateTarget> {
  if (opts.signedInUserId && opts.pendingFor === opts.signedInUserId) return "/persona";
  if (!opts.firstOpenSeen && !opts.signedInUserId) return "/first-open";
  return "/tonight";
}

export function Gate() {
  const { prefs } = useShell();
  const session = useSession();
  const [to, setTo] = useState<GateTarget | null>(null);
  const userId = session.status === "signedIn" ? session.user.id : null;
  useEffect(() => {
    if (session.status === "loading") return;
    let live = true;
    void Promise.all([prefs.firstOpenSeen(), prefs.onboardingPendingFor()]).then(([seen, pending]) =>
      decideStart({ firstOpenSeen: seen, signedInUserId: userId, pendingFor: pending }).then((t) => live && setTo(t)),
    );
    return () => {
      live = false;
    };
  }, [prefs, session.status, userId]);
  if (!to) return null;
  return <Redirect href={to} />;
}
