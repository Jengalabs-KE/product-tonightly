import { existsSync, readFileSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { buildWorld, isFakePhone } from "@tonightly/fixtures";
import { FLOWS, stem } from "../e2e/flows.js";

const root = join(dirname(fileURLToPath(import.meta.url)), "..", "e2e");
const world = buildWorld();

describe("flow catalogue", () => {
  it("lists F-1 to F-12 once each", () => {
    expect(FLOWS.map((f) => f.id)).toEqual(Array.from({ length: 12 }, (_, i) => `F-${i + 1}`));
  });

  it("runs F-1 to F-9 on mobile, and every flow on at least one surface", () => {
    for (const f of FLOWS) {
      expect(f.mobile, f.id).toBe(Number(f.id.slice(2)) <= 9);
      expect(f.web.length + (f.mobile ? 1 : 0), f.id).toBeGreaterThan(0);
      expect(f.steps.length, f.id).toBeGreaterThan(0);
      for (const w of f.waitsFor) expect(w, f.id).toMatch(/^B\d{2}$/);
    }
  });

  it("covers the guest, venue and admin surfaces", () => {
    const surfaces = new Set(FLOWS.flatMap((f) => f.web));
    expect([...surfaces].sort()).toEqual(["admin", "guest", "venue", "web"]);
  });
});

describe("Playwright specs", () => {
  it("has one spec per flow and surface, and no strays", () => {
    const expected = new Set(FLOWS.flatMap((f) => f.web.map((s) => `${s}/${stem(f)}.spec.ts`)));
    const actual = new Set(["web", "guest", "venue", "admin"].flatMap((s) => readdirSync(join(root, "web", "specs", s)).map((n) => `${s}/${n}`)));
    expect([...actual].sort()).toEqual([...expected].sort());
    for (const f of FLOWS) for (const s of f.web) {
      expect(readFileSync(join(root, "web", "specs", s, `${stem(f)}.spec.ts`), "utf8")).toContain(`pendingFlow("${f.id}", "${s}"`);
    }
  });
});

describe("Maestro flows", () => {
  const dir = join(root, "mobile", "flows");

  it("has one pending flow per mobile flow", () => {
    const mobile = FLOWS.filter((f) => f.mobile);
    expect(readdirSync(dir).sort()).toEqual(mobile.map((f) => `${stem(f)}.yaml`).sort());
    for (const f of mobile) {
      const y = readFileSync(join(dir, `${stem(f)}.yaml`), "utf8");
      expect(y).toMatch(/tags:\n {2}- pending\n {2}- F-\d+/);
      expect(y).toContain(`- ${f.id}\n`);
    }
    expect(readFileSync(join(root, "mobile", "config.yaml"), "utf8")).toMatch(/excludeTags:\n\s+- pending/);
    expect(existsSync(join(root, "mobile", "subflows", "sign-in.yaml"))).toBe(true);
  });

  it("signs in only as the fixture person it names", () => {
    for (const name of readdirSync(dir)) {
      const y = readFileSync(join(dir, name), "utf8");
      const phone = y.match(/PHONE: "([^"]+)"/)![1]!;
      expect(isFakePhone(phone), name).toBe(true);
      const user = world.tables.users.find((u) => u.phone === phone)!;
      expect(user, name).toBeDefined();
      expect(y, name).toContain(user.fixture_key);
    }
  });
});
