/**
 * The Editorial screen (ps29), rendered with made-up data and no database: it shows the count against
 * 10 to 20, a form to add each place with its reason, a remove form on each pick, and Publish only
 * when the month is ready. A published month below 10 keeps showing and the page warns the curator.
 * The console's one door then sends the add, remove and publish to the database.
 */
import * as React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { PickRow, PlaceRow } from "../../src/editorial/data.ts";
import { editorialMonth } from "../../src/editorial/rules.ts";

(globalThis as { React?: unknown }).React = React;

const AREA = "00000000-0000-4000-8000-0000000ea001";
const CITY = "00000000-0000-4000-8000-0000000ec001";
const MONTH = editorialMonth(new Date());
const recent = new Date(Date.now() - 3 * 86_400_000).toISOString();

const state = vi.hoisted(() => ({
  roles: ["curator"] as string[],
  picks: [] as unknown[],
  places: [] as unknown[],
  candidates: [] as unknown[],
  sent: [] as { name: string; input: unknown }[],
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: () => undefined, push: () => undefined }),
  notFound: () => {
    throw new Error("NEXT_NOT_FOUND");
  },
  redirect: (to: string) => {
    throw new Error(`NEXT_REDIRECT ${to}`);
  },
}));
vi.mock("next/cache", () => ({ revalidatePath: () => undefined }));
vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => undefined, set: () => undefined, delete: () => undefined }) }));
vi.mock("next/link", () => ({ default: ({ href, children }: { href: string; children: unknown }) => <a href={href}>{children as never}</a> }));
vi.mock("../../src/server/session.ts", () => ({
  requireStaff: async () => ({ userId: "00000000-0000-4000-8000-0000000000a1", firstName: "Test", roles: state.roles, accessToken: "t", aal: "aal2" }),
}));
vi.mock("../../src/editorial/data.ts", () => ({
  areaList: async () => [{ id: AREA, name: "Fixture Area", slug: "fixture-area", city_id: CITY }],
  cityTimeZone: async () => "Africa/Nairobi",
  picksFor: async () => state.picks,
  placesByIds: async (_s: unknown, ids: string[]) => (state.places as PlaceRow[]).filter((p) => ids.includes(p.id)),
  searchPlaces: async () => state.candidates,
}));
// The door's transport: record what the screen's buttons would send to the API.
vi.mock("../../src/server/api/index.ts", () => ({
  runAction: async (_staff: unknown, name: string, input: unknown) => {
    state.sent.push({ name, input });
    return { ok: true, result: null };
  },
}));

const { default: EditorialPage } = await import("../../app/(console)/editorial/page.tsx");
const { runAdminAction } = await import("../../src/server/actions.ts");

const place = (n: number, over: Partial<PlaceRow> = {}): PlaceRow => ({
  id: `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`,
  name: `Fixture Place ${n}`,
  area_id: AREA,
  listing_status: "live",
  status: "open",
  last_verified: recent,
  locality: "Fixture Area",
  category: "food",
  ...over,
});
const pick = (n: number, published = false): PickRow => ({
  id: `00000000-0000-4000-8000-0000000f${String(n).padStart(4, "0")}`,
  place_id: place(n).id,
  reason: `Fixture reason number ${n} for this month.`,
  position: n,
  published,
  published_at: published ? new Date().toISOString() : null,
});

async function render(sp: Record<string, string> = { area: AREA, month: MONTH }): Promise<string> {
  return renderToStaticMarkup(await EditorialPage({ searchParams: Promise.resolve(sp) }));
}

beforeEach(() => {
  state.roles = ["curator"];
  state.picks = [];
  state.places = [];
  state.candidates = [];
  state.sent = [];
});

describe("the Editorial screen", () => {
  it("asks for an area first", async () => {
    const html = await render({});
    expect(html).toContain('data-testid="no-area"');
    expect(html).toContain("Fixture Area");
  });

  it("shows the count against 10 to 20 and offers each live place with a reason field", async () => {
    state.picks = [1, 2, 3].map((n) => pick(n));
    state.places = [1, 2, 3].map((n) => place(n));
    state.candidates = [place(50), place(51, { last_verified: null })];
    const html = await render();
    expect(html).toMatch(/data-testid="count"[^>]*>3 of 10–20 picks/);
    expect(html).toContain("too few picks to publish: 3 of at least 10");
    expect(html).toMatch(/<button type="submit" class="primary" disabled="">Publish<\/button>/);
    // Each pick has its reason and a remove form.
    expect(html.match(/data-testid="pick"/g)).toHaveLength(3);
    expect(html.match(/data-testid="remove"/g)).toHaveLength(3);
    expect(html).toContain("Fixture reason number 2 for this month.");
    // A checked place gets an add form with a reason field; an unchecked one says why not.
    expect(html).toMatch(/data-place="00000000-0000-4000-8000-000000000050" data-eligible="1"/);
    expect(html).toMatch(/<form class="inline-form" data-testid="add"><input required="" minLength="10" maxLength="200"[^>]*name="reason"/);
    expect(html).toContain("Not yet: no person has checked it yet.");
  });

  it("lets the curator publish a full month", async () => {
    state.picks = Array.from({ length: 10 }, (_, i) => pick(i + 1));
    state.places = Array.from({ length: 10 }, (_, i) => place(i + 1));
    const html = await render();
    expect(html).toContain("10 of 10–20 picks");
    expect(html).toContain("Ready to publish.");
    expect(html).toMatch(/<button type="submit" class="primary">Publish<\/button>/);
  });

  it("a full month of 20 offers no more adds", async () => {
    state.picks = Array.from({ length: 20 }, (_, i) => pick(i + 1));
    state.places = Array.from({ length: 20 }, (_, i) => place(i + 1));
    const html = await render();
    expect(html).toContain('data-testid="full"');
    expect(html).not.toContain('data-testid="candidates"');
  });

  it("a live month below 10 keeps showing and warns the curator", async () => {
    state.picks = Array.from({ length: 9 }, (_, i) => pick(i + 1, true));
    state.places = Array.from({ length: 9 }, (_, i) => place(i + 1));
    const html = await render();
    expect(html).toContain("This month is live in the app.");
    expect(html).toContain('data-testid="below-minimum"');
    expect(html).toContain("It keeps showing; add a replacement soon.");
    expect(html).toContain('data-testid="unpublish"');
  });

  it("is not there for ops or moderators", async () => {
    state.roles = ["ops"];
    await expect(render()).rejects.toThrow("NEXT_NOT_FOUND");
    state.roles = ["moderator"];
    await expect(render()).rejects.toThrow("NEXT_NOT_FOUND");
  });

  it("its add, remove and publish buttons go through the console's one door", async () => {
    const reason = "New rooftop menu, best at sunset.";
    expect((await runAdminAction("editorial.add", { areaId: AREA, month: MONTH, placeId: place(50).id, reason })).ok).toBe(true);
    expect((await runAdminAction("editorial.remove", { pickId: pick(1).id, why: "Closed for good" })).ok).toBe(true);
    expect((await runAdminAction("editorial.publish", { areaId: AREA, month: MONTH })).ok).toBe(true);
    expect(state.sent.map((s) => s.name)).toEqual(["editorial.add", "editorial.remove", "editorial.publish"]);
    expect(state.sent[0]!.input).toEqual({ areaId: AREA, month: MONTH, placeId: place(50).id, reason });
  });
});
