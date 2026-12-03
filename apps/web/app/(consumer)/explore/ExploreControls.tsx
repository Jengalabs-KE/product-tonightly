"use client";
// The time switch and the kind chips. The kit's parts take callbacks, so this piece runs in the browser;
// it holds no state of its own: each tap moves to the address of the new state, which the server renders.
import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { KindChips, TimeSwitch } from "@tonightly/ui-web";
import { ExploreLoading } from "./ExploreLoading";
import { dateHref, kindsHref, whenHref, type ExploreState } from "./model";

export type ExploreControlsProps = {
  s: ExploreState;
  /** The picked day in words, "Sat 5 Dec", when a day is picked. */
  dayLabel?: string;
  /** The first and last city dates that can be picked. */
  minDate: string;
  maxDate: string;
};

export function ExploreControls({ s, dayLabel, minDate, maxDate }: ExploreControlsProps) {
  const router = useRouter();
  const [loading, startLoading] = useTransition();
  const go = (to: string) => startLoading(() => router.push(to, { scroll: false }));
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "0.75rem" }} data-testid="explore-controls" aria-busy={loading || undefined}>
      <TimeSwitch value={s.when} dayLabel={dayLabel} onChange={(when) => go(whenHref(s, when))} />
      {s.when === "day" ? (
        // A plain date field: the kit has no day picker. It is a GET form, so it works before JavaScript loads.
        <form action="/explore" method="get" data-testid="explore-day" style={{ display: "flex", flexWrap: "wrap", gap: "0.5rem", alignItems: "center" }}>
          <input type="hidden" name="when" value="day" />
          <label htmlFor="explore-date" className="tn-t-label">Day</label>
          <input
            id="explore-date" type="date" name="date" required defaultValue={s.date ?? minDate} min={minDate} max={maxDate} key={s.date}
            className="tn-focus" style={{ minHeight: 44, padding: "0 0.75rem", borderRadius: "var(--radius-md)", border: "1px solid var(--line)", background: "var(--surface)", color: "var(--text)", font: "500 1rem/1.2 var(--font-body)" }}
            onChange={(e) => { if (e.currentTarget.validity.valid && e.currentTarget.value) go(dateHref(s, e.currentTarget.value)); }}
          />
          {s.kinds.length ? <input type="hidden" name="kinds" value={s.kinds.join(",")} /> : null}
          {s.view === "map" ? <input type="hidden" name="view" value="map" /> : null}
          <button type="submit" className="tn-btn tn-btn-secondary tn-btn-sm">Show this day</button>
        </form>
      ) : null}
      <KindChips value={s.kinds} onChange={(kinds) => go(kindsHref(s, kinds))} />
      {loading ? <ExploreLoading /> : null}
    </div>
  );
}
