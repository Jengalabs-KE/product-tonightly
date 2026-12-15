import { Redirect } from "expo-router";
import { useEffect, useState } from "react";
import { useSession, useShell } from "./Shell";

export type GateTarget = "/first-open" | "/name" | "/taste" | "/tonight";

/**
 * Where the app opens: the first-open moment once, the rest of sign-up for a new account that left
 * half-way (the name if it has none yet, else the taste pick), else Tonight.
 */
export async function decideStart(opts: {
  firstOpenSeen: boolean;
  signedInUserId: string | null;
  pendingFor: string | null;
  hasName?: boolean;
}): Promise<GateTarget> {
  if (opts.signedInUserId && opts.pendingFor === opts.signedInUserId) return opts.hasName ? "/taste" : "/name";
  if (!opts.firstOpenSeen && !opts.signedInUserId) return "/first-open";
  return "/tonight";
}

export function Gate() {
  const { prefs } = useShell();
  const session = useSession();
  const [to, setTo] = useState<GateTarget | null>(null);
  const userId = session.status === "signedIn" ? session.user.id : null;
  const hasName = session.status === "signedIn" && !!session.user.firstName;
  useEffect(() => {
    if (session.status === "loading") return;
    let live = true;
    void Promise.all([prefs.firstOpenSeen(), prefs.onboardingPendingFor()]).then(([seen, pending]) =>
      decideStart({ firstOpenSeen: seen, signedInUserId: userId, pendingFor: pending, hasName }).then((t) => live && setTo(t)),
    );
    return () => {
      live = false;
    };
  }, [prefs, session.status, userId, hasName]);
  if (!to) return null;
  return <Redirect href={to} />;
}
