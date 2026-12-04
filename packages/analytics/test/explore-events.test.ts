import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { ALERT_NAME_MAP, trackedAlertName } from "../src/alerts.js";
import type { TrackedEvent } from "../src/contract.js";
import { ALERT_TYPES, EVENT_NAMES, SCREENS, TRACKING_PLAN, type EventSpec } from "../src/plan.js";
import { checkEvent } from "../src/validate.js";

const spec = (n: string) => (TRACKING_PLAN as Record<string, EventSpec>)[n]!;
const NOW = new Date("2026-12-04T10:00:00Z");

/** The events row pbp96 adds (docs/product/22 part 5), and who sends each. */
const NEW_CLIENT = ["explore_viewed", "why_opened", "not_for_me", "trending_tapped", "good_for_tapped"];
const NEW_SERVER = ["handoff_made", "alert_muted", "alert_unmuted", "watch_made", "watch_ended", "experiment_shown"];

function ev(name: string, properties: Record<string, unknown>, extra: Record<string, unknown> = {}): unknown {
  return {
    id: "0b8f6a52-7c1e-4d3a-9b0e-5a1c2d3e4f50", name, occurred_at: "2026-12-04T09:59:00Z", platform: "ios",
    screen: "explore", properties, ...extra,
  };
}
const asClient = (name: string, p: Record<string, unknown>) => checkEvent(ev(name, p), NOW, "client");
const asServer = (name: string, p: Record<string, unknown>) => checkEvent(ev(name, p), NOW, "server");

describe("Explore, trending, good-for, mute, watch and experiment events (pbp96)", () => {
  it("are in the plan, from the right sender", () => {
    for (const n of NEW_CLIENT) expect(spec(n)?.from, n).toBe("client");
    for (const n of NEW_SERVER) expect(spec(n)?.from, n).toBe("server");
    expect(spec("plan_shared")?.from).toBe("server");
  });

  it("the app cannot send a server event", () => {
    expect(checkEvent(ev("handoff_made", { party_size: 8 }), NOW, "client")).toBe("server_only");
    expect(checkEvent(ev("alert_muted", { how: "settings" }), NOW, "client")).toBe("server_only");
    expect(checkEvent(ev("experiment_shown", { experiment: "x1", arm: "a" }), NOW, "client")).toBe("server_only");
  });

  it("accept a well-formed event of each kind", () => {
    expect(asClient("explore_viewed", { window: "tonight", tab: "trending", personal: false })).toBeNull();
    expect(asClient("explore_viewed", { window: "day" })).toBeNull();
    expect(asClient("why_opened", { target: "activity", sheet: "why_good_for" })).toBeNull();
    expect(asClient("not_for_me", { target: "event" })).toBeNull();
    expect(asClient("trending_tapped", { window: "weekend", position: 3, target: "place" })).toBeNull();
    expect(asClient("good_for_tapped", { tag: "big_groups", level: "strong" })).toBeNull();
    expect(asServer("handoff_made", { party_size: 8, reasons: 3 })).toBeNull();
    expect(asServer("alert_muted", { type: "thursday_plan", how: "alert_action" })).toBeNull();
    expect(asServer("alert_muted", { how: "all_ideas" })).toBeNull();
    expect(asServer("alert_unmuted", { type: "deal_alert", how: "undo" })).toBeNull();
    expect(asServer("watch_made", { kind: "place" })).toBeNull();
    expect(asServer("watch_ended", { kind: "event", why: "matched" })).toBeNull();
    expect(asServer("experiment_shown", { experiment: "x6", arm: "c" })).toBeNull();
    expect(asServer("plan_shared", { mode: "simple", shape: "pick_both", via: "whatsapp", minutes_from_create: 4 })).toBeNull();
  });

  it("refuse a word outside the lists, a missing required property and a stray property", () => {
    expect(asClient("explore_viewed", { window: "next_year" })).toBe("bad_property");
    expect(asClient("explore_viewed", { tab: "all" })).toBe("missing_property");
    expect(asClient("why_opened", { target: "place", sheet: "why_nothing" })).toBe("bad_property");
    expect(asClient("trending_tapped", { window: "today" })).toBe("bad_property"); // Trending has no "today"
    expect(asClient("good_for_tapped", { tag: "halal" })).toBe("bad_property"); // not one of the ten tags
    expect(asClient("good_for_tapped", { tag: "families", level: "hidden" })).toBe("bad_property"); // hidden never shows
    expect(asServer("alert_muted", { type: "thursday_plan" })).toBe("missing_property");
    expect(asServer("alert_muted", { type: "not_an_alert", how: "settings" })).toBe("bad_property");
    expect(asServer("experiment_shown", { experiment: "x7", arm: "a" })).toBe("bad_property");
    expect(asServer("watch_ended", { kind: "place" })).toBe("missing_property");
    expect(asServer("handoff_made", { party_size: -1 })).toBe("bad_property");
    expect(asServer("handoff_made", { party_size: 4, reasons: "three" })).toBe("bad_property");
    expect(asClient("not_for_me", { target: "place", reason: "too loud" })).toBe("unknown_property");
  });

  it("carry no typed words: every property is a yes/no, a whole number, an ID or a word from a list", () => {
    for (const n of [...NEW_CLIENT, ...NEW_SERVER]) {
      for (const [k, kind] of Object.entries(spec(n).props)) {
        expect(kind === "bool" || kind === "int" || kind === "uuid" || Array.isArray(kind), `${n}.${k}`).toBe(true);
      }
    }
    // Typed words cannot be smuggled in as a value of a word-list property either.
    expect(asClient("good_for_tapped", { tag: "date_night; drop table" })).toBe("bad_property");
    expect(asClient("not_for_me", { target: "a long sentence typed by someone" })).toBe("bad_property");
    // The only text-like fields of the event itself are the screen (a fixed list) and the app version.
    expect(checkEvent(ev("explore_viewed", { window: "now" }, { screen: "explore?q=pizza" }), NOW)).toBe("bad_field");
  });

  it("carry no precise location: no property or field can hold a point, and the area is an ID", () => {
    const point = /^(lat|lng|lon|latitude|longitude|location|coords?|position_?(lat|lng)|geo|gps|address|distance_m|bearing|postcode|zip)$/;
    for (const n of [...NEW_CLIENT, ...NEW_SERVER, "plan_shared", "plan_created", "alert_sent"]) {
      for (const k of Object.keys(spec(n).props)) expect(k, `${n}.${k}`).not.toMatch(point);
    }
    // `position` on trending_tapped is the rank in a list, a whole number, not a place on a map.
    expect(spec("trending_tapped").props.position).toBe("int");
    for (const field of ["lat", "lng", "latitude", "longitude", "location", "coords"]) {
      expect(checkEvent(ev("explore_viewed", { window: "now" }, { [field]: -1.2921 }), NOW), field).toBe("bad_shape");
    }
    expect(checkEvent(ev("explore_viewed", { window: "now" }, { area_id: "nairobi-westlands" }), NOW)).toBe("bad_field");
    expect(checkEvent(ev("explore_viewed", { window: "now" }, { area_id: "0b8f6a52-7c1e-4d3a-9b0e-5a1c2d3e4f51" }), NOW)).toBeNull();
    expect(asClient("explore_viewed", { window: "now", lat: -1.29 })).toBe("unknown_property");
  });

  it("good_for_tapped names exactly the ten tags of docs/product/21 and the four levels that may show", () => {
    expect(spec("good_for_tapped").props.tag).toEqual(["date_night", "big_groups", "birthdays", "work_drinks", "families",
      "cheap_eats", "live_music", "late_night", "quiet_talk", "outdoor"]);
    expect(spec("good_for_tapped").props.level).toEqual(["strong", "fact", "checked", "likely"]);
    // Part 5: no tag touches faith, health, sex, ethnicity, politics or who a place is for.
    for (const t of spec("good_for_tapped").props.tag as readonly string[]) {
      expect(t).not.toMatch(/halal|kosher|muslim|christian|hindu|gay|lgbt|straight|black|white|asian|religio|politic|disab|allerg|vegan|vegetarian/);
    }
  });

  it("trending windows are doc 21's three lists; Explore windows are doc 20's", () => {
    expect(spec("trending_tapped").props.window).toEqual(["now", "tonight", "weekend"]);
    expect(spec("explore_viewed").props.window).toEqual(["now", "today", "tonight", "weekend", "day"]);
  });

  it("use only screens in the list: explore is one of them", () => {
    expect(SCREENS).toContain("explore");
  });

  it("an event can name its item through the place or event field, and a plan, never a person", () => {
    const e = ev("trending_tapped", { window: "now", position: 1, target: "place" },
      { place_id: "0b8f6a52-7c1e-4d3a-9b0e-5a1c2d3e4f52" }) as TrackedEvent;
    expect(checkEvent(e, NOW)).toBeNull();
    expect(checkEvent({ ...e, user_id: "0b8f6a52-7c1e-4d3a-9b0e-5a1c2d3e4f53" }, NOW)).toBe("bad_shape");
  });

  it("the changed events take the new words and keep the old ones", () => {
    for (const w of ["explore", "ask", "alert", "seen", "watch", "crew", "blank", "place", "event", "tilly", "thursday"]) {
      expect(asServer("plan_created", { from: w }), w).toBeNull();
    }
    expect(asServer("plan_created", { from: "ask", run_id: "0b8f6a52-7c1e-4d3a-9b0e-5a1c2d3e4f54" })).toBeNull();
    expect(asServer("plan_created", { run_id: "not-a-uuid" })).toBe("bad_property");
    for (const t of ["explore"]) {
      expect(asClient("card_impression", { feed: t, position: 0, target: "place" })).toBeNull();
      expect(asClient("card_tapped", { feed: t, position: 0, target: "event" })).toBeNull();
    }
    expect(asServer("alert_sent", { type: "watch_match", channel: "in_app" })).toBeNull();
    expect(asServer("alert_sent", { type: "thursday_plan", channel: "whatsapp" })).toBeNull();
    expect(asClient("alert_opened", { type: "saved_trending" })).toBeNull();
  });
});

describe("one name per alert: the map from catalogue types to tracked names (pbp96)", () => {
  const catalogue = readFileSync(join(__dirname, "../../../services/notify/src/catalogue.ts"), "utf8");
  // `T({ type: "name", ... base: "alert" ...` on one line each. The test fails loudly if the file's shape changes.
  const rows = [...catalogue.matchAll(/^\s*T\(\{ type: "([a-z_]+)",.*?\bbase: "(plan|alert|account)"/gm)]
    .map((m) => ({ type: m[1]!, base: m[2]! }));
  const alertTypes = rows.filter((r) => r.base === "alert").map((r) => r.type);

  it("reads the catalogue (so the checks below cannot pass on nothing)", () => {
    expect(rows.length).toBeGreaterThan(30);
    for (const t of ["thursday_plan", "favourite_place_event", "new_near_you", "opening_soon", "deal_alert", "group_memory", "win_back"]) {
      expect(alertTypes, t).toContain(t);
    }
    expect(new Set(rows.map((r) => r.type)).size).toBe(rows.length);
  });

  it("every alert type in the catalogue has a tracked name", () => {
    expect(alertTypes.length).toBeGreaterThanOrEqual(7);
    for (const t of alertTypes) expect(trackedAlertName(t), `catalogue alert "${t}" has no tracked name`).toBeDefined();
  });

  it("every tracked name is an alert word the plan accepts, on alert_sent, alert_opened, alert_muted and alert_unmuted", () => {
    for (const [from, to] of Object.entries(ALERT_NAME_MAP)) {
      expect(ALERT_TYPES, `${from} → ${to}`).toContain(to);
      expect(asServer("alert_sent", { type: to, channel: "push" }), `alert_sent ${to}`).toBeNull();
      expect(asClient("alert_opened", { type: to }), `alert_opened ${to}`).toBeNull();
      expect(asServer("alert_muted", { type: to, how: "settings" }), `alert_muted ${to}`).toBeNull();
      expect(asServer("alert_unmuted", { type: to, how: "settings" }), `alert_unmuted ${to}`).toBeNull();
    }
  });

  it("no two catalogue types share a tracked name, so a measure per type is never mixed", () => {
    const names = Object.values(ALERT_NAME_MAP);
    expect(new Set(names).size).toBe(names.length);
  });

  it("matches the table of docs/product/22 for the old types, and keeps the new types' names the same", () => {
    expect(ALERT_NAME_MAP.thursday_plan).toBe("thursday_plan");
    expect(ALERT_NAME_MAP.favourite_place_event).toBe("new_event_favourite");
    expect(ALERT_NAME_MAP.new_near_you).toBe("new_opening_nearby");
    expect(ALERT_NAME_MAP.opening_soon).toBe("opening_soon");
    expect(ALERT_NAME_MAP.review_nudge).toBe("review_nudge");
    expect(ALERT_NAME_MAP.group_memory).toBe("group_memory");
    expect(ALERT_NAME_MAP.win_back).toBe("win_back");
    expect(ALERT_NAME_MAP.deal_alert).toBe("deal_alert");
    expect(ALERT_NAME_MAP.deal_alert).not.toBe("price_drop"); // price_drop means something else
    for (const t of ["watch_match", "taste_match", "saved_trending", "take_counted"] as const) expect(ALERT_NAME_MAP[t]).toBe(t);
  });

  it("a type that is not an alert has no tracked name", () => {
    expect(trackedAlertName("plan_invite")).toBeUndefined();
    expect(trackedAlertName("sign_in_code")).toBeUndefined();
    expect(trackedAlertName("constructor")).toBeUndefined();
    expect(trackedAlertName("__proto__")).toBeUndefined();
  });

  it("the new events are all listed in the tracking plan names", () => {
    for (const n of [...NEW_CLIENT, ...NEW_SERVER]) expect(EVENT_NAMES).toContain(n);
  });
});
