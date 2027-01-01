"use client";
// An answer that did not reach the API is sent again when a page opens and when the connection is back: the terms tick,
// and a no to Tilly. And a question to Tilly that waits in this tab goes when somebody else signs in.
import { useEffect } from "react";
import { keepOnlyOf } from "../lib/askHold";
import { useSession } from "./SessionProvider";
import { sendWaitingTerms } from "./terms";
import { sendUnsavedNo } from "./unsavedNo";

export function TermsLater() {
  const { state, api, accountId } = useSession();
  const who = state.me?.id;
  useEffect(() => { if (who) keepOnlyOf(who); }, [who]);
  const id = state.status === "signed-in" && !state.me.deleteAt ? state.me.id : null;
  useEffect(() => {
    if (!id) return;
    const still = () => accountId() === id;
    const go = () => {
      sendWaitingTerms(api, id, still);
      void sendUnsavedNo(api, id, still);
    };
    go();
    window.addEventListener("online", go);
    return () => window.removeEventListener("online", go);
  }, [id, api, accountId]);
  return null;
}
