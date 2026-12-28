"use client";
// An account left at the name step, or at the terms step, without an answer (a reload, a restart, another tab) goes back
// to it from the pages that need an account (RequireSignIn shows this): what this browser holds is waiting there to move
// in. Public pages stay open, and so do the privacy settings, which someone must reach without a name or a tick.
import { useEffect } from "react";
import { usePathname, useRouter } from "next/navigation";
import { useSession } from "./SessionProvider";
import { mustAskTerms } from "./termsNote";

export function NameGate() {
  const { state } = useSession();
  const router = useRouter();
  const path = usePathname();
  const id = state.status === "signed-in" && !state.me.deleteAt ? state.me.id : null;
  const named = !!state.me?.firstName;
  useEffect(() => {
    if (!id || !path || path === "/me/privacy" || (named && !mustAskTerms(id))) return;
    router.replace(`/sign-in?next=${encodeURIComponent(window.location.pathname + window.location.search)}`);
  }, [id, named, path, router]);
  return null;
}
