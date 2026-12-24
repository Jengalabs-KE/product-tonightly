"use client";
// The browse pages are drawn on our server, which cannot see the sign-in (it lives in this browser). So while the
// person signed in says they are under 18, a cookie tells it to leave 18+ and 21+ places out. It goes when they
// take that back or sign out. When it changes, the page is asked for again, so nothing already drawn stays.
import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { UNDER_18_COOKIE as NAME } from "../lib/under18";
import { useSession } from "./SessionProvider";

export function Under18() {
  const { state } = useSession();
  const router = useRouter();
  const on = state.status === "loading" ? null : !!state.me?.saidUnder18;
  useEffect(() => {
    if (on === null || document.cookie.includes(`${NAME}=1`) === on) return;
    document.cookie = `${NAME}=1; path=/; samesite=lax; max-age=${on ? 5_184_000 : 0}`;
    router.refresh();
  }, [on, router]);
  return null;
}
