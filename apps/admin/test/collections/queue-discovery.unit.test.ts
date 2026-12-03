import { describe, expect, it } from "vitest";
import { reportErrors, reportNumber, sortAlerts, type Alert } from "../../app/(console)/queue/discovery.ts";

const alert = (id: number, severity: Alert["severity"], last_at: string): Alert => ({
  id,
  key: `k${id}`,
  severity,
  kind: "source_blocked",
  message: `Alert ${id}`,
  first_at: last_at,
  last_at,
  times: 1,
});

describe("the queue's discovery panel", () => {
  it("lists critical alerts first, then warnings, then notes; newest first inside each", () => {
    const sorted = sortAlerts([
      alert(1, "info", "2026-12-02T10:00:00Z"),
      alert(2, "warn", "2026-12-01T10:00:00Z"),
      alert(3, "critical", "2026-11-30T10:00:00Z"),
      alert(4, "warn", "2026-12-02T08:00:00Z"),
    ]);
    expect(sorted.map((a) => a.id)).toEqual([3, 4, 2, 1]);
  });

  it("shows report numbers as whole numbers and a dash for what the report does not carry", () => {
    const report = { found: 42, auto_published: 30.4, queued: "7", errors: ["a", "b"] };
    expect(reportNumber(report, "found")).toBe("42");
    expect(reportNumber(report, "auto_published")).toBe("30");
    expect(reportNumber(report, "queued")).toBe("—");
    expect(reportNumber(report, "held")).toBe("—");
    expect(reportNumber(null, "found")).toBe("—");
    expect(reportErrors(report)).toBe("2");
    expect(reportErrors({ errors: 3 })).toBe("3");
    expect(reportErrors({})).toBe("—");
  });
});
