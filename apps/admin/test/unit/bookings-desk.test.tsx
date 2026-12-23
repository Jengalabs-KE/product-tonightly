// pf25: the desk sees what the venue wrote, and that a booking put back stays with the desk. Made-up
// bookings; the data layer is a stand-in.
import * as React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

// The pages render with React in scope here (see trending.test.tsx).
(globalThis as { React?: unknown }).React = React;

vi.mock("server-only", () => ({}));
vi.mock("@/src/server/session.ts", () => ({ requireStaff: async () => ({ userId: "u1", roles: ["ops"], accessToken: "t" }) }));
vi.mock("@/src/components/ActionForm.tsx", () => ({ ActionForm: ({ submit }: { submit: string }) => <button>{submit}</button> }));
vi.mock("@/src/server/data.ts", () => ({
  stuckBookings: async () => [{ id: "b1", state: "needs_info", party_size: 4, state_version: 3, demo: true, table_name: "Oldname", places: { name: "Made-up Terrace" } }],
  handoffOf: () => ({ asked_at: "2026-12-22T09:00:00Z", holder: null, taken_at: null, with_desk: true, question: "9pm?" }),
  bookingEvents: async () => [],
  bookingReplies: async () => [
    { id: "m1", booking_id: "b1", body: "Yes, booked!", parsed_answer: "yes", created_at: "2026-12-22T09:05:00Z" },
    { id: "m2", booking_id: "other", body: "Not this one", parsed_answer: "no", created_at: "2026-12-22T09:05:00Z" },
  ],
}));

const { default: Bookings } = await import("../../app/(console)/bookings/page.tsx");

describe("the bookings desk (pf25)", () => {
  it("shows the venue's reply and how it was read, on its own booking only", async () => {
    const html = renderToStaticMarkup(await Bookings()).replace(/<!-- -->/g, "");
    expect(html).toContain("Yes, booked!");
    expect(html).toContain("read as yes");
    expect(html).not.toContain("Not this one");
    expect(html).toContain("stays with the desk");
  });

  it("shows the name the table is under", async () => {
    expect(renderToStaticMarkup(await Bookings()).replace(/<!-- -->/g, "")).toContain("table for 4 under Oldname");
  });

  it("can ask the organiser a new question while one is open", async () => {
    expect(renderToStaticMarkup(await Bookings())).toContain("Ask the organiser");
  });
});
