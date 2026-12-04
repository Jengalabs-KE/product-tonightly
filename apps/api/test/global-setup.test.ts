import { describe, expect, it, vi } from "vitest";
import { checkFailedMessage, decideSetup, emptyNameMessage, refusalMessage, setupDatabase } from "./global-setup";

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

  it("falls through to the script when the container is missing", () => {
    expect(decideSetup({}, "no-container")).toBe("build");
  });

  it("refuses when the check failed for another reason", () => {
    expect(decideSetup({}, "failed")).toBe("refuse-check");
  });

  it("a failed check does not stop an explicit flag", () => {
    expect(decideSetup({ TEST_DB_REUSE: "1" }, "failed")).toBe("reuse");
    expect(decideSetup({ TEST_DB_REBUILD: "1" }, "failed")).toBe("build");
  });

  it("refuses when the database exists and no flag is set", () => {
    expect(decideSetup({}, true)).toBe("refuse");
    expect(decideSetup({ TEST_DB_NAME: "other_db" }, true)).toBe("refuse");
  });

  it("refuses an empty TEST_DB_NAME, even with a flag", () => {
    expect(decideSetup({ TEST_DB_NAME: "" }, false)).toBe("refuse-name");
    expect(decideSetup({ TEST_DB_NAME: "" }, true)).toBe("refuse-name");
    expect(decideSetup({ TEST_DB_NAME: "", TEST_DB_REBUILD: "1" }, null)).toBe("refuse-name");
  });

  it("names the database and both choices in the refusal", () => {
    const msg = refusalMessage("tonightly_api_test");
    expect(msg).toContain("tonightly_api_test");
    expect(msg).toContain("TEST_DB_REUSE=1");
    expect(msg).toContain("TEST_DB_REBUILD=1");
    expect(msg).toContain("drops");
  });

  it("explains a failed check and how to bypass it", () => {
    const msg = checkFailedMessage("tonightly_api_test");
    expect(msg).toContain("tonightly_api_test");
    expect(msg).toContain("could not be checked");
    expect(msg).toContain("TEST_DB_REUSE=1");
    expect(msg).toContain("TEST_DB_REBUILD=1");
  });

  it("explains an empty name", () => {
    expect(emptyNameMessage()).toContain("TEST_DB_NAME");
  });
});

describe("setupDatabase", () => {
  it("the WhatsApp database tonightly_b22 is refused when it exists and no flag is set", () => {
    const runScript = vi.fn();
    expect(() => setupDatabase("tonightly_b22", {}, { exists: () => true, runScript })).toThrow(/tonightly_b22/);
    expect(runScript).not.toHaveBeenCalled();
  });

  it("refuses an empty name before the check or the script run", () => {
    const exists = vi.fn(() => false as const);
    const runScript = vi.fn();
    expect(() => setupDatabase("x", { TEST_DB_NAME: "" }, { exists, runScript })).toThrow(/TEST_DB_NAME/);
    expect(exists).not.toHaveBeenCalled();
    expect(runScript).not.toHaveBeenCalled();
  });

  it("refuses when the check failed and does not run the script", () => {
    const runScript = vi.fn();
    expect(() => setupDatabase("tonightly_b22", {}, { exists: () => "failed", runScript })).toThrow(/could not be checked/);
    expect(runScript).not.toHaveBeenCalled();
  });

  it("builds with the chosen name when the database is missing", () => {
    const runScript = vi.fn();
    setupDatabase("tonightly_b22", {}, { exists: () => false, runScript });
    expect(runScript).toHaveBeenCalledWith("tonightly_b22");
  });

  it("does not check when a flag is set", () => {
    const exists = vi.fn(() => true as const);
    const runScript = vi.fn();
    setupDatabase("tonightly_b22", { TEST_DB_REBUILD: "1" }, { exists, runScript });
    expect(exists).not.toHaveBeenCalled();
    expect(runScript).toHaveBeenCalledWith("tonightly_b22");
  });

  it("reuse runs nothing", () => {
    const runScript = vi.fn();
    setupDatabase("tonightly_b22", { TEST_DB_REUSE: "1" }, { exists: () => true, runScript });
    expect(runScript).not.toHaveBeenCalled();
  });
});
