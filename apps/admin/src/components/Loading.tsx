"use client";

import { usePathname, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";

/** Sent by a page that moves by itself (the queue's keys), so that the sign shows for that too. */
export const LOADING_EVENT = "plansy:loading";

/** Where a plain click on this link would take the page, or null when it stays or opens elsewhere. */
export function pageClicked(e: Pick<MouseEvent, "button" | "metaKey" | "ctrlKey" | "shiftKey" | "altKey" | "defaultPrevented" | "target">, at: URL): string | null {
  if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return null;
  const a = (e.target as Element | null)?.closest?.("a[href]");
  if (!a || a.getAttribute("target") === "_blank" || a.hasAttribute("download")) return null;
  const to = new URL(a.getAttribute("href")!, at);
  return to.origin === at.origin && (to.pathname !== at.pathname || to.search !== at.search) ? to.pathname + to.search : null;
}

/**
 * "Loading…" from a click until the next page is here, so that a slow line does not look like a dead one.
 * Not a loading.tsx file: a page sent in pieces could no longer answer "not found" to a role that may not see it.
 */
export function Loading() {
  const here = `${usePathname()}?${useSearchParams().toString()}`;
  const [from, setFrom] = useState<string | null>(null);

  useEffect(() => {
    const show = () => setFrom(`${window.location.pathname}?${new URLSearchParams(window.location.search).toString()}`);
    // Before the link's own handling, which marks the click as taken.
    const onClick = (e: MouseEvent) => {
      if (pageClicked(e, new URL(window.location.href))) show();
    };
    document.addEventListener("click", onClick, true);
    window.addEventListener(LOADING_EVENT, show);
    return () => {
      document.removeEventListener("click", onClick, true);
      window.removeEventListener(LOADING_EVENT, show);
    };
  }, []);

  // Arrived (or gone elsewhere): set aside during this drawing, so that the next click starts again.
  const [seen, setSeen] = useState(here);
  if (seen !== here) {
    setSeen(here);
    setFrom(null);
  }
  // A page that never comes clears after a minute.
  useEffect(() => {
    if (from === null) return;
    const stop = setTimeout(() => setFrom(null), 60_000);
    return () => clearTimeout(stop);
  }, [from]);

  return from !== null && from === here ? (
    <div className="loading" role="status" data-testid="loading">
      Loading…
    </div>
  ) : null;
}
