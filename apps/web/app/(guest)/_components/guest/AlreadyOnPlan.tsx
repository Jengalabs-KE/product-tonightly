"use client";

import { useEffect } from "react";
import { SessionProvider, useSession } from "../../../../src/consumer/session/SessionProvider";

type Props = { planId: string; onFound: (member: boolean) => void };

/** Draws nothing: asks, as the signed-in person, whether this plan is one of theirs. */
export function AlreadyOnPlan(props: Props) {
  return <SessionProvider><Ask {...props} /></SessionProvider>;
}

function Ask({ planId, onFound }: Props) {
  const { state, api } = useSession();
  useEffect(() => {
    if (state.status === "loading") return;
    let gone = false;
    // Not theirs, or no answer: the page stays as it was.
    api.call("getPlan", { params: { planId } }).then((r) => { if (!gone && r.plan) onFound(true); }, () => undefined);
    return () => { gone = true; };
  }, [state.status, api, planId, onFound]);
  return null;
}
