// pexm-p1: the queue card says why a person is asked. Made-up records only.
import * as React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { QueueBench, type BenchItem } from "../../src/components/QueueBench.tsx";
import { askReasons, parseEvidence } from "../../src/lib/queue.ts";

// The component renders with React in scope here (see trending.test.tsx).
(globalThis as { React?: unknown }).React = React;

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: () => {} }) }));
vi.mock("../../src/server/actions.ts", () => ({ runAdminAction: vi.fn() }));

const NOTES = [
  "new source partner:mtaa (0 of 20 checks)",
  "possible duplicate of partner_0123456789ab (score 0.75): sources disagree on the address (Westlands Road or Ngong Road); same ticket link",
];

const item = (evidence: unknown): BenchItem => ({
  id: "q1", kind: "event", state: "open", decision: null, decided_at: null, fields: { title: "Quiz Night" },
  evidence: parseEvidence(evidence), reason_codes: ["mid_confidence"], urgent: false, due_by: "2026-12-09T10:00:00Z",
  starts_at: null, confidence: 0.7, confidence_parts: null, match_id: null, match_score: null, match: null,
  assigned_to: null, fetched_at: null,
  source: { name: "Mtaa (example)", type: "partner", url: null, risk_tier: 1, reliability: 0.8, human_only: false, stopped: false },
  stats: null,
});

const card = (evidence: unknown) =>
  renderToStaticMarkup(<QueueBench item={item(evidence)} nextId={null} prevId={null} position={1} total={1} myId="s1" />);

describe("why a person is asked", () => {
  it("is on the card, in words, without record ids", () => {
    const html = card({ notes: NOTES });
    expect(html).toContain("Why a person is asked");
    expect(html).toContain("may be the same event as another record: sources disagree on the address (Westlands Road or Ngong Road)");
    expect(html).toContain("new source partner:mtaa (0 of 20 checks)");
    expect(html).not.toContain("partner_0123456789ab");
  });

  it("names a live listing question and never repeats a line", () => {
    expect(askReasons(["same event as a live listing? the start times differ", "same event as a live listing? the start times differ"]))
      .toEqual(["may be a listing we already have: the start times differ"]);
  });

  it("leaves the card as it was when the writer gave no reason", () => {
    expect(card({})).not.toContain("Why a person is asked");
    expect(card({ notes: [1, ""] })).not.toContain("Why a person is asked");
  });
});
