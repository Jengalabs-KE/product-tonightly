// scripts/design/check-taste.mjs: finds each pattern in a sample, passes a clean sample,
// --strict fails on a hit, and scans apps and packages in under 5 seconds.
import { spawnSync } from "node:child_process";
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { afterAll, describe, expect, it } from "vitest";

const root = resolve(__dirname, "../..");
const script = resolve(root, "scripts/design/check-taste.mjs");
const run = (args: string[]) => spawnSync(process.execPath, [script, ...args], { cwd: root, encoding: "utf8" });

const dir = mkdtempSync(join(tmpdir(), "check-taste-"));
afterAll(() => rmSync(dir, { recursive: true, force: true }));

const bad = join(dir, "bad");
const clean = join(dir, "clean");
mkdirSync(bad);
mkdirSync(clean);
writeFileSync(join(bad, "motion.tsx"), [
  "Animated.loop(Animated.timing(v, { toValue: 1, duration: 240 })).start();",
  "Animated.timing(v, { toValue: 1, duration: 300, useNativeDriver: true });",
  'export const A = () => <Button variant="glow">Go</Button>;',
  'const s = { textTransform: "uppercase" };',
  'export const B = () => <p>Tonightly</p>;',
  'const t = "Source not recorded";',
].join("\n"));
writeFileSync(join(bad, "look.css"), [
  ".x { animation: spin 1s linear infinite; }",
  ".btn-main { background: linear-gradient(90deg, red, blue); }",
  ".y { text-transform: uppercase; }",
].join("\n"));
writeFileSync(join(clean, "ok.tsx"), [
  "Animated.timing(v, { toValue: 1, duration: 180, useNativeDriver: true }).start();",
  'export const A = () => <Button variant="primary">Plansy</Button>;',
].join("\n"));
writeFileSync(join(clean, "ok.css"), ".x { transition: opacity 120ms ease; }\n.card { background: linear-gradient(#000, #111); }\n");
mkdirSync(join(clean, "node_modules"));
writeFileSync(join(clean, "node_modules", "skip.css"), ".z { animation: a 1s infinite; }\n");

type Report = { total: number; byRule: Record<string, number> };

describe("check-taste.mjs", () => {
  it("finds each pattern in a sample", () => {
    const r = run(["--json", bad]);
    expect(r.status).toBe(0);
    const j = JSON.parse(r.stdout) as Report;
    expect(j.byRule.loop).toBe(2);
    expect(j.byRule.duration).toBeGreaterThanOrEqual(1);
    expect(j.byRule.glow).toBe(1);
    expect(j.byRule["gradient-button"]).toBe(1);
    expect(j.byRule.uppercase).toBe(2);
    expect(j.byRule["banned-copy"]).toBe(2);
  });
  it("passes a clean sample and skips node_modules", () => {
    const r = run(["--json", "--strict", clean]);
    expect(r.status).toBe(0);
    expect((JSON.parse(r.stdout) as Report).total).toBe(0);
  });
  it("--strict exits non-zero on any hit; plain mode exits 0", () => {
    expect(run(["--strict", bad]).status).not.toBe(0);
    expect(run([bad]).status).toBe(0);
  });
  it("scans apps and packages in under 5 seconds", () => {
    const t = Date.now();
    const r = run(["apps", "packages"]);
    expect(r.status).toBe(0);
    expect(Date.now() - t).toBeLessThan(5000);
  });
});
