/**
 * Made-up Nairobi ideas for a plan (tests, screenshots, the Mac check). Venues and times are invented; there is no
 * person, phone number or contact in here. The shapes follow the Explore reply (spec part 3), for a plan:
 * public reason codes only, and no `leftOut`.
 */
import type { CrewIdeasPort, IdeasTarget } from "./port";
import type { PlanIdeasReply, RawIdeaCard } from "./shared";

const src = [{ name: "Venue's own page", checkedAt: "2026-12-03T09:00:00+03:00" }];

export const FIXTURE_CARDS: RawIdeaCard[] = [
  {
    kind: "place", id: "fx-lantern-house", title: "Lantern House", category: "Rooftop grill", area: "Westlands", price: "KES 1,500 to 3,000", trust: "Verified",
    flags: [], buzz: null,
    reasons: [
      { code: "time.open_till", text: "Open till 23:00" },
      { code: "group.fits", text: "Takes groups of 6" },
      { code: "price.under_budget", text: "Under KES 2,000 a head" },
    ],
    social: { rating: 4.5, source: "Plansy visits", count: 38 },
    sources: src,
  },
  {
    kind: "event", id: "fx-jazz-garden", title: "Jazz in the Garden", category: "Live music", area: "Karen", price: "KES 1,000", trust: "Found",
    flags: [], buzz: null,
    reasons: [
      { code: "time.starts_at", text: "Starts 20:00" },
      { code: "price.under_budget", text: "Under KES 2,000 a head" },
    ],
    sources: src,
  },
  {
    kind: "activity", id: "fx-sunset-walk", title: "Ngong Hills sunset walk", category: "Outdoors", area: "Ngong", price: "Free", trust: "Found",
    flags: [], buzz: null,
    reasons: [
      { code: "time.best_at_sunset", text: "Best at sunset, 18:32" },
      { code: "price.free", text: "Free" },
    ],
    sources: src,
  },
  {
    kind: "place", id: "fx-kikos", title: "Kiko's Kitchen", category: "Street food", area: "Kilimani", price: "Under KES 1,000 a head", trust: "Verified",
    flags: [], buzz: null, reasons: [{ code: "time.open_till", text: "Open till 22:00" }], sources: src,
  },
];

export const FIXTURE_REPLY: PlanIdeasReply = {
  window: { label: "Tonight, Sat 5 Dec, 17:00 to 05:00" },
  cards: FIXTURE_CARDS,
};

export type FixtureMode = "normal" | "empty" | "slow" | "error";

/**
 * The fixture port for a preview build: the web address picks the state (`?ideas=empty`, `slow` or `error`), so
 * one build shows every state in the screenshots. Read on each call. Only used with EXPO_PUBLIC_CREW_IDEAS=fixture.
 */
export function fixtureIdeasFromUrl(): CrewIdeasPort {
  return {
    ideas(target, signal) {
      const search = (globalThis as { location?: { search?: string } }).location?.search ?? "";
      const asked = new URLSearchParams(search).get("ideas");
      const mode: FixtureMode = asked === "empty" || asked === "slow" || asked === "error" ? asked : "normal";
      return fixtureIdeas(mode).ideas(target, signal);
    },
  };
}

/** The fixture port. `slow` never answers (the loading state); `error` always fails. */
export function fixtureIdeas(mode: FixtureMode = "normal", delayMs = 0): CrewIdeasPort {
  return {
    ideas(_target: IdeasTarget, signal?: AbortSignal) {
      if (mode === "slow") return new Promise<PlanIdeasReply>((_, reject) => signal?.addEventListener("abort", () => reject(new Error("aborted"))));
      if (mode === "error") return Promise.reject(new Error("The ideas service is down."));
      const reply: PlanIdeasReply = mode === "empty" ? { window: FIXTURE_REPLY.window, cards: [], empty: { sentence: "Nothing fits the whole crew tonight. Try tomorrow." } } : FIXTURE_REPLY;
      return delayMs > 0 ? new Promise((r) => setTimeout(() => r(reply), delayMs)) : Promise.resolve(reply);
    },
  };
}
