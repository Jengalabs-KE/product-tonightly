import { useId } from "react";
import { cx } from "../lib/util";
import { formatClock } from "../lib/format";

export type TimeRangeSliderProps = {
  /** Minutes after midnight. Values past 1440 run into the next day (late nights). */
  min: number;
  max: number;
  step?: number;
  value: [number, number];
  onChange?: (v: [number, number]) => void;
  /** Crew availability per slot, 0..1, drawn as a histogram in Flare above the track. */
  histogram?: number[];
  label?: string;
  format?: (minutes: number) => string;
};

/**
 * Two-handle time window ("7:30pm – 10pm") with the crew's availability above it.
 * Built on two native range inputs, so keyboard, screen readers and text size work for free.
 */
export function TimeRangeSlider({ min, max, step = 15, value, onChange, histogram, label = "Time window", format = formatClock }: TimeRangeSliderProps) {
  const id = useId();
  const [a, b] = value;
  const pct = (v: number) => ((v - min) / (max - min)) * 100;
  const set = (i: 0 | 1, v: number) => {
    const next: [number, number] = i === 0 ? [Math.min(v, b - step), b] : [a, Math.max(v, a + step)];
    onChange?.(next);
  };
  return (
    <div className="tn-range" role="group" aria-labelledby={`${id}-l`}>
      <div className="tn-range-labels">
        <span id={`${id}-l`} className="tn-c-muted">{label}</span>
        <span aria-live="polite">{format(a)} – {format(b)}</span>
      </div>
      {histogram?.length ? (
        <div className="tn-range-hist" aria-hidden>
          {histogram.map((h, i) => {
            const t = min + ((i + 0.5) / histogram.length) * (max - min);
            return <span key={i} className={cx(t >= a && t <= b && "tn-in")} style={{ height: `${Math.max(6, h * 100)}%` }} />;
          })}
        </div>
      ) : null}
      <div className="tn-range-track">
        <div className="tn-range-rail"><div className="tn-range-fill" style={{ left: `${pct(a)}%`, right: `${100 - pct(b)}%` }} /></div>
        <input type="range" min={min} max={max} step={step} value={a} aria-label="Earliest start" aria-valuetext={format(a)} onChange={(e) => set(0, Number(e.target.value))} />
        <input type="range" min={min} max={max} step={step} value={b} aria-label="Latest start" aria-valuetext={format(b)} onChange={(e) => set(1, Number(e.target.value))} />
      </div>
      <div className="tn-range-labels tn-t-caption tn-c-muted" aria-hidden><span>{format(min)}</span><span>{format(max)}</span></div>
    </div>
  );
}
