"use client";
// The API said the sign-in is over (signed out from another device, or the account waits to be deleted): open sign-in,
// from any page, and come back here after it. The provider has cleared the session by then, so sign-in stays open.
import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useSession } from "./SessionProvider";
import { backTo } from "./useHere";

export function SignInOver() {
  const { state } = useSession();
  const router = useRouter();
  const over = state.status === "signed-out" && !!state.over;
  useEffect(() => {
    const { pathname, search } = window.location;
    if (over && pathname !== "/sign-in") router.replace(`/sign-in?next=${encodeURIComponent(backTo(pathname, search))}`);
  }, [over, router]);
  return null;
}
