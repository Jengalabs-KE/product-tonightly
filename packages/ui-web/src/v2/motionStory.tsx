// The "Motion" gallery story: every motion token with a demo and a Replay button.
// Each demo moves with its own value; under Reduce Motion every demo is the 150 ms fade.
import { useRef } from "react";
import { Button, Text } from "./base";
import { MOTION } from "./motion";
import { useReducedMotion } from "./playParts";
import { tokens } from "./tokens";

const m = tokens.motion;
const bez = (b: readonly number[]) => `cubic-bezier(${b.join(", ")})`;
const ms = (v: string) => Number.parseInt(v, 10);

type Row = { name: string; value: string; duration: number; easing: string; kind: "slide" | "pop" };

const timed = (name: string, value: string): Row => ({ name: `duration.${name}`, value, duration: ms(value), easing: bez(m.easing.standard), kind: "slide" });
const spring = (name: keyof typeof MOTION.spring): Row => ({ name: `spring.${name}`, value: `web: linear() curve · ${MOTION.spring[name].duration}ms`, ...MOTION.spring[name], kind: name === "pop" ? "pop" : "slide" });

export const MOTION_ROWS: readonly Row[] = [
  timed("press", m.duration.press),
  timed("state", m.duration.state),
  timed("move", m.duration.move),
  timed("reduced", m.duration.reduced),
  timed("slow", m.duration.slow),
  timed("celebrate", m.duration.celebrate),
  { name: "easing.standard", value: bez(m.easing.standard), duration: MOTION.move, easing: bez(m.easing.standard), kind: "slide" },
  { name: "easing.exit", value: `${bez(m.easing.exit)} · 180ms`, duration: MOTION.state, easing: bez(m.easing.exit), kind: "slide" },
  { name: "easing.pop", value: `${bez(m.easing.pop)} · 240ms`, duration: MOTION.move, easing: bez(m.easing.pop), kind: "pop" },
  spring("snappy"),
  spring("smooth"),
  spring("gentle"),
  spring("pop"),
];

/** A browser without linear() throws on a spring curve in element.animate: give it the plain one. */
function playable(r: Row): string {
  if (!r.easing.startsWith("linear(") || window.CSS?.supports?.("animation-timing-function", r.easing)) return r.easing;
  return r.kind === "pop" ? MOTION.popCurve : MOTION.curve;
}

/** Lists each motion token with a demo; Replay runs them all once. Reduce Motion: each demo fades in 150 ms. */
export function MotionStory({ reduceMotion }: { reduceMotion?: boolean }) {
  const reduced = useReducedMotion(reduceMotion);
  const boxes = useRef<(HTMLSpanElement | null)[]>([]);
  const replay = () => {
    MOTION_ROWS.forEach((r, i) => {
      const el = boxes.current[i];
      if (!el?.animate) return;
      const frames: Keyframe[] = reduced
        ? [{ opacity: 0 }, { opacity: 1 }]
        : r.kind === "pop"
          ? [{ opacity: 0, transform: "scale(1.12)" }, { opacity: 1, transform: "none" }]
          : [{ opacity: 0, transform: "translateX(-24px)" }, { opacity: 1, transform: "none" }];
      el.animate(frames, { duration: reduced ? MOTION.reduced : r.duration, easing: reduced ? MOTION.curve : playable(r), fill: "backwards" });
    });
  };
  return (
    <div style={{ display: "grid", gap: 10 }}>
      <Text variant="footnote" color="2" as="p">{reduced ? "Reduce Motion is on: every demo is a 150 ms fade." : "Transform and opacity only. Nothing loops."}</Text>
      {MOTION_ROWS.map((r, i) => (
        <div key={r.name} style={{ display: "flex", alignItems: "center", gap: 12, minHeight: 36 }}>
          <span style={{ width: 56, display: "grid", placeItems: "center" }}>
            <span ref={(el) => { boxes.current[i] = el; }} aria-hidden style={{ width: 24, height: 24, borderRadius: 7, background: "var(--primary-fill)", display: "block" }} />
          </span>
          <span style={{ flex: 1, display: "grid" }}>
            <Text variant="callout" weight={600}>{r.name}</Text>
            <Text variant="footnote" color="2">{r.value}</Text>
          </span>
        </div>
      ))}
      <div><Button kind="tinted" icon="arrow-up" onClick={replay}>Replay</Button></div>
    </div>
  );
}
