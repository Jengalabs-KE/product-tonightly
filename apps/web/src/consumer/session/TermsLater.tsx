"use client";
// An answer that did not reach the API is sent again when a page opens and when the connection is back: the terms tick,
// and a no to Tilly. The second is rare and this is on every page, so its code is loaded only then.
import { useEffect } from "react";
import { useSession } from "./SessionProvider";
import { sendWaitingTerms } from "./terms";

export function TermsLater() {
  const { state, api, accountId } = useSession();
  const id = state.status === "signed-in" && !state.me.deleteAt ? state.me.id : null;
  useEffect(() => {
    if (!id) return;
    const still = () => accountId() === id;
    const go = () => {
      sendWaitingTerms(api, id, still);
      try {
        if (localStorage.getItem("tn.tilly-off")?.includes(id)) void import("../me/tillyAnswer").then((m) => m.saveNoAgain(api, id, still)).catch(() => {});
      } catch {
        // Storage off: nothing waits here.
      }
    };
    go();
    window.addEventListener("online", go);
    return () => window.removeEventListener("online", go);
  }, [id, api, accountId]);
  return null;
}
