import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { expect, it } from "vitest";

it("the guest party page links to /party/new so a host can reach it", () => {
  const src = readFileSync(resolve(__dirname, "../_components/GuestParty.tsx"), "utf8");
  expect(src).toContain('href="/party/new"');
});
