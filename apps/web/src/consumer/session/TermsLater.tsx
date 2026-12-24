"use client";
// A terms answer that did not reach the API is sent again: when a page opens, and when the connection is back.
import { useEffect } from "react";
import { useSession } from "./SessionProvider";
import { sendWaitingTerms } from "./terms";

export function TermsLater() {
  const { state, api, accountId } = useSession();
  const id = state.status === "signed-in" && !state.me.deleteAt ? state.me.id : null;
  useEffect(() => {
    if (!id) return;
    const go = () => sendWaitingTerms(api, id, () => accountId() === id);
    go();
    window.addEventListener("online", go);
    return () => window.removeEventListener("online", go);
  }, [id, api, accountId]);
  return null;
}
