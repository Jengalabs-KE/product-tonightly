/** Screen claim U30: a place nobody checked is dated by its source, never "Checked". Made-up places only. */
import { describe, expect, it } from "vitest";
import { toCard } from "../app/(consumer)/ask/model";
import { readAnswer } from "@/src/consumer/lib/ask";

const NOW = new Date("2026-12-10T12:00:00Z");
const option = (freshness: Record<string, unknown>) => ({
  refId: "11111111-1111-4111-8111-111111111111", origin: "database", kind: "place", title: "Test Grill", why: "", trust: "found", freshness,
  sources: [{ url: "/places/11111111-1111-4111-8111-111111111111", label: "OpenStreetMap", seenAt: "2026-12-10T09:00:00Z" }], cautions: [], actions: [],
});

describe("nobody checked it", () => {
  it("says so, with the source's date, and no 'checked' anywhere", () => {
    const answer = readAnswer({ kind: "options", runId: "r", message: "", options: [option({ checkedAt: "2026-12-03T09:00:00Z", label: "not checked yet, seen in a source 3 Dec", seenOnly: true })] });
    if (answer?.kind !== "options") throw new Error("no options");
    const card = toCard(answer.options[0]!, NOW)!;
    expect(card.proof.text).toBe("Not checked yet, seen in a source 3 Dec · OpenStreetMap");
    expect(card.proof.text).not.toMatch(/Checked|just now|ago/);
  });
  it("a checked place still says when", () => {
    const card = toCard(option({ checkedAt: "2026-12-10T09:00:00Z", label: "checked 3h ago" }) as never, NOW)!;
    expect(card.proof.text).toMatch(/^Checked 3h ago · /);
  });
});
