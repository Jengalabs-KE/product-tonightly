"use client";

import { useEffect, useRef } from "react";
import { SessionProvider, useSession } from "../../../../src/consumer/session/SessionProvider";
import { inTime, type MainSignIn } from "../_lib/party-watch";
import type { PartyView } from "../_lib/guest";

type Props = { planId: string; onAnswer: (host: MainSignIn | null) => void };

/**
 * A party is made with the main sign-in of Plansy, not with the one of this link. So with only the main
 * one here, the server is asked with it whether this is the host. Shows nothing; loaded only then.
 */
export default function HostLook(props: Props) {
  return <SessionProvider><Look {...props} /></SessionProvider>;
}

function Look({ planId, onAnswer }: Props) {
  const { state, api, accountId } = useSession();
  const asked = useRef(false);
  useEffect(() => {
    if (state.status === "loading" || asked.current) return;
    asked.current = true;
    if (state.status !== "signed-in") return onAnswer(null);
    // By its ID and without the link's code: only the host and people who answered get an answer.
    const view = (): Promise<PartyView> => api.call("getMyParty", { params: { planId }, query: {} });
    inTime(view()).then((v) => onAnswer(v.role === "host" && v.party.planId === planId ? { id: accountId, view } : null), () => onAnswer(null));
  }, [state.status, api, accountId, planId, onAnswer]);
  return null;
}
