import type { ReactNode } from "react";
import { ShellProvider, type ShellDeps } from "../Shell";

/** The shell around one part, with somebody signed in, nobody, or somebody whose account waits to be deleted. */
export type Who = "signed in" | "signed out" | "leaving";
export function As({ who, children }: { who: Who; children: ReactNode }) {
  const state = who === "signed out" ? { status: "signedOut" } : { status: "signedIn", isNewAccount: false, user: { id: "made-up", ...(who === "leaving" ? { deleteAt: "2026-12-15T09:00:00.000Z" } : {}) } };
  const deps = { session: { getState: () => state, subscribe: () => () => undefined }, analytics: { track: () => undefined } } as unknown as ShellDeps;
  return <ShellProvider deps={deps}>{children}</ShellProvider>;
}
