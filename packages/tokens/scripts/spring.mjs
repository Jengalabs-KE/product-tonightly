// Turns a spring (damping, stiffness, mass) into a CSS linear() curve and the time it takes, so the web
// moves like the phone. The curve is the spring going from 0 to 1, starting at rest.

/** Where the spring is `t` seconds after it starts (0 is the start, 1 is the target). */
export function springAt({ damping, stiffness, mass }, t) {
  const w = Math.sqrt(stiffness / mass);
  const z = damping / (2 * Math.sqrt(stiffness * mass));
  if (Math.abs(z - 1) < 0.01) return 1 - Math.exp(-w * t) * (1 + w * t);
  if (z < 1) {
    const wd = w * Math.sqrt(1 - z * z);
    return 1 - Math.exp(-z * w * t) * (Math.cos(wd * t) + ((z * w) / wd) * Math.sin(wd * t));
  }
  const r1 = -w * (z - Math.sqrt(z * z - 1));
  const r2 = -w * (z + Math.sqrt(z * z - 1));
  return 1 - (r2 * Math.exp(r1 * t) - r1 * Math.exp(r2 * t)) / (r2 - r1);
}

/** Milliseconds until the spring stays within 1% of the target, rounded up to 10 ms. */
export function settleMs(spring) {
  let last = 0;
  for (let ms = 0; ms <= 3000; ms += 1) if (Math.abs(1 - springAt(spring, ms / 1000)) >= 0.01) last = ms;
  if (last >= 3000) throw new Error("spring does not settle within 3 s");
  return Math.ceil((last + 1) / 10) * 10;
}

/** `{ duration: "350ms", easing: "linear(0, 0.083, ..., 1)" }` with `steps` even steps. */
export function springCurve(spring, steps = 24) {
  const ms = settleMs(spring);
  // The spring is still up to 1% away when the time is up. That is shared over the whole way, mostly towards
  // the end, so the last step does not snap (a 6 px jump on a sheet).
  const left = 1 - springAt(spring, ms / 1000);
  const points = Array.from({ length: steps + 1 }, (_, i) =>
    i === steps ? 1 : Number((springAt(spring, (ms / 1000) * (i / steps)) + left * (i / steps) ** 2).toFixed(3)),
  );
  return { duration: `${ms}ms`, easing: `linear(${points.join(", ")})` };
}

/** One curve per spring token: `{ snappy: {...}, smooth: {...} }`. */
export function springCurves(springs) {
  return Object.fromEntries(Object.entries(springs).map(([name, s]) => [name, springCurve(s)]));
}

/** Times that are longer than a plain move, so Reduce Motion cuts them to the fade. */
const LONG = ["slow", "celebrate"];

/** `--motion-spring-<name>` and `--motion-spring-<name>-duration` lines. */
export function springCssLines(springs, pad = "  ") {
  return Object.entries(springCurves(springs)).flatMap(([name, c]) => [
    `${pad}--motion-spring-${name}: ${c.easing};`,
    `${pad}--motion-spring-${name}-duration: ${c.duration};`,
  ]);
}

/**
 * For a browser without linear() (Safari before 17.2). A spring variable it cannot read makes it drop the whole
 * `transition` or `animation` line, so each spring becomes a plain curve there; the times stay.
 */
export function noLinearCss(motion) {
  return [
    "@supports not (transition-timing-function: linear(0, 1)) {",
    "  :root {",
    ...Object.keys(motion.spring).map((name) => `    --motion-spring-${name}: var(--motion-easing-${name === "pop" ? "pop" : "standard"});`),
    "  }",
    "}",
  ];
}

/**
 * Reduce Motion for the tokens: every spring becomes the plain curve at the 150 ms fade, and the long times
 * drop to it too. The CSS that uses them must also fade instead of moving (design/MOTION.md).
 */
export function reducedMotionCss(motion) {
  return [
    "@media (prefers-reduced-motion: reduce) {",
    "  :root {",
    ...Object.keys(motion.spring).flatMap((name) => [
      `    --motion-spring-${name}: var(--motion-easing-standard);`,
      `    --motion-spring-${name}-duration: var(--motion-duration-reduced);`,
    ]),
    ...LONG.map((k) => `    --motion-duration-${k}: var(--motion-duration-reduced);`),
    "  }",
    "}",
  ];
}
