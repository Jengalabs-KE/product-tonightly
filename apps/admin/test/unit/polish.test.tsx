import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import type { StaffRole } from "../../src/contract/admin.ts";
import type { HomeCounts } from "../../src/server/data.ts";
import { EMPTY } from "../../src/components/Empty.tsx";
import { TodayGroups } from "../../src/components/TodayGroups.tsx";
import { todayGroups } from "../../src/components/today-groups.ts";

/**
 * The admin console polish (pdes12 fix1): the name, brand v2, sentence case, Today in groups,
 * a useful line in every empty table, and the queue filter row. Made-up counts, no database.
 */
const ADMIN = new URL("../..", import.meta.url).pathname;
const read = (p: string) => readFileSync(join(ADMIN, p), "utf8");

const state = { roles: ["curator"] as StaffRole[], queue: [] as unknown[], spots: [] as unknown[], places: [] as unknown[] };

vi.mock("next/link", () => ({ default: (p: { href: string; className?: string; children?: unknown }) => <a href={p.href} className={p.className}>{p.children as never}</a> }));
vi.mock("next/navigation", () => ({ usePathname: () => "/queue", notFound: () => undefined, useRouter: () => ({ push: () => undefined, refresh: () => undefined }) }));
vi.mock("@/src/server/session.ts", () => ({
  requireStaff: async () => ({ userId: "u1", firstName: "Rehema", roles: state.roles, accessToken: "t", aal: "aal1" }),
}));
vi.mock("@/src/server/data.ts", () => ({
  queueList: async () => state.queue,
  spotChecksOpen: async () => state.spots,
  placeSearch: async () => state.places,
}));
vi.mock("@/app/(console)/queue/DiscoveryPanel.tsx", () => ({ DiscoveryPanel: () => null }));

function walk(dir: string, skip: Set<string>, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    if (skip.has(name)) continue;
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p, skip, out);
    else out.push(p);
  }
  return out;
}

describe("the name", () => {
  it("is Plansy: no visible 'Tonightly' is left in the app, its screens, titles or description", () => {
    const skip = new Set(["node_modules", ".next", "test", "test-results", "playwright-report", "shots", ".env.local"]);
    // Code names stay: @tonightly/ packages, tonightly.test fixture emails, tonightly.* settings and container names.
    const allowed = /@tonightly\/|tonightly\.test|supabase_db_tonightly|tonightly\.source|tonightly\.admin_listing|TONIGHTLY_|product-tonightly/g;
    const hits = walk(ADMIN, skip)
      .filter((f) => /\.(tsx?|css)$/.test(f) && !/(^|\/)e2e\//.test(f.slice(ADMIN.length)))
      .filter((f) => /tonightly/i.test(readFileSync(f, "utf8").replace(allowed, "")));
    expect(hits).toEqual([]);
    expect(read("app/layout.tsx")).toContain('default: "Plansy admin"');
    expect(read("app/(console)/layout.tsx")).toContain("Plansy admin");
    expect(read("app/sign-in/page.tsx")).toContain("<h1>Plansy admin</h1>");
    expect(JSON.parse(read("package.json")).description).toMatch(/^Plansy admin console/);
    expect(read("src/components/QueueBench.tsx")).toContain("Hello, this is Plansy.");
  });
});

describe("brand v2", () => {
  const css = read("app/globals.css");
  const layout = read("app/layout.tsx");

  it("takes the page background and selection from the v2 tokens, light and dark", () => {
    expect(layout).toContain('import "@tonightly/ui-web/v2.css"');
    expect(layout).toContain('className="p2 p2-system"');
    expect(JSON.parse(read("package.json")).dependencies["@tonightly/ui-web"]).toBe("workspace:*");
    expect(css).toContain("body { background: var(--bg);");
    // Selected nav: soft fill, readable label, no solid pill.
    expect(css).toMatch(/\.nav a\[aria-current="page"\] \{ background: var\(--primary-soft\); color: var\(--primary-text\); \}/);
    // Table header: no tint. Rows 48, or 56 with a second line.
    expect(css).toMatch(/th \{[^}]*background: none/);
    expect(css).toMatch(/tbody tr \{ height: 48px; \}/);
    expect(css).toMatch(/height: 56px/);
    // Buttons are capsules with a 34 height; in tables the hit area grows to 44.
    expect(css).toMatch(/\.p2 button, \.p2 \.button \{[^}]*border-radius: 999px[^}]*min-height: 34px/);
    expect(css).toMatch(/\.p2 td button::after[^}]*inset: -5px 0/);
    expect(css).toMatch(/\.p2 button\.ghost/);
  });

  it("has no v1 tokens import, no v1 Dusk mapping, no hand-copied hex colours and no own dark block", () => {
    expect(layout).not.toContain("@tonightly/tokens/tokens.css");
    expect(css).not.toContain("--color-brand-dusk");
    expect(css).not.toMatch(/--accent\s*:/);
    expect(css).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
    expect(css).not.toContain("prefers-color-scheme");
  });

  it("takes the browser theme colour from the v2 tokens", async () => {
    expect(layout).toContain("themes.light.bg");
    expect(layout).toContain("themes.dark.bg");
    const { themes } = await import("@tonightly/tokens/v2");
    expect(themes.light.bg).toBe("#F5F6F8");
    expect(themes.dark.bg).toBe("#17181C");
  });

  it("uses no class name the kit already styles at top level (the kit's `.p2 .empty` once centred our empty lines)", () => {
    const kit = readFileSync(join(ADMIN, "../../packages/ui-web/src/v2/v2.css"), "utf8");
    const kitTop = new Set([...kit.matchAll(/^\.p2 \.([a-zA-Z][\w-]*)/gm)].map((m) => m[1]));
    const ours = new Set([...css.matchAll(/\.([a-zA-Z][\w-]*)/g)].map((m) => m[1]!));
    const clash = [...ours].filter((c) => kitTop.has(c));
    expect(clash).toEqual([]);
  });

  it("keeps the kit's bare button and heading rules from stripping the console's own", () => {
    const css = read("app/globals.css");
    expect(css).toMatch(/\.p2 button, \.p2 \.button \{/);
    expect(css).toMatch(/\.p2 h1, \.p2 h2, \.p2 h3 \{[^}]*margin: 0 0 8px/);
    expect(css).toMatch(/\.p2 p \{ margin: 0 0 8px; \}/);
  });
});

describe("sentence case", () => {
  it("forces no sub-head or other text into capitals", () => {
    expect(read("app/globals.css")).not.toMatch(/text-transform\s*:\s*uppercase/);
    const sources = walk(join(ADMIN, "app"), new Set()).concat(walk(join(ADMIN, "src/components"), new Set()));
    for (const f of sources.filter((x) => /\.(tsx|css)$/.test(x))) {
      expect(readFileSync(f, "utf8"), f).not.toMatch(/textTransform\s*:\s*["']uppercase|text-transform\s*:\s*uppercase/);
    }
  });
});

const FULL: HomeCounts = {
  queueUrgent: 13, queueOpen: 70, takedownsOpen: [{ id: "t1", due_at: "", received_at: "", state: "received", subject: null, legal_notice: false }],
  reportsOpen: 3, appealsOpen: 0, claimsPending: 2, bookingsStuck: 3, breakersTripped: 2, pausesActive: 1,
  sourcesPaused: 1, qualityDuplicates: 4, discoveryAlerts: 2,
};
const ZEROS: HomeCounts = {
  queueUrgent: 0, queueOpen: 0, takedownsOpen: [], reportsOpen: 0, appealsOpen: 0, claimsPending: 0, bookingsStuck: 0, breakersTripped: 0, pausesActive: 0,
  sourcesPaused: 0, qualityDuplicates: 0, discoveryAlerts: 0,
};
// What homeCounts returns for each role: a tile is undefined when the role may not read it.
const MODERATOR: HomeCounts = { reportsOpen: 3, appealsOpen: 0 };
const CURATOR: HomeCounts = {
  queueUrgent: 2, queueOpen: 9, takedownsOpen: [], claimsPending: 0, sourcesPaused: 0, qualityDuplicates: 5, discoveryAlerts: 0,
};

describe("Today in three cards", () => {
  it("founder: Needs a person, Data health, Bookings and agents, holding all twelve tiles", () => {
    const g = todayGroups(FULL);
    expect(g.map((x) => x.title)).toEqual(["Needs a person", "Data health", "Bookings and agents"]);
    expect(g.map((x) => x.tiles.length)).toEqual([6, 3, 3]);
    expect(g[0]!.tiles.map((t) => t.href)).toEqual(["/queue", "/queue", "/claims", "/moderation", "/moderation", "/takedowns"]);
    expect(g[1]!.tiles.map((t) => t.href)).toEqual(["/sources", "/quality", "/queue"]);
    expect(g.every((x) => !x.allZero)).toBe(true);
    expect(g.flatMap((x) => x.tiles).filter((t) => t.alert).map((t) => t.label)).toEqual([
      "Queue items starting within 48 hours", "Takedowns open (24-hour clock)", "Sources paused", "Open discovery alerts",
      "Bookings needing the desk", "Cost breakers not OK today",
    ]);
  });

  it("a moderator sees one card, with no heading for the rest", () => {
    const g = todayGroups(MODERATOR);
    expect(g.map((x) => x.id)).toEqual(["needs"]);
    expect(g[0]!.tiles.map((t) => t.label)).toEqual(["Reports to decide", "Appeals"]);
    const html = renderToStaticMarkup(<TodayGroups counts={MODERATOR} />);
    expect(html).toContain("Needs a person");
    expect(html).not.toContain("Data health");
    expect(html).not.toContain("Bookings and agents");
    expect((html.match(/<h2/g) ?? []).length).toBe(1);
  });

  it("a curator sees two cards and only the tiles it may read", () => {
    const g = todayGroups(CURATOR);
    expect(g.map((x) => x.id)).toEqual(["needs", "health"]);
    expect(g[0]!.tiles.map((t) => t.label)).toEqual(["Queue items starting within 48 hours", "Queue items open", "Venue claims waiting", "Takedowns open (24-hour clock)"]);
    expect(g[1]!.tiles.map((t) => t.label)).toEqual(["Sources paused", "Possible duplicate places", "Open discovery alerts"]);
  });

  it("a role that reads nothing gets no cards", () => {
    expect(todayGroups({})).toEqual([]);
  });

  it("all zeros: every card says All clear with a tick, not a row of zeros", () => {
    const g = todayGroups(ZEROS);
    expect(g).toHaveLength(3);
    for (const x of g) {
      expect(x.allZero).toBe(true);
      expect(x.calm).toBe("All clear");
    }
    const html = renderToStaticMarkup(<TodayGroups counts={ZEROS} />);
    expect(html).not.toContain('class="tile');
    expect((html.match(/data-testid="today-calm-/g) ?? []).length).toBe(3);
    expect((html.match(/class="tick"/g) ?? []).length).toBe(3);
    expect(html).toContain("All clear");
  });

  it("'All clear' counts only the tiles the role can read; zeros beside real work stay quiet, alerts stay red", () => {
    // A moderator with nothing open: one card, all clear, although other cards' tiles are hidden.
    const calm = todayGroups({ reportsOpen: 0, appealsOpen: 0 });
    expect(calm).toHaveLength(1);
    expect(calm[0]!.allZero).toBe(true);
    const html = renderToStaticMarkup(<TodayGroups counts={{ ...ZEROS, queueUrgent: 4, queueOpen: 0 }} />);
    expect(html).not.toContain('data-testid="today-calm-needs"');
    expect(html).toContain('data-testid="today-calm-health"');
    expect(html).toContain('data-testid="today-calm-running"');
    expect(html).toContain('class="tile alert"');
    expect(html).toContain('class="tile zero"');
  });
});

describe("sidebar", () => {
  it("shows no screen codes (X1 to X11), keeps the badge counts", async () => {
    const { Nav } = await import("../../src/components/Nav.tsx");
    const html = renderToStaticMarkup(<Nav screens={["home", "queue", "places", "sources"]} badges={{ queue: 7 }} />);
    expect(html).not.toMatch(/\bX\d{1,2}\b/);
    expect(html).toContain('<span class="badge warn">7</span>');
    expect(html).toContain("Verification queue");
  });
});

describe("empty tables and lists", () => {
  it("every line says what is empty and what comes next, in plain words, and promises no action", () => {
    for (const [key, line] of Object.entries(EMPTY)) {
      expect(line.length, key).toBeGreaterThan(30);
      expect(line, key).toMatch(/^[A-Z]/);
      // Two sentences at least: what is empty, then the next step or when rows appear.
      expect(line.split(/(?<=\.) /).length, key).toBeGreaterThanOrEqual(2);
      expect(line, key).toMatch(/\.$/);
      expect(line.toLowerCase(), key).not.toMatch(/\b(you can|click|press the|tap the)\b/);
    }
  });

  it("Today: every card has an All clear line (tested above); the takedown clocks table is only drawn with rows", () => {
    const page = read("app/(console)/page.tsx");
    expect(page).toContain("c.takedownsOpen.length > 0");
  });

  it("queue: an empty queue says rows will appear, a filtered one says to clear a filter", async () => {
    const { default: Queue } = await import("@/app/(console)/queue/page.tsx");
    state.queue = [];
    state.spots = [];
    const plain = renderToStaticMarkup(await Queue({ searchParams: Promise.resolve({}) }));
    expect(plain).toContain(EMPTY.queue);
    expect(plain).toContain(EMPTY.spotChecks);
    expect(plain).not.toContain(EMPTY.queueFiltered);
    const filtered = renderToStaticMarkup(await Queue({ searchParams: Promise.resolve({ kind: "event" }) }));
    expect(filtered).toContain(EMPTY.queueFiltered);
  });

  it("queue: 'Mine' and its checkbox are one control, built so the label cannot be squeezed to nothing", () => {
    const html = read("app/(console)/queue/page.tsx");
    expect(html).toContain('className="admin-field check"');
    expect(html).not.toMatch(/minWidth: 0, flex: 0/);
    const css = read("app/globals.css");
    expect(css).toMatch(/\.inline-form \.admin-field\.check \{[^}]*flex: none/);
    expect(css).toMatch(/\.inline-form \.admin-field\.check label \{[^}]*white-space: nowrap/);
  });

  it("places: with no filter it lists the recent places; with no result after a search it says to try again", async () => {
    const { default: Places } = await import("@/app/(console)/places/page.tsx");
    state.places = [{ id: "p1", name: "Made-up Cafe", category: "cafe", address: null, status: "verified", listing_status: "live", last_verified: null, is_claimed: false }];
    const recent = renderToStaticMarkup(await Places({ searchParams: Promise.resolve({}) }));
    expect(recent).toContain("Made-up Cafe");
    expect(recent).toContain("edited most recently");
    state.places = [];
    const first = renderToStaticMarkup(await Places({ searchParams: Promise.resolve({}) }));
    expect(first).toContain(EMPTY.placesBeforeSearch);
    const none = renderToStaticMarkup(await Places({ searchParams: Promise.resolve({ q: "zzz" }) }));
    expect(none).toContain(EMPTY.placesNoMatch);
    expect(none).not.toContain(EMPTY.placesBeforeSearch);
    const byListing = renderToStaticMarkup(await Places({ searchParams: Promise.resolve({ listing: "removed" }) }));
    expect(byListing).toContain(EMPTY.placesNoMatch);
  });

  it("no screen still has a bare grey 'No …' or 'Nothing …' line: they all come from the one list", () => {
    const files = walk(join(ADMIN, "app"), new Set()).filter((f) => f.endsWith(".tsx"));
    const bare = /className="muted[^"]*"[^>]*>\s*(No |Nothing )[^<]*</;
    for (const f of files) {
      const src = readFileSync(f, "utf8");
      expect(bare.test(src), f).toBe(false);
      expect(/<td[^>]*colSpan[^>]*className="muted"/.test(src), f).toBe(false);
    }
  });
});
