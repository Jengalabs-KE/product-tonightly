"use client";

import { useSyncExternalStore, type ReactNode } from "react";

const never = () => () => undefined;

/**
 * The first page comes from the server and takes no tap until its script has run. Until then its buttons are off,
 * and look it, so no tap on a slow line is lost without a word.
 */
export function WhenReady({ children }: { children: ReactNode }) {
  const ready = useSyncExternalStore(never, () => true, () => false);
  return <fieldset className="pg-ready" disabled={!ready}>{children}</fieldset>;
}
