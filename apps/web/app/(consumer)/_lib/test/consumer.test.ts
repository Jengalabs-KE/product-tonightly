/**
 * B45 and B37r on the consumer web:
 * - no consumer page (plans and night aside, they belong to other parts) imports fixtures or a mock;
 * - every page that shows data reads it from the API (the typed client, or the Takes and privacy routes);
 * - the hand-made readers for the Takes and privacy routes accept the API's shapes and refuse others.
 */
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative, resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { isDeletionStatus } from "../../me/privacy/_parts/rights-api";
import { byline, stars, toRatings, toTake } from "../takes";

const CONSUMER = resolve(import.meta.dirname, "../..");
const OWNED_ELSEWHERE = ["plans", "night"];

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    if (statSync(p).isDirectory()) return OWNED_ELSEWHERE.includes(relative(CONSUMER, p)) ? [] : files(p);
    return /\.(ts|tsx)$/.test(n) && !n.endsWith(".test.ts") && !n.startsWith("vitest.config") ? [p] : [];
  });
}

/** Every import of a file, followed through the app's own modules under app/(consumer) and src/consumer. */
function importsOf(file: string, seen = new Set<string>()): string[] {
  if (seen.has(file)) return [];
  seen.add(file);
  const text = readFileSync(file, "utf8");
  const specs = [...text.matchAll(/(?:from|import)\s*\(?\s*["']([^"']+)["']/g)].map((m) => m[1]!);
  const out = [...specs];
  for (const s of specs) {
    const base = s.startsWith("@/") ? resolve(CONSUMER, "../..", s.slice(2)) : s.startsWith(".") ? resolve(file, "..", s) : null;
    if (!base) continue;
    for (const ext of [".ts", ".tsx", "/index.ts", "/index.tsx", ""]) {
      try {
        if (statSync(base + ext).isFile()) {
          out.push(...importsOf(base + ext, seen));
          break;
        }
      } catch {
        // try the next ending
      }
    }
  }
  return out;
}

describe("consumer pages use real routes", () => {
  const pages = files(CONSUMER);

  it("finds the pages", () => {
    const names = pages.map((p) => relative(CONSUMER, p));
    expect(names).toContain("page.tsx");
    expect(names).toContain(join("me", "privacy", "page.tsx"));
    expect(names.some((n) => n.startsWith("plans") || n.startsWith("night"))).toBe(false);
  });

  it.each(files(CONSUMER).map((p) => [relative(CONSUMER, p), p]))("%s imports no fixtures or mocks, directly or through its imports", (_name, p) => {
    const bad = importsOf(p).filter((s) => /fixtures|_mock|\bmock\b|-mock|party-mock/i.test(s));
    expect(bad).toEqual([]);
  });

  it("each data page reads from the API", () => {
    const dataPages = ["page.tsx", "explore/page.tsx", "events/page.tsx", "ask/page.tsx", "sitemap.ts",
      "places/[placeId]/[[...slug]]/page.tsx", "events/[eventId]/[[...slug]]/page.tsx",
      "cards/place/[placeId]/route.tsx", "cards/event/[eventId]/route.tsx"];
    for (const p of dataPages) {
      const text = readFileSync(join(CONSUMER, p), "utf8");
      expect({ p, api: /serverApi\(/.test(text) }).toEqual({ p, api: true });
    }
    const place = readFileSync(join(CONSUMER, "places/[placeId]/[[...slug]]/page.tsx"), "utf8");
    expect(place).toMatch(/placeTakes\(place\.id\)/);
    expect(place).toMatch(/placeRatings\(place\.id\)/);
    expect(place).not.toMatch(/No takes from friends yet/);
    const privacy = readFileSync(join(CONSUMER, "me/privacy/_parts/PrivacyScreen.tsx"), "utf8");
    expect(privacy).toMatch(/<DataRights \/>/);
    expect(privacy).not.toMatch(/arrive here before the public launch/);
  });
});

describe("Takes readers", () => {
  const take = {
    id: "0b9a4c1e-1111-4a4a-8a8a-000000000001", target: { kind: "place", placeId: "0b9a4c1e-1111-4a4a-8a8a-000000000002" },
    author: { id: "0b9a4c1e-1111-4a4a-8a8a-000000000003", handle: "made_up", firstName: "Asha", photoPath: null },
    formerUser: false, mine: false, overall: 4.5, criteria: {}, text: "Great nyama choma.", language: "en", tags: ["good-for-groups"],
    customTags: [], photos: [], verification: { level: "v2", badge: null }, isSafetyReport: false, status: "live",
    commentsOff: false, commentCount: 0, reactions: { counts: {}, mine: [] }, reply: null,
    createdAt: "2026-12-01T18:00:00.000Z", editedAt: null,
  };

  it("reads a Take and names its author the way others see it", () => {
    const t = toTake(take)!;
    expect(t).toMatchObject({ id: take.id, overall: 4.5, text: "Great nyama choma.", verification: { level: "v2", badge: null } });
    expect(byline(t)).toBe("Asha");
    expect(byline(toTake({ ...take, author: null, formerUser: true })!)).toBe("Former user");
    expect(byline(toTake({ ...take, author: { ...take.author, firstName: null } })!)).toBe("@made_up");
  });

  it("refuses a broken Take", () => {
    expect(toTake(null)).toBeNull();
    expect(toTake({ ...take, overall: "4" })).toBeNull();
    expect(toTake({ ...take, id: 7 })).toBeNull();
  });

  it("reads ratings, with or without a Friends row", () => {
    const r = toRatings({ placeId: take.target.placeId, tonightly: { state: "rated", label: "4.2", rating: 4.2, count: 12, verifiedShare: 0.5, byLevel: {}, spread: {}, criteria: [] }, friends: null, removedForRules: null, howRatingsWork: "x" })!;
    expect(r.tonightly).toEqual({ state: "rated", label: "4.2", rating: 4.2, count: 12 });
    expect(r.friends).toBeNull();
    expect(toRatings({ tonightly: { state: "odd" } })).toBeNull();
    expect(stars(4.24)).toBe("4.0");
    expect(stars(4.26)).toBe("4.5");
  });
});

describe("privacy route readers", () => {
  it("accepts the deletion status the API sends and nothing else", () => {
    expect(isDeletionStatus({ scheduled: false, deleteAt: null, keepTakes: false, dueBy: null })).toBe(true);
    expect(isDeletionStatus({ scheduled: true, deleteAt: "2026-12-09T10:00:00.000Z", keepTakes: true, dueBy: "2026-12-10" })).toBe(true);
    expect(isDeletionStatus({ scheduled: "yes" })).toBe(false);
    expect(isDeletionStatus(null)).toBe(false);
  });
});
