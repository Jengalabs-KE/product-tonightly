// No table is offered for a time that has passed: from the start of the plan on, "I decide" and the plan page ask for none.
// The venue's own numbers stay. Made-up data.
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { PlanHome } from "../PlanHome";
import { askedData, text } from "./views";
import { makeData, makePlace, makeResult, ME, NOW, PLAN, world } from "./world";

afterEach(() => { vi.setSystemTime(new Date(NOW)); });

const window = { start: "2026-12-05T19:00:00+03:00", end: "2026-12-05T22:00:00+03:00" };
const MOMENTS = [
  ["on the day, before the start", "2026-12-05T18:30:00+03:00", "locked", true],
  ["before the start, a friend is there", "2026-12-05T18:30:00+03:00", "happened", true],
  ["started", "2026-12-05T20:00:00+03:00", "locked", false],
  ["the planned end has passed", "2026-12-05T22:30:00+03:00", "locked", false],
  ["5:59", "2026-12-06T05:59:00+03:00", "happened", false],
] as const;
const over = (status: "locked" | "happened") => ({ status, deadline: null, planDate: "2026-12-05", agreedWindow: window, proposedWindow: window });

describe.each(MOMENTS)("%s", (_n, iso, status, offered) => {
  it("\"I decide\", the organiser", () => {
    vi.setSystemTime(new Date(iso));
    world.me = ME;
    const data = askedData({ ...window, phase: offered && status === "locked" ? "on" : "over" }, over(status), ME);
    const html = renderToStaticMarkup(<PlanHome planId={PLAN} initial={{ data, ask: { place: makePlace() } }} />);
    const t = text(html);
    expect(t.includes("Ask for a table on WhatsApp")).toBe(offered);
    expect(decodeURIComponent(html).includes("could we book a table")).toBe(offered);
    expect(t.includes("Message the venue")).toBe(!offered);
    if (!offered) expect(decodeURIComponent(html)).toContain("we have a plan with you on ");
    expect(t).toContain("Call the venue");
  });
  it("the plan page, the organiser", () => {
    if (status === "happened") return; // that page offers no table then, as before
    vi.setSystemTime(new Date(iso));
    world.me = ME;
    const data = makeData({ as: ME, planOver: over(status), result: makeResult() });
    const t = text(renderToStaticMarkup(<PlanHome planId={PLAN} initial={{ data, decided: { place: makePlace() } }} />));
    expect(t.includes("Book the table")).toBe(offered);
    expect(t.includes("Booked it? Save it here")).toBe(!offered);
  });
});
