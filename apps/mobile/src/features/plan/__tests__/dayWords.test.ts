/**
 * M5 (pwalk9): "Tonight" and "Tomorrow" mean the same day on every page. A night runs until 5am,
 * and between midnight and 5am the date is written beside the word. Made-up times only.
 */
import { describe, expect, it } from "vitest";
import { dayChips } from "../../ask/anywhere/shared/posters";
import { whenLabel } from "../../ask/model/time";
import { alertDayLabel } from "../../alerts/days";
import { dayWord, planDay, whenText } from "../../explore/hub/time";
import { overlineDay } from "../../night/logic/dayLine";
import { dayChoices, deadlineText, relativeDay } from "../logic/time";

/** Thursday 24 December 2026, 2am in Nairobi: still Wednesday night. */
const LATE = new Date("2026-12-24T02:00:00+03:00");
const EVENING = new Date("2026-12-23T19:00:00+03:00");
const WED = "2026-12-23";
const THU = "2026-12-24";
const WED_11PM = "2026-12-23T23:00:00+03:00";
const THU_8PM = "2026-12-24T20:00:00+03:00";

const TONIGHT = "Tonight, Wed 23 Dec";
const TOMORROW = "Tomorrow, Thu 24 Dec";

describe("after midnight, one day for each word", () => {
  it("Today and Explore events", () => {
    expect(dayWord(new Date(WED_11PM), LATE)).toBe(TONIGHT);
    expect(whenText(THU_8PM, null, LATE)).toBe(`${TOMORROW} · 8pm`);
  });

  it("the plan line on Today and the place page", () => {
    expect(planDay(WED, LATE)).toBe(TONIGHT);
    expect(planDay(THU, LATE)).toBe(TOMORROW);
  });

  it("new plan, party and booking day chips", () => {
    expect(dayChoices(LATE).slice(0, 3)).toEqual([
      { day: WED, label: TONIGHT },
      { day: THU, label: TOMORROW },
      { day: "2026-12-25", label: "Fri 25" },
    ]);
    expect(relativeDay(WED, LATE)).toBe(TONIGHT);
    expect(relativeDay(THU, LATE)).toBe(TOMORROW);
    expect(relativeDay("2026-12-25", LATE)).toBe("Fri 25 Dec");
  });

  it("a closing time", () => {
    expect(deadlineText(THU_8PM, LATE)).toBe(`${TOMORROW}, 8pm`);
    expect(deadlineText("2026-12-24T03:00:00+03:00", LATE)).toBe("3am");
  });

  it("Ask", () => {
    expect(whenLabel(WED_11PM, LATE.getTime())).toBe(`${TONIGHT} · 11pm`);
    expect(whenLabel(THU_8PM, LATE.getTime())).toBe(`${TOMORROW} · 8pm`);
  });

  it("poster and free-table day chips", () => {
    expect(dayChips(LATE.getTime()).slice(0, 2).map((d) => d.label)).toEqual([TOMORROW, "Fri 25"]);
    expect(alertDayLabel(THU, LATE)).toBe(TOMORROW);
    expect(alertDayLabel("2026-12-25", LATE)).toBe("Fri 25 Dec");
  });

  it("the night page", () => {
    expect(overlineDay(WED, LATE)).toBe(TONIGHT);
    expect(overlineDay(THU, LATE)).toBe("Thu 24 Dec");
  });
});

describe("before midnight and from 5am the word stands alone", () => {
  it("in the evening", () => {
    expect(planDay(WED, EVENING)).toBe("Tonight");
    expect(planDay(THU, EVENING)).toBe("Tomorrow");
    expect(dayChoices(EVENING).slice(0, 2).map((d) => d.label)).toEqual(["Tonight", "Tomorrow"]);
    expect(whenLabel(THU_8PM, EVENING.getTime())).toBe("Tomorrow · 8pm");
    expect(dayChips(EVENING.getTime()).slice(0, 2).map((d) => d.label)).toEqual(["Today", "Tomorrow"]);
    expect(alertDayLabel(WED, EVENING)).toBe("Today");
    expect(overlineDay(WED, EVENING)).toBe("Today");
  });

  it("turns at 5am, not before", () => {
    expect(planDay(WED, new Date("2026-12-24T04:59:00+03:00"))).toBe(TONIGHT);
    expect(planDay(THU, new Date("2026-12-24T05:00:00+03:00"))).toBe("Tonight");
  });
});
