"use client";
// Whether the browser has no internet (pb3d). Online on the server, so the first paint matches; the browser's own
// online/offline events keep it true after that.
import { useSyncExternalStore } from "react";

const subscribe = (cb: () => void) => { window.addEventListener("online", cb); window.addEventListener("offline", cb); return () => { window.removeEventListener("online", cb); window.removeEventListener("offline", cb); }; };
export function useOffline(): boolean {
  return useSyncExternalStore(subscribe, () => typeof navigator !== "undefined" && navigator.onLine === false, () => false);
}
