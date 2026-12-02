// Run: node --test tests/prototype-discover.test.mjs
import { readFileSync } from "node:fs";
import test from "node:test";
import assert from "node:assert/strict";

const src = readFileSync(new URL("../design/prototype-v2/screens-discover.js", import.meta.url), "utf8");

test("filters: 'Hide places that can't confirm' is on, locked, and says why", () => {
  const row = src.split("\n").find((l) => l.includes("title: 'Hide places that can’t confirm'")) ?? "";
  assert.ok(row.includes("On because Peanuts is set to Severe · change in Tune Tilly"));
  assert.ok(row.includes("toggle(true, { disabled: true })"));
  assert.ok(!row.includes("sw: false"));
});
test("menu: the unconfirmed kebab is hidden and counted", () => {
  assert.ok(!src.includes("Chicken malai kebab"));
  assert.ok(src.includes("8 dishes hidden: 7 with peanuts or shellfish, 1 not confirmed"));
});
