// The events page reads Tonight and This weekend from the shared windows (src/consumer/lib/windows.ts).
// The clock is fixed and the API is faked; the range the page sends is checked against the route's contract.
import { EventListQuery } from "@tonightly/contracts";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const api = vi.hoisted(() => ({ calls: [] as Array<{ name: string; query: Record<string, unknown> }>, down: false, events: [] as unknown[] }));
vi.mock("@/src/consumer/lib/server-api", async (original) => {
  const real = await original<typeof import("@/src/consumer/lib/server-api")>();
  return {
    ...real,
    serverApi: () => ({
      call: async (name: string, req: { query: Record<string, unknown> }) => {
        api.calls.push({ name, query: req.query });
        if (api.down) throw new Error("unavailable");
        if (name !== "listEvents") throw new Error(`unexpected route ${name}`);
        EventListQuery.parse(req.query); // the route's own contract: a strict object, so no extra key gets through
        // The route's rule (apps/api/src/modules/places/routes.ts): only events that START in [from, to).
        // No `from`: the API starts at now.
        const [from, to] = [req.query.from ? Date.parse(String(req.query.from)) : Date.now(), Date.parse(String(req.query.to))];
        return { events: (api.events as Array<{ startsAt: string }>).filter((e) => Date.parse(e.startsAt) >= from && Date.parse(e.startsAt) < to) };
      },
    }),
  };
});

const { default: EventsPage } = await import("./page");
const { windowRange } = await import("@/src/consumer/lib/windows");
const { weekRange } = await import("@/src/consumer/lib/time");

/** A Nairobi wall-clock time in December 2026 as an instant. 4 Dec 2026 is a Friday. */
const at = (day: number, hh: number, mm = 0) => new Date(Date.UTC(2026, 11, day, hh - 3, mm));
const z = (day: number, hh: number, mm = 0) => at(day, hh, mm).toISOString();

async function page(sp: Record<string, string>, now: Date) {
  vi.setSystemTime(now);
  api.calls.length = 0;
  const html = renderToStaticMarkup(await EventsPage({ searchParams: Promise.resolve(sp) }));
  return { html, sent: api.calls.find((c) => c.name === "listEvents")?.query };
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  api.down = false;
  api.events = [];
});
afterEach(() => {
  vi.useRealTimers();
});

describe("events page on the shared windows", () => {
  it("Tonight before 17:00 asks for 17:00 today to 05:00", async () => {
    const r = await page({}, at(4, 12));
    expect(r.sent).toEqual({ from: z(4, 17), to: z(5, 5), limit: 100 });
    expect(r.sent).toMatchObject(windowRange("tonight", at(4, 12)));
    expect(r.html).toContain("Events tonight");
  });

  it("Tonight during the night sends no from (never one at or before now) and ends at 05:00, after midnight too", async () => {
    expect((await page({ when: "tonight" }, at(5, 23, 30))).sent).toEqual({ to: z(6, 5), limit: 100 });
    expect((await page({}, at(6, 2))).sent).toEqual({ to: z(6, 5), limit: 100 });
  });

  it("Tonight just after 17:00 sends no from, not 17:00", async () => {
    expect((await page({}, at(4, 17, 30))).sent).toEqual({ to: z(5, 5), limit: 100 });
  });

  it("This weekend asks for Friday 17:00 to Monday 05:00; once it has started it sends no from", async () => {
    expect((await page({ when: "weekend" }, at(1, 10))).sent).toEqual({ from: z(4, 17), to: z(7, 5), limit: 100 });
    expect((await page({ when: "weekend" }, at(4, 16))).sent).toEqual({ from: z(4, 17), to: z(7, 5), limit: 100 });
    expect((await page({ when: "weekend" }, at(5, 23, 30))).sent).toEqual({ to: z(7, 5), limit: 100 });
  });

  const started = (title: string, startsAt: string) => ({
    id: "00000000-0000-4000-8000-000000000002", title, category: "events", startsAt, endsAt: null,
    placeId: null, venueText: "A made-up venue", priceFromMinor: 0, currency: "KES", status: "scheduled", label: "found", lastChecked: z(4, 9),
  });

  it("at 21:00 Tonight does not show an event that started at 20:00, but shows one starting at 22:00", async () => {
    api.events = [started("Made-up Gig On Now", z(4, 20)), started("Made-up Late Gig", z(4, 22))];
    const html = (await page({}, at(4, 21))).html;
    expect(html).not.toContain("Made-up Gig On Now");
    expect(html).toContain("Made-up Late Gig");
  });

  it("shows a club night only when its kind is asked for", async () => {
    api.events = [{ ...started("Made-up Club Night", z(4, 22)), category: "nightlife" }, started("Made-up Night Market", z(4, 21))];
    const all = (await page({}, at(4, 12))).html;
    expect(all).toContain("Made-up Night Market");
    expect(all).not.toContain("Made-up Club Night");
    expect((await page({ category: "nightlife" }, at(4, 12))).html).toContain("Made-up Club Night");
  });

  it("on Saturday at 15:00 This weekend does not show an event that started at 14:00", async () => {
    api.events = [started("Made-up Festival On Now", z(5, 14))];
    expect((await page({ when: "weekend" }, at(5, 15))).html).not.toContain("Made-up Festival On Now");
  });

  it("never sends a from at or before now, at a time inside and before each window", async () => {
    for (const [when, now] of [["tonight", at(4, 12)], ["tonight", at(4, 21)], ["weekend", at(1, 10)], ["weekend", at(5, 15)], ["week", at(1, 10)]] as const) {
      const sent = (await page({ when }, now)).sent as { from?: string; to?: string };
      expect(sent.to).toBeTruthy();
      if (sent.from !== undefined) expect(Date.parse(sent.from)).toBeGreaterThan(now.getTime());
    }
  });

  it("Next 7 days is still offered and is not a window", async () => {
    const r = await page({ when: "week" }, at(1, 10));
    expect(r.sent).toEqual({ ...weekRange(at(1, 10)), limit: 100 });
    expect(r.sent).not.toHaveProperty("from");
    expect(r.html).toContain("Events next 7 days");
  });

  it("offers Tonight, Tomorrow, This weekend and Next 7 days", async () => {
    const { html } = await page({}, at(1, 10));
    const when = html.slice(html.indexOf('aria-label="When"'), html.indexOf('aria-label="Kind of event"'));
    expect([...when.matchAll(/href="([^"]+)"/g)].map((m) => m[1])).toEqual(["/events", "/events?when=tomorrow", "/events?when=weekend", "/events?when=week"]);
    expect(when).toContain("Tonight");
    expect(when).toContain("This weekend");
    expect(when).toContain("Next 7 days");
  });

  it("Tomorrow asks for the next city day, 05:00 to 05:00", async () => {
    const r = await page({ when: "tomorrow" }, at(4, 12));
    expect(r.sent).toEqual({ from: z(5, 5), to: z(6, 5), limit: 100 });
    expect(r.html).toContain("Events tomorrow");
    // At 02:00 the night of the 3rd is still on, so tomorrow is the 4th.
    expect((await page({ when: "tomorrow" }, at(4, 2))).sent).toEqual({ from: z(4, 5), to: z(5, 5), limit: 100 });
  });

  it("an unknown when falls back to Tonight", async () => {
    expect((await page({ when: "yesterday" }, at(4, 12))).sent).toEqual({ from: z(4, 17), to: z(5, 5), limit: 100 });
  });

  it("shows the events the route sends, and the empty and failing states", async () => {
    api.events = [{
      id: "00000000-0000-4000-8000-000000000001", title: "Made-up Jazz Night", category: "events", startsAt: z(4, 20), endsAt: null,
      placeId: null, venueText: "A made-up venue", priceFromMinor: 0, currency: "KES", status: "scheduled", label: "found", lastChecked: z(4, 9),
    }];
    const some = await page({}, at(4, 12));
    expect(some.html).toContain("Made-up Jazz Night");
    api.events = [];
    expect((await page({}, at(4, 12))).html).toContain("Nothing listed yet.");
    api.down = true;
    expect((await page({}, at(4, 12))).html).toContain("We can&#x27;t reach our listings right now.");
  });
});
