/**
 * Where the ideas come from. The Explore route (`find_things` with `for: plan`, spec part 3) is not built yet
 * (row pex35), so the screens talk to a port:
 *  - EXPO_PUBLIC_CREW_IDEAS=fixture: a made-up Nairobi on the phone (tests, screenshots, the Mac check).
 *  - anything else: the "not available" port. The shelf draws nothing, and no made-up place ever shows.
 * When the route lands, a live port replaces `unavailablePort` in `defaultPort` and nowhere else.
 */
import { createContext, useContext, type ReactNode } from "react";
import { fixtureIdeasFromUrl } from "./fixture";
import type { PlanIdeasReply } from "./shared";

/** What the ideas are for: a crew (the crew page) or a plan (Tilly's picks). The request is `for: { plan }` either way. */
export type IdeasTarget = { crewId: string; planId?: undefined } | { planId: string; crewId?: undefined };

export interface CrewIdeasPort {
  ideas(target: IdeasTarget, signal?: AbortSignal): Promise<PlanIdeasReply>;
}

/** Thrown by the port that has no route behind it. The shelf reads it as "draw nothing". */
export class IdeasUnavailable extends Error {
  constructor() {
    super("Ideas are not available yet.");
    this.name = "IdeasUnavailable";
  }
}

export const unavailablePort: CrewIdeasPort = {
  ideas: () => Promise.reject(new IdeasUnavailable()),
};

/** The one request a shared screen sends (spec part 3). A crew page asks for tonight; the group comes from the plan. */
export function planIdeasRequest(planId: string) {
  return { window: "tonight", for: { plan: planId }, limit: 3, source: "plan" } as const;
}

const Ctx = createContext<CrewIdeasPort | null>(null);

export function CrewIdeasPortProvider({ port, children }: { port: CrewIdeasPort; children: ReactNode }) {
  return <Ctx.Provider value={port}>{children}</Ctx.Provider>;
}

let fixturePort: CrewIdeasPort | null = null;

/** The made-up Nairobi only when EXPO_PUBLIC_CREW_IDEAS=fixture is set on purpose. */
function defaultPort(): CrewIdeasPort {
  if (process.env.EXPO_PUBLIC_CREW_IDEAS !== "fixture") return unavailablePort;
  fixturePort ??= fixtureIdeasFromUrl();
  return fixturePort;
}

export function useCrewIdeasPort(): CrewIdeasPort {
  return useContext(Ctx) ?? defaultPort();
}
