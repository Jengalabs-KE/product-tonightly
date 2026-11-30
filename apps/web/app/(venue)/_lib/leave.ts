"use client";
/**
 * Unsaved work on the page. Any card or page marks itself while its edits are not saved; the tabs
 * ask before leaving, and the browser asks before a reload or close.
 */
import { useEffect } from "react";

const unsaved = new Set<string>();
const onBeforeUnload = (e: BeforeUnloadEvent) => e.preventDefault();

export function markUnsaved(key: string, on: boolean) {
  const had = unsaved.size > 0;
  if (on) unsaved.add(key);
  else unsaved.delete(key);
  if (typeof window === "undefined") return;
  if (!had && unsaved.size) window.addEventListener("beforeunload", onBeforeUnload);
  if (had && !unsaved.size) window.removeEventListener("beforeunload", onBeforeUnload);
}

/** True when it is fine to leave (nothing unsaved, or the person said so). */
export const mayLeave = () => unsaved.size === 0 || window.confirm("Your changes aren't saved. Leave without saving?");

/** Marks `key` as unsaved while `on` is true, and clears it when the component goes. */
export function useUnsaved(key: string, on: boolean) {
  useEffect(() => {
    markUnsaved(key, on);
    return () => markUnsaved(key, false);
  }, [key, on]);
}
