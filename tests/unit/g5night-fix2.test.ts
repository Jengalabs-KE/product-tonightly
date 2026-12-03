import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const src = readFileSync(new URL("../../design/prototype-v2/screens-night.js", import.meta.url), "utf8");
const block = (name: string) => {
  const i = src.indexOf(`screen('${name}'`);
  expect(i, name).toBeGreaterThan(-1);
  const j = src.indexOf("\nscreen('", i + 5);
  return src.slice(i, j > -1 ? j : undefined);
};

describe("g5night fix2 (review round 2 majors)", () => {
  it("safety report has its own end, not the listing-fix one", () => {
    expect(src).toContain("go: 'report-safety-sent'");
    expect(src).not.toMatch(/Send to our safety team', \{ go: 'report-sent'/);
    const b = block("report-safety-sent");
    expect(b).toContain("within 2 hours, day or night");
    expect(b).toContain("Someone made me feel unsafe");
    expect(b).toContain("never tell the venue who reported");
    expect(b).toContain("Call 999");
    expect(b).not.toContain("48 hours");
    expect(b).not.toContain("Wrong hours");
  });
  it("safety form starts with no reason ticked and a disabled send", () => {
    expect(src).toContain("check: t === picked");
    expect(src).toContain("safetyForm(null)");
    expect(src).toContain("{ disabled: true }");
  });
  it("night-empty leads with the Kanzi Rooftop card and no ambient wash", () => {
    const b = block("night-empty");
    expect(b).not.toContain("n-amb-soft");
    expect(b).toContain("Free table for 4 · 8:30pm · 3 friends free");
    expect(b).toContain("go: 'new-plan'");
    expect(b).not.toContain("emptyState(");
  });
  it("party-new name is a white row in Details; chip-in sub is short", () => {
    const b = block("party-new");
    expect(b).toContain('placeholder="Name your party"');
    expect(b).not.toContain("field({ label: 'Name'");
    expect(b).toContain("Cake and drinks · goal 25,000");
    expect(b).not.toContain("target KSh");
  });
});
