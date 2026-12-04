import { useEffect, useState } from "react";

/** A button waits this long before it shows a spinner (design fix spec, rule 2). */
export const SPINNER_DELAY = 300;

/** True once `delay` ms have passed while `active` stays true (the button spinner waits 300 ms). */
export function useDelayed(active: boolean, delay: number = SPINNER_DELAY) {
  const [shown, setShown] = useState(false);
  useEffect(() => {
    if (!active) return undefined;
    const t = setTimeout(() => setShown(true), delay);
    // Reset when the work ends, so the next run waits its 300 ms again.
    return () => { clearTimeout(t); setShown(false); };
  }, [active, delay]);
  return active && shown;
}
