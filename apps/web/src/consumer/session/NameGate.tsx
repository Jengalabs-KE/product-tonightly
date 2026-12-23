"use client";
// An account left at the name step (a reload, a restart) goes back to it from the pages that need an account
// (RequireSignIn shows this): what this browser holds is waiting there to move in. Public pages stay open, and so
// do the privacy settings, which someone must reach without a name.
import { useEffect } from "react";
import { usePathname, useRouter } from "next/navigation";
import { useSession } from "./SessionProvider";

export function NameGate() {
  const { state } = useSession();
  const router = useRouter();
  const path = usePathname();
  const unnamed = state.status === "signed-in" && !state.me.firstName && !state.me.deleteAt;
  useEffect(() => {
    if (!unnamed || !path || path === "/me/privacy") return;
    router.replace(`/sign-in?next=${encodeURIComponent(window.location.pathname + window.location.search)}`);
  }, [unnamed, path, router]);
  return null;
}
