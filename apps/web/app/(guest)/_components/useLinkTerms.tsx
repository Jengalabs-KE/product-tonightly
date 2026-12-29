"use client";
// A plan or party link opened with a sign-in already here: somebody with no record of the terms is asked first (the API
// says so, or the note of a terms step left without an answer), and a tick that did not reach the API is sent again. The
// step itself loads only when it is needed.
import { useEffect, useState, type ReactNode } from "react";
import { termsWait } from "@/src/consumer/session/terms";
import { hasTerms, mustAskTerms, TERMS_CHECK_MS } from "@/src/consumer/session/termsNote";
import { readSession } from "../_lib/store";

/**
 * `ready`: the page may open for whoever is signed in. `card`: what to show in its place until then, `waiting` while the
 * step loads and the API is asked. One limit for both: after it, what this browser noted decides. If the step cannot load
 * by then, the page opens, and the next opening asks.
 */
export function useLinkTerms(waiting: ReactNode): { ready: boolean; card: ReactNode } {
  const [at, setAt] = useState<{ ready: boolean; card: ReactNode }>({ ready: false, card: null });
  useEffect(() => {
    const s = readSession();
    const ready = () => setAt({ ready: true, card: null });
    if (s?.kind === "member" && !s.leaving && !hasTerms(s.userId)) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- the session lives in browser storage, outside React
      setAt({ ready: false, card: waiting });
      let step: typeof import("./TermsStep") | undefined;
      let over = false;
      const decide = () => {
        // Decided already: nobody is taken away from a link that has opened.
        if (over) return;
        over = true;
        clearTimeout(timer);
        if (step && mustAskTerms(s.userId)) setAt({ ready: false, card: <step.TermsStep user={{ id: s.userId, firstName: s.firstName }} onDone={ready} onOther={ready} /> });
        else ready();
      };
      const timer = setTimeout(decide, TERMS_CHECK_MS);
      void import("./TermsStep").then((code) => (step = code).mustAsk(s.userId)).then(decide, decide);
      return;
    }
    ready();
    // Nothing waits for it. The next opening tries again if it fails.
    if (s && termsWait(s.userId)) void import("./TermsStep").then((t) => t.sentLater(s.userId), () => undefined);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- looked at once, when the page opens
  }, []);
  return at;
}
