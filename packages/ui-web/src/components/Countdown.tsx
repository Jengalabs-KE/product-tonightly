import { useEffect, useState } from "react";
import { formatCountdown, spokenCountdown } from "../lib/format";
import { Badge } from "./Badge";

export type CountdownProps = {
  /** Deadline as a Date or epoch ms. */
  to: Date | number;
  /** Fixed "now" for tests and previews. When unset the badge ticks every 30s. */
  now?: Date | number;
  /** "Closes in" by default. */
  prefix?: string;
  /** Turns warning amber under this many minutes. */
  urgentUnder?: number;
};

/** Deadline badge: "Closes in 3h 12m". Never fake urgency: it shows the real deadline only. */
export function Countdown({ to, now, prefix = "Closes in", urgentUnder = 60 }: CountdownProps) {
  const [tick, setTick] = useState(() => Date.now());
  useEffect(() => {
    if (now !== undefined) return;
    const t = setInterval(() => setTick(Date.now()), 30_000);
    return () => clearInterval(t);
  }, [now]);
  const left = +to - +(now ?? tick);
  const text = left <= 0 ? "Closed" : `${prefix} ${formatCountdown(left)}`;
  return (
    <span className="tn-countdown" role="timer" aria-label={spokenCountdown(left)}>
      <Badge tone={left <= 0 ? "promo" : left < urgentUnder * 60000 ? "warning" : "glow"} icon="timer">{text}</Badge>
    </span>
  );
}
