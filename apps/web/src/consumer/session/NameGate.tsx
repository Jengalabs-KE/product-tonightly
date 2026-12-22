"use client";
// An account left at the name step (a reload, a restart) goes back to it from any page: what this browser holds
// is waiting there to move in. The pages someone must reach without a name stay as they are.
import { useEffect } from "react";
import { usePathname, useRouter } from "next/navigation";
import { useSession } from "./SessionProvider";

const STAYS = ["/sign-in", "/terms", "/privacy", "/me/privacy"];

export function NameGate() {
  const { state } = useSession();
  const router = useRouter();
  const path = usePathname();
  const unnamed = state.status === "signed-in" && !state.me.firstName && !state.me.deleteAt;
  useEffect(() => {
    if (!unnamed || !path || STAYS.some((p) => path === p || path.startsWith(`${p}/`))) return;
    router.replace(`/sign-in?next=${encodeURIComponent(window.location.pathname + window.location.search)}`);
  }, [unnamed, path, router]);
  return null;
}
