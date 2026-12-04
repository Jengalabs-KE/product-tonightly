import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { scanFolders, scannedFiles } from "@/src/shell/__tests__/kitScan";

const SRC = join(__dirname, "..", "..", "..", "..");
const APP = join(SRC, "..", "app");

describe("the crew ideas files follow the kit rules", () => {
  it("import only the v2 kit, with no hand-written colour, font size, radius or off-scale spacing", () => {
    const files = scannedFiles(["features/suggest/crew"], SRC);
    expect(files.length).toBeGreaterThanOrEqual(8);
    const found = scanFolders(["features/suggest/crew"], { root: SRC });
    expect(found.map((f) => `${f.file}:${f.line} ${f.rule}: ${f.text}`)).toEqual([]);
  });

  it("the route file only mounts the screen", () => {
    const file = join(APP, "crew", "[crewId]", "index.tsx");
    expect(existsSync(file)).toBe(true);
    expect(readFileSync(file, "utf8").trim()).toBe('export { CrewScreen as default } from "@/src/features/suggest/crew";');
  });

  it("names no AI vendor in the files (decision 146)", () => {
    for (const f of scannedFiles(["features/suggest/crew"], SRC)) expect(readFileSync(join(SRC, f), "utf8")).not.toMatch(/claude|anthropic/i);
  });
});
