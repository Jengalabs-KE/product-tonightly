import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import {
  CATEGORY_SEEDS,
  LAUNCH_AREAS,
  PEOPLE,
  TABLE_ORDER,
  ageOn,
  buildWorld,
  isFakePhone,
  isFakeTill,
  personId,
  planId,
  toEngineCandidate,
  toEngineMember,
  toSql,
  type ReplyClass,
} from "../src/index.js";
import { shadowSchema } from "../src/cli/check-sql.js";
import { parseArgs } from "../src/cli/seed.js";

const world = buildWorld();
const t = world.tables;
const here = dirname(fileURLToPath(import.meta.url));

describe("counts", () => {
  it("has 300 venues in the nine launch areas, plus getaways", () => {
    const launchIds = new Set(t.areas.filter((a) => a.launch).map((a) => a.id));
    expect(launchIds.size).toBe(9);
    const inLaunch = t.places.filter((p) => launchIds.has(p.area_id));
    expect(inLaunch).toHaveLength(300);
    expect(t.places.filter((p) => p.category === "getaways")).toHaveLength(15);
    expect(inLaunch.some((p) => p.category === "getaways")).toBe(false);
  });

  it("covers all 10 categories", () => {
    const cats = new Set(t.places.map((p) => p.category));
    expect([...cats].sort()).toEqual(CATEGORY_SEEDS.map((c) => c.slug).sort());
    expect(new Set(t.events.map((e) => e.category)).size).toBe(10);
  });

  it("gives every launch area Food, Drinks and Nightlife", () => {
    for (const a of LAUNCH_AREAS) {
      const here = t.places.filter((p) => p.area === a.slug);
      expect(here.length, a.slug).toBeGreaterThanOrEqual(15);
      for (const c of ["food", "drinks", "nightlife"]) expect(here.some((p) => p.category === c), `${a.slug} ${c}`).toBe(true);
    }
  });

  it("has 150 events, 30 people and 6 Crews", () => {
    expect(t.events).toHaveLength(150);
    expect(t.users).toHaveLength(30);
    expect(t.crews).toHaveLength(6);
  });

  it("has varied listing and event states", () => {
    expect(new Set(t.places.map((p) => p.status)).size).toBe(5);
    for (const s of ["live", "candidate", "hidden"]) expect(t.places.some((p) => p.listing_status === s), s).toBe(true);
    for (const s of ["scheduled", "sold_out", "cancelled", "postponed", "expected"]) expect(t.events.some((e) => e.status === s), s).toBe(true);
    for (const l of ["verified", "found", "unconfirmed"]) expect(t.events.some((e) => e.label === l), l).toBe(true);
    expect(t.events.some((e) => e.starts_at < world.meta.anchor)).toBe(true);
    expect(t.events.filter((e) => e.place_id === null).length).toBeGreaterThan(0);
  });
});

describe("people", () => {
  it("covers diets, allergies, budgets and start points", () => {
    const sens = t.user_sensitive;
    for (const d of ["vegan", "vegetarian", "halal", "jain", "hindu_vegetarian", "kosher", "pescatarian", "no_pork"]) {
      expect(sens.some((s) => s.diet.includes(d)), d).toBe(true);
    }
    for (const a of ["peanut", "tree_nut", "sesame", "shellfish", "gluten", "egg", "fish"]) expect(sens.some((s) => s.allergies.includes(a)), a).toBe(true);
    const spends = sens.map((s) => s.usual_spend_per_head_minor);
    expect(Math.min(...spends)).toBeLessThanOrEqual(80_000);
    expect(Math.max(...spends)).toBeGreaterThanOrEqual(500_000);
    expect(new Set(sens.flatMap((s) => s.usual_start_area_ids)).size).toBe(9);
  });

  it("has one person under 18, two web guests and every staff role", () => {
    const minors = PEOPLE.filter((p) => ageOn(p.born, "2027-02-05") < 18);
    expect(minors.map((p) => p.key)).toEqual(["tumaini"]);
    expect(t.users.find((u) => u.id === personId("tumaini"))!.declared_18_plus).toBe(false);
    expect(t.users.filter((u) => u.kind === "guest")).toHaveLength(2);
    expect(t.staff_roles.map((r) => r.role).sort()).toEqual(["curator", "founder", "moderator", "ops"]);
  });
});

describe("plans", () => {
  it("has a Plan at every stage, and a party", () => {
    const statuses = new Set(t.plans.map((p) => p.status));
    for (const s of ["draft", "gathering", "voting", "locked", "booking", "booked", "happened", "cancelled", "expired"]) expect(statuses.has(s as never), s).toBe(true);
    expect(t.plans.some((p) => p.kind === "party")).toBe(true);
    expect(t.party_details).toHaveLength(1);
  });

  it("allows at most one Love per member per Plan", () => {
    const loves = new Map<string, number>();
    for (const v of t.votes.filter((v) => v.value === "love")) loves.set(`${v.plan_id}:${v.user_id}`, (loves.get(`${v.plan_id}:${v.user_id}`) ?? 0) + 1);
    expect(Math.max(0, ...loves.values())).toBeLessThanOrEqual(1);
  });

  it("keeps one active Pitch per target in each Plan", () => {
    const seen = new Set<string>();
    for (const p of t.pitches.filter((p) => p.status === "active")) {
      const k = `${p.plan_id}:${p.target_id}`;
      expect(seen.has(k), k).toBe(false);
      seen.add(k);
    }
  });

  it("rounds private start points to about 500 m", () => {
    const pts = t.plan_private_needs.map((n) => n.start_point).filter((p): p is { lat: number; lng: number } => p !== null);
    expect(pts.length).toBeGreaterThan(0);
    for (const p of pts) {
      expect(Math.abs(p.lat / 0.005 - Math.round(p.lat / 0.005))).toBeLessThan(1e-6);
      expect(Math.abs(p.lng / 0.005 - Math.round(p.lng / 0.005))).toBeLessThan(1e-6);
    }
  });

  it("puts a decided result on every Plan past voting", () => {
    for (const p of t.plans.filter((p) => ["locked", "booking", "booked", "happened"].includes(p.status))) {
      expect(t.plan_results.some((r) => r.plan_id === p.id), p.fixture_key).toBe(true);
    }
  });

  it("never decides on a place that breaks a member's diet or age rule", () => {
    for (const r of t.plan_results) {
      const w = t.pitches.find((p) => p.id === r.winning_pitch_id)!;
      const broken = Object.keys(w.hard_limit_flags).filter((f) => f.startsWith("diet_") || f === "age");
      expect(broken, r.plan_id).toEqual([]);
    }
  });

  it("makes Square up shares add up to the bill", () => {
    for (const s of t.square_ups) {
      const sum = t.square_up_shares.filter((x) => x.square_up_id === s.id).reduce((a, x) => a + x.amount_minor, 0);
      expect(sum).toBe(s.total_minor + s.tip_minor);
    }
  });

  it("only sends a booking after a used approval, inside its expiry", () => {
    for (const b of t.bookings) {
      const sending = t.booking_events.find((e) => e.booking_id === b.id && e.to_state === "sending")!;
      const approval = t.user_approvals.find((a) => a.target_id === b.id && a.action === "booking_send")!;
      expect(approval.used_at).not.toBeNull();
      expect(approval.used_at! <= sending.at).toBe(true);
      expect(sending.at <= approval.expires_at).toBe(true);
    }
  });

  it("covers waiting, counter-offer, confirmed, declined and completed bookings", () => {
    const states = new Set(t.bookings.map((b) => b.state));
    for (const s of ["waiting", "counter_offered", "confirmed", "declined", "completed"]) expect(states.has(s as never), s).toBe(true);
    const replan = t.bookings.filter((b) => b.plan_id === planId("happened-board-replan"));
    expect(replan.map((b) => b.attempt)).toEqual([1, 2]);
  });

  it("pays deposits only to fake tills", () => {
    const deposits = t.payment_intents.filter((i) => i.purpose === "deposit");
    expect(deposits.length).toBeGreaterThan(0);
    for (const d of deposits) expect(isFakeTill(d.payee_ref)).toBe(true);
  });

  it("never lets the under-18 member review an 18+ place", () => {
    const adult = new Set(t.places.filter((p) => p.age_limit === 18).map((p) => p.id));
    expect(t.takes.filter((x) => x.author_id === personId("tumaini") && adult.has(x.target_id))).toHaveLength(0);
  });
});

describe("venue replies and fake venues", () => {
  it("covers every reply class in English and Swahili", () => {
    const classes: ReplyClass[] = ["confirm", "decline", "counter", "needs_info", "deposit", "opt_out", "unclear", "off_topic"];
    for (const c of classes) expect(world.venue_replies.some((r) => r.expected.class === c), c).toBe(true);
    for (const c of ["confirm", "decline", "counter", "deposit", "opt_out"]) {
      expect(world.venue_replies.some((r) => r.expected.class === c && r.language === "sw"), `${c} in Swahili`).toBe(true);
    }
    expect(new Set(world.venue_replies.map((r) => r.id)).size).toBe(world.venue_replies.length);
  });

  it("has 40 scripted venues, all opted in, with every behaviour", () => {
    expect(world.fake_venues).toHaveLength(40);
    const optin = new Map(t.venue_messaging_optins.map((o) => [o.place_id, o]));
    for (const v of world.fake_venues) {
      expect(optin.has(v.place_id)).toBe(true);
      expect(isFakePhone(v.whatsapp_number)).toBe(true);
      for (const s of v.steps) expect(world.venue_replies.some((r) => r.id === s.reply_id)).toBe(true);
    }
    expect(new Set(world.fake_venues.map((v) => v.behaviour)).size).toBe(10);
  });
});

describe("integrity", () => {
  it("has unique ids in every table", () => {
    for (const name of TABLE_ORDER) {
      const rows = t[name] as unknown as Record<string, unknown>[];
      const key = "id" in (rows[0] ?? {}) ? "id" : Object.keys(rows[0] ?? {})[0]!;
      const ids = rows.map((r) => r[key]);
      expect(new Set(ids).size, name).toBe(ids.length);
    }
  });

  it("points every reference at a row that exists", () => {
    const sets: Record<string, Set<string>> = {
      place_id: new Set(t.places.map((x) => x.id)),
      user_id: new Set(t.users.map((x) => x.id)),
      plan_id: new Set(t.plans.map((x) => x.id)),
      event_id: new Set(t.events.map((x) => x.id)),
      booking_id: new Set(t.bookings.map((x) => x.id)),
      pitch_id: new Set(t.pitches.map((x) => x.id)),
      crew_id: new Set(t.crews.map((x) => x.id)),
      source_id: new Set(t.sources.map((x) => x.id)),
      menu_id: new Set(t.menus.map((x) => x.id)),
      area_id: new Set(t.areas.map((x) => x.id)),
      tag_id: new Set(t.tags.map((x) => x.id)),
    };
    const alias: Record<string, string> = { author_id: "user_id", organiser_id: "user_id", payer_id: "user_id", requested_by: "user_id", follower_id: "user_id", followed_id: "user_id", claimed_by: "user_id", winning_pitch_id: "pitch_id", linked_event_id: "event_id", usual_place_id: "place_id", home_area_id: "area_id" };
    for (const name of TABLE_ORDER) {
      for (const row of t[name] as unknown as Record<string, unknown>[]) {
        for (const [col, v] of Object.entries(row)) {
          const set = sets[alias[col] ?? col];
          if (!set || v === null || col === "id") continue;
          if (name === "places" && col === "place_id") continue;
          expect(set.has(v as string), `${name}.${col}=${String(v)}`).toBe(true);
        }
      }
    }
    for (const p of t.pitches) {
      const target = p.target_type === "place" ? sets.place_id! : sets.event_id!;
      expect(target.has(p.target_id)).toBe(true);
    }
  });

  it("gives a removed place no menu and no dishes, as the database keeps neither", () => {
    const removed = new Set(t.places.filter((p) => p.listing_status === "removed").map((p) => p.id));
    expect(removed.size).toBeGreaterThan(0);
    expect(t.menus.filter((m) => removed.has(m.place_id))).toEqual([]);
    const menus = new Set(t.menus.map((m) => m.id));
    expect(t.menu_items.filter((i) => !menus.has(i.menu_id))).toEqual([]);
  });

  it("is the same every time, and different with another seed", () => {
    expect(JSON.stringify(buildWorld().tables)).toBe(JSON.stringify(t));
    expect(JSON.stringify(buildWorld({ seed: "elsewhere" }).tables.places)).not.toBe(JSON.stringify(t.places));
  });

  it("moves every date with the anchor", () => {
    const later = buildWorld({ anchor: new Date(Date.parse(world.meta.anchor) + 10 * 86_400_000) });
    const a = t.plans.find((p) => p.status === "voting")!;
    const b = later.tables.plans.find((p) => p.status === "voting")!;
    expect(Date.parse(b.deadline) - Date.parse(a.deadline)).toBe(10 * 86_400_000);
    expect(Date.parse(later.tables.events[0]!.starts_at) - Date.parse(t.events[0]!.starts_at)).toBe(10 * 86_400_000);
  });
});

describe("no real data", () => {
  const json = JSON.stringify(world);
  const sql = toSql(world);

  it("uses only fake phone numbers", () => {
    for (const u of t.users) expect(isFakePhone(u.phone), u.phone).toBe(true);
    for (const p of t.places) {
      if (p.phone) expect(isFakePhone(p.phone)).toBe(true);
      if (p.whatsapp_number) expect(isFakePhone(p.whatsapp_number)).toBe(true);
    }
    // Anything shaped like a Kenyan mobile number must be in the fake range.
    const kenyan = /(?:\+?254|\b0)[\s-]?[17]\d{2}[\s-]?\d{3}[\s-]?\d{3}\b/g;
    for (const text of [json, sql]) expect(text.match(kenyan) ?? []).toEqual([]);
  });

  it("uses only reserved .test web addresses", () => {
    const hosts = [...json.matchAll(/https?:\/\/([^/"\s\\]+)/g)].map((m) => m[1]!);
    expect(hosts.length).toBeGreaterThan(0);
    for (const h of hosts) expect(h.endsWith(".test") || ["schema.org", "wa.me", "www.w3.org"].includes(h), h).toBe(true);
    for (const u of t.users) if (u.email) expect(u.email.endsWith("@example.test")).toBe(true);
  });

  it("uses no well-known Nairobi venue names", () => {
    // A short list of real names to guard against an accidental match. Not exhaustive.
    const real = ["carnivore", "java house", "artcaffe", "alchemist", "k1 klubhouse", "brew bistro", "talisman", "about thyme", "nyama mama", "mama rocks", "kiza", "geco", "sankara", "tribe hotel", "hemingways", "cultiva", "habesha", "kesh kesh", "ankole grill", "the mall", "sarit", "junction", "yaya centre", "village market", "two rivers", "kenyatta international", "kicc", "nyayo stadium", "kasarani"];
    for (const p of t.places) for (const r of real) expect(p.name.toLowerCase().includes(r), `${p.name} ~ ${r}`).toBe(false);
  });
});

describe("posters and pages", () => {
  it("has committed assets that match the code", () => {
    for (const [path, content] of Object.entries(world.files)) {
      expect(readFileSync(join(here, "..", "assets", path), "utf8"), path).toBe(content);
    }
    expect(world.posters).toHaveLength(8);
    expect(world.pages.some((p) => p.kind === "opt_out")).toBe(true);
    expect(world.pages.filter((p) => p.kind === "venue_site").length).toBeGreaterThanOrEqual(4);
  });

  it("flags the risky posters", () => {
    const flags = world.posters.flatMap((p) => p.expected.flags);
    for (const f of ["payment_to_personal_number", "children", "private_party_like", "cancelled", "age_18_imagery"]) expect(flags).toContain(f);
  });
});

describe("SQL", () => {
  const sql = toSql(world, { truncate: true });

  it("wraps inserts in one transaction and drops fixture-only fields", () => {
    expect(sql).toMatch(/^-- Tonightly fixture seed/);
    expect(sql).toContain("BEGIN;");
    expect(sql.trimEnd().endsWith("COMMIT;")).toBe(true);
    expect(sql).toContain("TRUNCATE");
    expect(sql).not.toContain("fixture_key");
    expect(sql).not.toContain("tag_slugs");
    for (const name of TABLE_ORDER) if (t[name].length) expect(sql, name).toContain(`INSERT INTO ${name} (`);
  });

  it("splits Tilly and system authors from user ids", () => {
    expect(sql).toContain("pitched_by_kind");
    expect(sql).toContain("'tilly'");
    expect(sql).toContain("author_kind");
  });

  it("builds a shadow schema for the load check", () => {
    const schema = shadowSchema(sql);
    expect(schema).toContain("CREATE TABLE places (");
    expect(schema).toContain("REFERENCES users(id)");
  });

  it("parses seed options", () => {
    expect(parseArgs(["--out", "x", "--only", "sql", "--truncate"])).toEqual({ out: "x", truncate: true, only: "sql" });
    expect(parseArgs(["--anchor", "2027-03-12"]).anchor!.toISOString()).toBe("2027-03-12T09:00:00.000Z");
    expect(() => parseArgs(["--nope"])).toThrow();
  });
});

describe("engine adapters", () => {
  it("maps people and places to the Huddle engine shapes", () => {
    expect(toEngineMember("tumaini").under18).toBe(true);
    expect(toEngineMember("wanjiru").under18).toBeUndefined();
    expect(toEngineMember("wanjiru").allergies).toEqual(["peanut"]);
    expect(toEngineMember("farah").diets).toEqual(["halal", "no_alcohol"]);
    const p = t.places.find((x) => x.allergen_data === "confirmed")!;
    const menu = t.menus.find((m) => m.place_id === p.id)!;
    const c = toEngineCandidate(p, t.menu_items.filter((i) => i.menu_id === menu.id));
    expect(Object.keys(c.allergenSafe ?? {}).length).toBeGreaterThan(0);
    expect(c.pricePerHead).toBe(p.price_per_head_minor / 100);
  });
});
