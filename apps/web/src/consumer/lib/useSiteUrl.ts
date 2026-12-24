"use client";
// The address to put in a link a person sends: the one the build fixes, else the one this page was opened from.
import { useSyncExternalStore } from "react";
import { SITE_URL } from "./config";

export function browserSiteUrl(): string {
  if (process.env.NEXT_PUBLIC_SITE_URL || typeof window === "undefined" || !window.location?.origin) return SITE_URL;
  return window.location.origin;
}

const never = () => () => {};

/** `browserSiteUrl` for rendering: the server's render and the first browser render agree. */
export const useSiteUrl = (): string => useSyncExternalStore(never, browserSiteUrl, () => SITE_URL);
