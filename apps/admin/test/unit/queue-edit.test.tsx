// pwfix-money: in the queue editor a price is typed in shillings and a time in Nairobi time, as the page shows them.
import * as React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { EDITABLE, changedEdits, coerceEdit, editText, parseEvidence } from "../../src/lib/queue.ts";
import { money } from "../../src/lib/format.ts";

(globalThis as { React?: unknown }).React = React;
vi.mock("server-only", () => ({}));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push() {}, refresh() {} }) }));
vi.mock("../../src/server/actions.ts", () => ({ runAdminAction: vi.fn() }));
const { FieldEditor, QueueBench } = await import("../../src/components/QueueBench.tsx");

const EVENT = {
  title: "Made-up night", category: "music", starts_at: "2026-12-25T16:30:41.642Z", ends_at: "2026-12-25T21:30:00+00:00",
  price_from_minor: 520_000, currency: "KES", age_limit: 18,
};

describe("a price in the queue editor", () => {
  it.each(["price_from_minor", "price_per_head_minor"])("%s: shillings typed are stored as cents", (field) => {
    expect(coerceEdit(field, "5200")).toBe(520_000);
    expect(coerceEdit(field, "2,100")).toBe(210_000);
    expect(coerceEdit(field, "99.50")).toBe(9_950);
    expect(coerceEdit(field, "0")).toBe(0);
    expect(() => coerceEdit(field, "free")).toThrow();
  });
  it.each(["price_from_minor", "price_per_head_minor"])("%s: the box shows shillings, and what is typed is what the page says", (field) => {
    expect(editText(field, 520_000)).toBe("5200");
    expect(editText(field, "520000")).toBe("5200");
    expect(editText(field, 0)).toBe("0");
    expect(editText(field, null)).toBe("");
    expect(money(coerceEdit(field, "5200") as number)).toBe("KSh 5,200");
    expect(coerceEdit(field, editText(field, 9_950))).toBe(9_950);
  });
});

describe("a time in the queue editor", () => {
  it.each(["starts_at", "ends_at"])("%s: the box shows Nairobi time, and changing the hour keeps it Nairobi time", (field) => {
    expect(editText(field, "2026-12-25T16:30:41.642Z")).toBe("2026-12-25T19:30");
    expect(editText(field, "2026-12-25T21:30:00+00:00")).toBe("2026-12-26T00:30"); // after midnight it is the next day
    expect(coerceEdit(field, editText(field, "2026-12-25T16:30:41.642Z").replace("19:30", "20:00"))).toBe("2026-12-25T17:00:00.000Z");
  });
  it("a time typed with a space or with seconds is Nairobi time too", () => {
    for (const v of ["2026-12-25 20:00", "2026-12-25T20:00:00", "2026-12-25T20:00:00.000"]) expect(coerceEdit("starts_at", v)).toBe("2026-12-25T17:00:00.000Z");
  });
  it("a zone that is typed is kept", () => {
    expect(coerceEdit("starts_at", "2026-12-25T20:00Z")).toBe("2026-12-25T20:00:00.000Z");
    expect(coerceEdit("starts_at", "2026-12-25T20:00+03:00")).toBe("2026-12-25T17:00:00.000Z");
  });
  it("a day with no time is refused, not read as three in the morning", () => {
    expect(() => coerceEdit("starts_at", "2026-12-25")).toThrow(/time/);
    expect(() => coerceEdit("ends_at", "2026-12-25 8pm")).toThrow(/time/);
  });
});

describe("every other field", () => {
  const plain = new Set(["price_from_minor", "price_per_head_minor", "starts_at", "ends_at"]);
  const typed: Record<string, [string, unknown]> = {
    age_limit: ["18", 18], price_band: ["3", 3], opens_on: ["2027-03-05", "2027-03-05"], effective_date: ["2027-03-05", "2027-03-05"],
    valid_from: ["2027-03-05", "2027-03-05"], valid_to: ["2027-03-31", "2027-03-31"], phone: ["+254 700 000 000", "+254 700 000 000"],
  };
  const others = [...new Set(Object.values(EDITABLE).flat())].filter((f) => !plain.has(f));
  it.each(others)("%s is kept as typed: no cents, no time zone", (field) => {
    const [text, value] = typed[field] ?? ["Made-up words", "Made-up words"];
    expect(coerceEdit(field, text)).toBe(value);
    expect(editText(field, value)).toBe(text);
  });
});

describe("what is sent", () => {
  it("only what changed: typing the same text back is no edit", () => {
    expect(changedEdits(EVENT, { price_from_minor: "5200", starts_at: "2026-12-25T19:30", title: "Made-up night" })).toEqual({});
    expect(changedEdits(EVENT, { price_from_minor: "6000", starts_at: "2026-12-25T20:00", title: " " })).toEqual({
      price_from_minor: 600_000, starts_at: "2026-12-25T17:00:00.000Z",
    });
    expect(changedEdits({}, { price_from_minor: "700" })).toEqual({ price_from_minor: 70_000 });
  });
});

describe("the editor on the page", () => {
  const box = (field: string, value: unknown, currency?: unknown) =>
    renderToStaticMarkup(<FieldEditor field={field} value={value} currency={currency} onText={() => {}} />);
  it("the boxes hold shillings and Nairobi time, and say so", () => {
    expect(box("price_from_minor", 520_000)).toContain('value="5200"');
    expect(box("price_from_minor", 520_000)).toContain("In shillings (KSh)");
    expect(box("price_from_minor", 5_000, "USD")).toContain("In USD");
    expect(box("starts_at", EVENT.starts_at)).toContain('value="2026-12-25T19:30"');
    expect(box("starts_at", EVENT.starts_at)).toContain("Nairobi time");
    expect(box("title", "Made-up night")).not.toContain("time");
  });
  /** pxwalk14 round 1, minor 4. */
  it("a fact kept as a code is chosen from a list, in words, and the code is what is sent", () => {
    const list = (value: unknown, add = false) => renderToStaticMarkup(<FieldEditor field="category" value={value} add={add} words={{ hospitality: "Stays", food: "Food" }} onText={() => {}} />);
    expect(list("hospitality")).toContain('<option value="hospitality" selected="">Stays</option>');
    expect(list("hospitality")).not.toContain("<input");
    expect(list("made_up_code")).toContain('<option value="made_up_code" selected="">made up code</option>');
    expect(list(null)).toContain('<option value="" selected="">—</option>');
    expect(list(undefined, true)).toContain('<option value="" selected="">—</option>');
    expect(changedEdits({ category: "hospitality" }, { category: "food" })).toEqual({ category: "food" });
    expect(changedEdits({ category: "hospitality" }, { category: "hospitality" })).toEqual({});
  });
  it("before editing, the price reads as money, not as cents", () => {
    const html = renderToStaticMarkup(
      <QueueBench
        myId="me" nextId={null} prevId={null} position={1} total={1}
        item={{
          id: "q1", kind: "event", state: "open", decision: null, decided_at: null, fields: EVENT, evidence: parseEvidence({}),
          reason_codes: [], urgent: false, due_by: "2026-12-24T09:00:00Z", starts_at: EVENT.starts_at, confidence: 0.8,
          confidence_parts: null, match_id: null, match_score: null, match: null, assigned_to: null, fetched_at: null, stats: null,
          source: { name: "Made-up source", type: null, url: null, risk_tier: null, reliability: null, human_only: null, stopped: null },
        }}
      />,
    );
    expect(html).toContain("KSh 5,200");
    expect(html).not.toContain("520000");
  });
});
