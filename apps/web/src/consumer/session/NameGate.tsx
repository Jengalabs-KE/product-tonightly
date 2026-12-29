"use client";
// An account left at the name step, or at the terms step, without an answer (a reload, a restart, another tab) goes back
// to it from the pages that need an account (RequireSignIn puts this around them): what this browser holds is waiting there to move
// in. Public pages stay open, and so do the privacy settings, which someone must reach without a name or a tick.
// With a name, the API is asked first whether it has a record of the terms, once for each opening (termsCheck.ts). With no
// name the person goes at once: the sign-in page asks the same question.
import { useEffect, useState, type ReactNode } from "react";
import { usePathname, useRouter } from "next/navigation";
import { useSession } from "./SessionProvider";
import { checkTerms } from "./termsCheck";
import { hasTerms, mustAskTerms } from "./termsNote";

/** `loading` is drawn while the API is asked, and until somebody with no record has left, so nothing typed is lost. */
export function NameGate({ loading, children }: { loading: ReactNode; children: ReactNode }) {
  const { state, api, accountId } = useSession();
  const router = useRouter();
  const path = usePathname();
  const id = state.status === "signed-in" && !state.me.deleteAt && path && path !== "/me/privacy" ? state.me.id : null;
  const named = !!state.me?.firstName;
  const [checked, setChecked] = useState<string | null>(null);
  useEffect(() => {
    if (!id) return;
    let live = true;
    const go = () => router.replace(`/sign-in?next=${encodeURIComponent(window.location.pathname + window.location.search)}`);
    if (!named) return go();
    const still = () => accountId() === id;
    void checkTerms(api, id, still).then(() => {
      if (!live || !still()) return;
      if (mustAskTerms(id)) go();
      else setChecked(id);
    });
    return () => {
      live = false;
    };
  }, [id, named, path, router, api, accountId]);
  return <>{id && named && checked !== id && !hasTerms(id) ? loading : children}</>;
}
