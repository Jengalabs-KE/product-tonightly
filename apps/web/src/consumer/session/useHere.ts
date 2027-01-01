"use client";
import { usePathname, useSearchParams } from "next/navigation";

/** An address of ours to come back to. The words of a question that a link brought to the Ask page stay out of it: a
 * sign-in link is asked for ahead, and would take them to our server once more. */
export function backTo(path: string, search: string): string {
  const held = path === "/ask" && new URLSearchParams(search).get("h");
  const query = path !== "/ask" ? search.replace(/^\?/, "") : held ? `h=${encodeURIComponent(held)}` : "";
  return query ? `${path}?${query}` : path;
}

/**
 * The page the person is on, path and query, for coming back after sign-in. It comes from the router, never from
 * `window.location`: while the app is changing page, the window still holds the page before. Only call it in
 * something drawn after the session has loaded (in the browser), so prerendered pages need no Suspense for it.
 */
export function useHere(): string {
  return backTo(usePathname() ?? "/", useSearchParams()?.toString() ?? "");
}
