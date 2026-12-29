"use client";
// A plan or party link opened with a sign-in already here: somebody with no record of the terms is asked first (the API
// says so, or the note of a terms step left without an answer), and a tick that did not reach the API is sent again. The
// step itself loads only when it is needed.
import { useEffect, useState, type ReactNode } from "react";
import { termsWait } from "@/src/consumer/session/terms";
import { hasTerms } from "@/src/consumer/session/termsNote";
import { readSession } from "../_lib/store";

/**
 * `ready`: the page may open for whoever is signed in. `card`: what to show in its place until then, `waiting` while the
 * step loads. If the step cannot load, the page opens, and the next opening asks.
 */
export function useLinkTerms(waiting: ReactNode): { ready: boolean; card: ReactNode } {
  const [at, setAt] = useState<{ ready: boolean; card: ReactNode }>({ ready: false, card: null });
  useEffect(() => {
    const s = readSession();
    const ready = () => setAt({ ready: true, card: null });
    if (s?.kind === "member" && !s.leaving && !hasTerms(s.userId)) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- the session lives in browser storage, outside React
      setAt({ ready: false, card: waiting });
      void import("./TermsStep").then(async ({ TermsStep, mustAsk }) => {
        if (await mustAsk(s.userId)) setAt({ ready: false, card: <TermsStep user={{ id: s.userId, firstName: s.firstName }} onDone={ready} onOther={ready} /> });
        else ready();
      }).catch(ready);
      return;
    }
    ready();
    // Nothing waits for it. The next opening tries again if it fails.
    if (s && termsWait(s.userId)) void import("./TermsStep").then((t) => t.sentLater(s.userId), () => undefined);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- looked at once, when the page opens
  }, []);
  return at;
}
