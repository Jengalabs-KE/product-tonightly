// pui03 round 1, #16: the contrast test's two derived colours must be the ones the stylesheets really give.
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { expect, it } from "vitest";

const read = (file: string) => readFileSync(resolve(import.meta.dirname, file), "utf8");

it("#16 the contrast test types no --fill or --photo-glass strength by hand", () => {
  const source = read("exploreCard.test.tsx");
  expect(source).not.toMatch(/withAlpha\([^)]*,\s*0?\.\d+\)/);
  expect(source).toContain("tokens.css");
  expect(source).toMatch(/--photo-glass/);
});
