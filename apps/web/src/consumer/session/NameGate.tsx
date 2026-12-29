"use client";
// An account left at the name step, or at the terms step, without an answer (a reload, a restart, another tab) goes back
// to it from the pages that need an account (RequireSignIn shows this): what this browser holds is waiting there to move
// in. Public pages stay open, and so do the privacy settings, which someone must reach without a name or a tick.
// The API is asked first whether it has a record of the terms, once for each opening (termsCheck.ts).
import { useEffect } from "react";
import { usePathname, useRouter } from "next/navigation";
import { useSession } from "./SessionProvider";
import { checkTerms } from "./termsCheck";
import { mustAskTerms } from "./termsNote";

export function NameGate() {
  const { state, api, accountId } = useSession();
  const router = useRouter();
  const path = usePathname();
  const id = state.status === "signed-in" && !state.me.deleteAt ? state.me.id : null;
  const named = !!state.me?.firstName;
  useEffect(() => {
    if (!id || !path || path === "/me/privacy") return;
    let live = true;
    const still = () => accountId() === id;
    void checkTerms(api, id, still).then(() => {
      if (!live || !still() || (named && !mustAskTerms(id))) return;
      router.replace(`/sign-in?next=${encodeURIComponent(window.location.pathname + window.location.search)}`);
    });
    return () => {
      live = false;
    };
  }, [id, named, path, router, api, accountId]);
  return null;
}
