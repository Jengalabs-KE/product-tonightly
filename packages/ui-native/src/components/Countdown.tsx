import { useEffect, useState } from "react";
import { View } from "react-native";
import { formatCountdown, spokenCountdown } from "../lib/format";
import { Badge } from "./Badge";

export type CountdownProps = { to: Date | number; now?: Date | number; prefix?: string; urgentUnder?: number };

/** Deadline badge: "Closes in 3h 12m". Glow, amber under an hour, "Closed" after. Real deadlines only. */
export function Countdown({ to, now, prefix = "Closes in", urgentUnder = 60 }: CountdownProps) {
  const [tick, setTick] = useState(() => Date.now());
  useEffect(() => {
    if (now !== undefined) return;
    const t = setInterval(() => setTick(Date.now()), 30_000);
    return () => clearInterval(t);
  }, [now]);
  const left = +to - +(now ?? tick);
  return (
    <View accessible role="timer" aria-label={spokenCountdown(left)}>
      <Badge tone={left <= 0 ? "promo" : left < urgentUnder * 60000 ? "warning" : "glow"} icon="timer">
        {left <= 0 ? "Closed" : `${prefix} ${formatCountdown(left)}`}
      </Badge>
    </View>
  );
}

/** Words for a card's spoken label. */
Countdown.a11yText = (p: CountdownProps) => {
  const left = +p.to - +(p.now ?? Date.now());
  return left <= 0 ? "Closed" : `${p.prefix ?? "Closes in"} ${formatCountdown(left)}`;
};
