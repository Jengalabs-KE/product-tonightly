"use client";
// The live line on the plan page (pb7): one quiet line that says whether what you see is moving.
// The web polls every 15 seconds while the tab is visible (usePlan.ts). Offline, or after a failed
// refresh, it keeps the plan on screen and says when it is from. Same words as the phone.
import { Button, Text } from "@tonightly/ui-web/v2";

export type WebLiveKind = "polling" | "offline" | "stale";

/** "8:12pm" in the browser's own time, as the brand writes times. */
export function clock(at: number): string {
  const d = new Date(at);
  const h = d.getHours();
  return `${h % 12 === 0 ? 12 : h % 12}:${String(d.getMinutes()).padStart(2, "0")}${h < 12 ? "am" : "pm"}`;
}

export function webLiveLine(s: { offline: boolean; stale: boolean; at: number | null }): { kind: WebLiveKind; text: string; retry: boolean } {
  const from = s.at ? clock(s.at) : null;
  if (s.offline) return { kind: "offline", text: from ? `You're offline. Showing the plan from ${from}.` : "You're offline. Showing the last copy of the plan.", retry: false };
  if (s.stale) return { kind: "stale", text: from ? `This didn't update. Showing the plan from ${from}.` : "This didn't update. Showing what we had.", retry: true };
  return { kind: "polling", text: from ? `Updated ${from}. Checks again every 15 seconds.` : "Checks for changes every 15 seconds.", retry: false };
}

export function LiveLine({ offline, stale, at, onRetry }: { offline: boolean; stale: boolean; at: number | null; onRetry: () => void }) {
  const s = webLiveLine({ offline, stale, at });
  return (
    <div className="plw-row" role="status" aria-live="polite" data-live={s.kind} data-testid="plan-live-line">
      <div className="plw-grow"><Text variant="footnote" color="muted" as="p">{s.text}</Text></div>
      {s.retry ? <Button kind="plain" size="sm" onClick={onRetry}>Try again</Button> : null}
    </div>
  );
}
