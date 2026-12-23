"use client";
// A part that is not on the first screen (a sheet, a view behind a tap). Its code is fetched once the
// page is up, not with it (the first-screen budget, apps/web/scripts). Until it arrives it draws
// `waiting`; a failed fetch is tried again the next time the page redraws, such as on a tap.
import { useEffect, useState, type ComponentType, type ReactNode } from "react";

export function later<P extends object>(load: () => Promise<ComponentType<P>>, waiting: ReactNode = null) {
  let Part: ComponentType<P> | null = null;
  /** Fetches the part now. Tests that draw it without effects await this first. */
  const preload = () => load().then((c) => { Part = c; });
  function Later(props: P) {
    const [, redraw] = useState(0);
    useEffect(() => {
      if (!Part) preload().then(() => redraw((n) => n + 1), () => undefined);
    });
    return Part ? <Part {...props} /> : waiting;
  }
  return Object.assign(Later, { preload });
}
