// pf18-fix2: the note on a find that may be something we took down is a warning at the top of the queue item.
import * as React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { parseEvidence } from "../../src/lib/queue.ts";

(globalThis as { React?: unknown }).React = React;
vi.mock("server-only", () => ({}));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push() {}, refresh() {} }) }));
vi.mock("../../src/server/actions.ts", () => ({ runAdminAction: vi.fn() }));
const { QueueBench } = await import("../../src/components/QueueBench.tsx");

function page(evidence: unknown): string {
  return renderToStaticMarkup(
    <QueueBench
      myId="me" nextId={null} prevId={null} position={1} total={1}
      item={{
        id: "q1", kind: "place", state: "open", decision: null, decided_at: null, fields: { name: "Made-up Lounge" },
        evidence: parseEvidence(evidence), reason_codes: ["mid_confidence"], urgent: false, due_by: "2027-02-05T09:00:00Z",
        starts_at: null, confidence: 0.8, confidence_parts: null, match_id: null, match_score: null, match: null, assigned_to: null,
        fetched_at: null, stats: null,
        source: { name: "Made-up source", type: null, url: null, risk_tier: null, reliability: null, human_only: null, stopped: null },
      }}
    />,
  );
}

describe("notes on a queue item", () => {
  it("shows them above the facts and the Approve button", () => {
    const note = "may be a removed listing: check before publishing";
    const html = page({ notes: [note] });
    expect(html).toContain(note);
    expect(html.indexOf(note)).toBeLessThan(html.indexOf('data-testid="fields"'));
    expect(html.indexOf(note)).toBeLessThan(html.indexOf('data-testid="approve"'));
  });
  it("shows no warning without a note", () => {
    expect(page({})).not.toContain('data-testid="notes"');
  });
});
