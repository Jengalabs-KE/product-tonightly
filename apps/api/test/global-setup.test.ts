import { describe, expect, it } from "vitest";
import { decideSetup, refusalMessage } from "./global-setup";

describe("decideSetup", () => {
  it("reuses the database when TEST_DB_REUSE=1", () => {
    expect(decideSetup({ TEST_DB_REUSE: "1" }, true)).toBe("reuse");
    expect(decideSetup({ TEST_DB_REUSE: "1" }, false)).toBe("reuse");
  });

  it("TEST_DB_REUSE=1 wins over TEST_DB_REBUILD=1", () => {
    expect(decideSetup({ TEST_DB_REUSE: "1", TEST_DB_REBUILD: "1" }, true)).toBe("reuse");
  });

  it("builds in template mode", () => {
    expect(decideSetup({ TEST_DB_FROM_TEMPLATE: "1" }, true)).toBe("build");
  });

  it("builds when TEST_DB_REBUILD=1", () => {
    expect(decideSetup({ TEST_DB_REBUILD: "1" }, true)).toBe("build");
  });

  it("builds when the database does not exist (also for a custom TEST_DB_NAME)", () => {
    expect(decideSetup({}, false)).toBe("build");
    expect(decideSetup({ TEST_DB_NAME: "some_new_db" }, false)).toBe("build");
  });

  it("falls through to the script when the check could not run", () => {
    expect(decideSetup({}, null)).toBe("build");
  });

  it("refuses when the database exists and no flag is set", () => {
    expect(decideSetup({}, true)).toBe("refuse");
    expect(decideSetup({ TEST_DB_NAME: "other_db" }, true)).toBe("refuse");
  });

  it("names the database and both choices in the refusal", () => {
    const msg = refusalMessage("tonightly_api_test");
    expect(msg).toContain("tonightly_api_test");
    expect(msg).toContain("TEST_DB_REUSE=1");
    expect(msg).toContain("TEST_DB_REBUILD=1");
    expect(msg).toContain("drops");
  });
});
