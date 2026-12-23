"use client";
import { usePathname, useSearchParams } from "next/navigation";

/**
 * The page the person is on, path and query, for coming back after sign-in. It comes from the router, never from
 * `window.location`: while the app is changing page, the window still holds the page before. Only call it in
 * something drawn after the session has loaded (in the browser), so prerendered pages need no Suspense for it.
 */
export function useHere(): string {
  const path = usePathname() ?? "/";
  const query = useSearchParams()?.toString();
  return query ? `${path}?${query}` : path;
}
