"use client";
// Look and data on the web (team review 11.2 and 11.3): Device, Light or Dark, and Low data. Both
// live on this browser only, so they work with or without an account. Low data drops photos from
// Take cards and lists; a Take's own page still shows them when opened.
import { useState, useSyncExternalStore } from "react";
import { SegmentedControl, Toggle } from "@tonightly/ui-web";
import { Card } from "../plan/PlanSections";

export type Theme = "system" | "light" | "dark";
const THEME_KEY = "tn.theme";
const LOW_DATA_KEY = "tn.lowData";

export function readTheme(): Theme {
  try {
    const t = localStorage.getItem(THEME_KEY);
    return t === "light" || t === "dark" ? t : "system";
  } catch {
    return "system";
  }
}

export function applyTheme(t: Theme) {
  try {
    if (t === "system") localStorage.removeItem(THEME_KEY);
    else localStorage.setItem(THEME_KEY, t);
  } catch {
    // storage off: the choice lasts this page
  }
  if (t === "system") document.documentElement.removeAttribute("data-theme");
  else document.documentElement.setAttribute("data-theme", t);
}

const listeners = new Set<() => void>();

export function readLowData(): boolean {
  try {
    return localStorage.getItem(LOW_DATA_KEY) === "1";
  } catch {
    return false;
  }
}

export function setLowData(on: boolean) {
  try {
    if (on) localStorage.setItem(LOW_DATA_KEY, "1");
    else localStorage.removeItem(LOW_DATA_KEY);
  } catch {
    // storage off: nothing to keep
  }
  for (const l of listeners) l();
}

/** Low data, read from this browser; false while the page renders on the server. */
export function useLowData(): boolean {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      const onStorage = (e: StorageEvent) => e.key === LOW_DATA_KEY && l();
      window.addEventListener("storage", onStorage);
      return () => {
        listeners.delete(l);
        window.removeEventListener("storage", onStorage);
      };
    },
    readLowData,
    () => false,
  );
}

export function LookCard() {
  const [theme, setTheme] = useState<Theme>(() => (typeof window === "undefined" ? "system" : readTheme()));
  const low = useLowData();
  return (
    <Card id="look" title="Look and data" note="Kept on this browser.">
      <div className="c-stack">
        <SegmentedControl label="Theme" value={theme} onChange={(v) => { setTheme(v as Theme); applyTheme(v as Theme); }} options={[{ value: "system", label: "Device" }, { value: "light", label: "Light" }, { value: "dark", label: "Dark" }]} />
        <Toggle checked={low} onChange={setLowData} label="Low data" description="No photos in lists and feeds, to save mobile data. Open a Take to see its photos." />
      </div>
    </Card>
  );
}
