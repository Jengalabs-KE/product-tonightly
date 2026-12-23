// PF44: the hours and ratings page must agree with what the repository says about Google Maps public pages.
//
//   node --test scripts/test/hours-and-ratings-page.test.mjs
//
// Reads files only: no database and no network.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const read = (path) => readFileSync(join(ROOT, path), "utf8");
const page = read("docs/quality/HOURS-AND-RATINGS-2026-12-22.md").replace(/\s+/g, " ");
const clearance = JSON.parse(read("services/gmaps/clearance.json"));

describe("the page and the owner's answer on Google Maps public pages", () => {
  it("does not ask again what clearance.json records as answered", () => {
    assert.equal(clearance.owner_decision.date, "2026-12-22");
    for (const stale of [/question for you/i, /until you decide/i, /\(recommended\)/i, /Why A:/]) {
      assert.doesNotMatch(page, stale);
    }
  });

  it("does not describe the reader as still to be built", () => {
    for (const stale of [/makes no request/i, /to be written/i, /place ID/i, /230 nights/i]) {
      assert.doesNotMatch(page, stale);
    }
  });

  it("says where the job stands", () => {
    const note = page.split("## Decided on 22 December: Google Maps public pages")[1]?.split(" ## ")[0] ?? "";
    for (const fact of [/reader is built/i, /paused/i, /not scheduled/i, /limited view/i, /nothing it reads shows in the app/i]) {
      assert.match(note, fact);
    }
  });
});
