import { describe, expect, it } from "vitest";
import { minuteLabel, NOTIFY_ALWAYS, NOTIFY_GROUP_WORDS, NOTIFY_GROUPS, OUR_QUIET_HOURS, quietWords } from "../src/notify";

describe("notification settings words (decisions #11 and #13)", () => {
  it("every group has a title and a limit sentence", () => {
    for (const g of NOTIFY_GROUPS) {
      expect(NOTIFY_GROUP_WORDS[g].title.length).toBeGreaterThan(2);
      expect(NOTIFY_GROUP_WORDS[g].limit.endsWith(".")).toBe(true);
    }
  });
  it("states the decided caps", () => {
    expect(NOTIFY_GROUP_WORDS.ideas.limit).toContain("1 a day and 5 a week");
    expect(NOTIFY_GROUP_WORDS.plans.limit).toContain("Up to 3 a day");
    expect(NOTIFY_GROUP_WORDS.reminders.limit).toContain("unless the plan is tonight");
    expect(NOTIFY_GROUP_WORDS.bookings.limit).toContain("waits for quiet hours");
    expect(NOTIFY_ALWAYS.map((a) => a.label)).toContain("Sign-in codes");
  });
  it("writes times the way the brand does", () => {
    expect(minuteLabel(OUR_QUIET_HOURS.from)).toBe("11pm");
    expect(minuteLabel(OUR_QUIET_HOURS.to)).toBe("9am");
    expect(minuteLabel(0)).toBe("12am");
    expect(minuteLabel(12 * 60 + 30)).toBe("12:30pm");
    expect(quietWords(null)).toBe("Quiet from 11pm to 9am.");
    expect(quietWords({ from: 21 * 60, to: 9 * 60 })).toBe("Quiet from 9pm to 9am, plus our own 11pm to 9am.");
  });
});
