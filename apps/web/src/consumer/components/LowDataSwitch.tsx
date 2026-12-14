"use client";
// The low-data switch (T50): in Me and in the footer, so it works signed out. The saved choice wins;
// with no choice the browser's save-data signal applies. Off by default.
import { useEffect, useSyncExternalStore } from "react";
import { Toggle } from "@tonightly/ui-web";
import { applyLowData, lowDataNow, readChoice, resolveLowData, saveDataSignal, writeChoice } from "../lib/lowData";

function subscribe(cb: () => void) {
  window.addEventListener("tn-low-data", cb);
  window.addEventListener("storage", cb);
  return () => {
    window.removeEventListener("tn-low-data", cb);
    window.removeEventListener("storage", cb);
  };
}

/** True when low data is on for this browser. Off on the server, so the first paint matches. */
export function useLowData(): boolean {
  return useSyncExternalStore(subscribe, () => document.documentElement.dataset.lowData === "on", () => false);
}

export function LowDataSwitch({ compact = false }: { compact?: boolean }) {
  const on = useLowData();
  // On only because the browser asked, with no choice made by the person.
  const fromBrowser = useSyncExternalStore(subscribe, () => readChoice() === null && saveDataSignal(), () => false);
  useEffect(() => {
    // Keep <html> true to the saved choice on pages that did not run the head script.
    applyLowData(lowDataNow());
  }, []);
  const set = (v: boolean) => {
    writeChoice(v ? "on" : "off");
    applyLowData(resolveLowData(v ? "on" : "off", saveDataSignal()));
  };
  return (
    <Toggle
      checked={on}
      onChange={set}
      label="Low-data mode"
      description={compact ? undefined : `No photos in lists; pictures load only when you open them.${fromBrowser ? " On because your browser asks to save data." : ""}`}
    />
  );
}
