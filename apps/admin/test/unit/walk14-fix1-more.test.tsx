/** pxwalk14 round 1, minors 4 and 9: who sorted a place, and the lists of the queue's editor. Made-up rows. */
import * as React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

(globalThis as { React?: unknown }).React = React;

const h = vi.hoisted(() => ({ kind: null as null | Record<string, unknown> }));
vi.mock("react", async (original) => {
  const real = await original<typeof React>();
  // The bench opens in its editor.
  return { ...real, useState: (init: unknown) => real.useState(init === "view" ? "edit" : init) };
});
vi.mock("server-only", () => ({}));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push() {}, refresh() {} }) }));
vi.mock("../../src/server/actions.ts", () => ({ runAdminAction: vi.fn() }));
vi.mock("../../src/server/supabase.ts", () => ({
  staffClient: () => ({ from: (table: string) => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: table === "place_kinds" ? h.kind : null, error: null }) }) }) }) }),
}));

const { sortedByOther } = await import("../../src/server/data.ts");
const { QueueBench } = await import("../../src/components/QueueBench.tsx");
const { parseEvidence } = await import("../../src/lib/queue.ts");

const ID = "11111111-1111-4111-8111-111111111111";
const me = { userId: "me", firstName: "Wairimu", roles: ["curator" as const], accessToken: "t", aal: "aal1" };

describe("who sorted a place that is no longer waiting", () => {
  it.each([
    ["another member of staff", { method: "person", decided_by: "other" }, true],
    ["you, in another window", { method: "person", decided_by: "me" }, false],
    ["the sorting job", { method: "mapped", decided_by: null }, false],
    ["nobody: the place was removed", null, false],
  ])("%s", async (_who, kind, other) => {
    h.kind = kind;
    expect(await sortedByOther(me, ID)).toBe(other);
  });
});

describe("the queue's editor", () => {
  const editor = (kind: string, fields: Record<string, unknown>) =>
    renderToStaticMarkup(
      <QueueBench
        myId="me" nextId={null} prevId={null} position={1} total={1}
        item={{
          id: ID, kind, state: "open", decision: null, decided_at: null, fields, evidence: parseEvidence({}), reason_codes: [], urgent: false,
          due_by: "2027-03-01T09:00:00Z", starts_at: null, confidence: 0.8, confidence_parts: null, match_id: null, match_score: null, match: null,
          assigned_to: null, fetched_at: null, stats: null,
          source: { name: "Made-up source", type: null, url: null, risk_tier: null, reliability: null, human_only: null, stopped: null },
        }}
      />,
    );
  const list = (html: string, field: string) => new RegExp(`<select[^>]*name="edit-${field}".*?</select>`).exec(html)?.[0] ?? "";

  it("offers lists for category, status, how to book and kind of change", () => {
    const place = editor("place", { name: "Made-up Cafe", category: "hospitality" });
    expect(list(place, "category")).toContain('<option value="hospitality" selected="">Stays</option>');
    expect(list(place, "category")).toContain(">Everyday<");
    expect(list(place, "status")).toContain(">closed for good<");
    expect(list(place, "booking_method")).toContain(">by phone<");
    expect(place).toMatch(/<input[^>]*name="edit-subcategory"/);
    expect(list(editor("venue_change", { type: "closure_temporary" }), "type")).toContain('selected="">Closed for now<');
  });

  it("does not offer an event the category it may not have", () => {
    const event = editor("event", { title: "Made-up night", category: "nightlife" });
    expect(list(event, "category")).toContain(">Nightlife<");
    expect(list(event, "category")).not.toContain("Everyday");
    expect(list(event, "status")).toContain(">sold out<");
  });
});
