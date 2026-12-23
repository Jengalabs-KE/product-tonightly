/**
 * The fixture behind the tray until `GET /explore` is on main: three made-up places, one reason each,
 * with codes the public list knows (no personal reason). Invented names; no real venue, person or contact.
 * Swap it for a port that calls the route; nothing else changes.
 */
import { isStoreBuild } from "@/src/shell/storeBuild";
import type { AfterSaveItem, MoreLikePort } from "./model";

export const FIXTURE_ITEMS: readonly AfterSaveItem[] = [
  { id: "fx-copper-kettle", kind: "place", title: "Copper Kettle Grill", photo: null, reason: { code: "time.open_till", text: "Open till 1am" } },
  { id: "fx-acacia-roof", kind: "place", title: "Acacia Roof", photo: null, reason: { code: "time.best_at_sunset", text: "Best at sunset" } },
  { id: "fx-salt-ember", kind: "place", title: "Salt & Ember", photo: null, reason: { code: "price.under_budget", text: "Under KSh 2,000 a head" } },
];

/** No ideas: the tray stays shut (the controller opens it only for a full list). */
export const emptyPort: MoreLikePort = { moreLike: async () => [] };

/**
 * What the tray reads when a screen gives it no port: the made-up places in a dev build only. A preview or
 * store build gets nothing, so no screen can show an invented place by leaving the port out.
 */
export function fallbackPort(dev: boolean = typeof __DEV__ !== "undefined" && __DEV__, store: boolean = isStoreBuild()): MoreLikePort {
  return dev && !store ? fixturePort() : emptyPort;
}

export function fixturePort(items: readonly AfterSaveItem[] = FIXTURE_ITEMS): MoreLikePort {
  return { moreLike: async () => items };
}
