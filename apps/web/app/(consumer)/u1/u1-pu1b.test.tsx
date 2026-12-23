// pu1b (U1 board): the place page set, the events list and the event page on the full data, from the
// made-up fixture. One snapshot per board screen id.
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { loadU1, type U1Scenario } from "../_lib/u1/load";
import { EventPageView, EventsView, eventChipOf } from "./EventsDataView";
import { PlaceErrorView, PlacePageView, PlacePhotosView, PlaceSourcesView } from "./PlaceDataView";

// The made-up screens show only where the server says it is local, a test or staging (madeUpAllowed).
process.env.TONIGHTLY_ENV = "test";

/** Fri 11 Dec 2026, 6pm in Nairobi. */
const NOW = new Date("2026-12-11T15:00:00Z");
const saved = (id: string) => `./__snapshots__/${id}.html`;
const ALERT = <span data-testid="table-alert">Tell me if a table frees up</span>;

async function ready(s: U1Scenario = "ok") {
  const d = await loadU1(s, NOW);
  if (d.status !== "ready") throw new Error("fixture down");
  return d;
}
const place = async (id: string, s: U1Scenario = "ok") => {
  const d = await ready(s);
  return renderToStaticMarkup(<PlacePageView data={d} placeId={id} now={NOW} alert={ALERT} />);
};

describe("place page (U1)", () => {
  it("place: open status with checked date, credited photo, rating with source, hours with today, menu, events here, the table alert", async () => {
    const html = await place("u1-mlima");
    for (const t of ["Mlima Rooftop", "Rooftop bar · Westlands · 1.2 km", "Open till 1am", "Checked 8 Dec", "1 of 6", "Photo: the venue&#x27;s own site", "4.4", "1,200+ ratings",
      "From Google Maps public page · checked 8 Dec", "Add to plan", "Book with Tilly", "KES 650", "About KES 1,800 a person", "Prices can change", "What&#x27;s on here", "Sundowner set",
      "Where this comes from", "Something wrong?", "Tell me if a table frees up"]) expect(html).toContain(t);
    expect(html).toMatch(/aria-current="date"[^>]*>[\s\S]*?Fri/);
    await expect(html).toMatchFileSnapshot(saved("place"));
  });

  it("place-stale: Usually open, amber checked tag, the banner and hours that may have changed", async () => {
    const html = await place("u1-kona");
    expect(html).toContain("Usually open till midnight");
    expect(html).not.toContain("Open till midnight");
    expect(html).toContain("Checked 19 Nov");
    expect(html).toContain("We haven&#x27;t checked this place for 3 weeks. Hours and prices may have changed.");
    expect(html).toContain("checked 19 Nov · may have changed");
    expect(html).not.toContain("Tell me if a table frees up");
    await expect(html).toMatchFileSnapshot(saved("place-stale"));
  });

  it("place-bare: drawn art, Hours not known, the note, Add to plan and Directions, no empty blocks", async () => {
    const html = await place("u1-leaf");
    for (const t of ["Drawn art, no photo yet", "Hours not known", "We know little about this place yet. Going? Leave a Take and help others.", "Add to plan", "Directions"]) expect(html).toContain(t);
    for (const t of ["ratings", "Menu and prices", "What&#x27;s on here", "Book with Tilly", "<img"]) expect(html).not.toContain(t);
    await expect(html).toMatchFileSnapshot(saved("place-bare"));
  });

  it("a switched-off source's facts do not show", async () => {
    const d = await ready();
    const off = { ...d, registry: d.registry.map((s) => (s.id === "gmaps_public" ? { ...s, state: "paused" as const } : s)) };
    const html = renderToStaticMarkup(<PlacePageView data={off} placeId="u1-mlima" now={NOW} alert={ALERT} />);
    expect(html).not.toContain("ratings");
    expect(html).not.toContain("Google");
  });

  it("place-sources: every fact with its source and date; a missing one says so", async () => {
    const html = renderToStaticMarkup(<PlaceSourcesView data={await ready()} placeId="u1-mlima" now={NOW} />);
    expect(html).toContain("Overture, OpenStreetMap · checked 8 Dec");
    expect(html).toContain("Google Maps public page · checked 8 Dec");
    expect(html).toMatch(/Phone[\s\S]*?No source has it yet/);
    expect(html).toContain("A venue can ask us to fix or remove its data; we act within 24 hours.");
    await expect(html).toMatchFileSnapshot(saved("place-sources"));
  });

  it("place-photos: photos of the place only, each credited", async () => {
    const html = renderToStaticMarkup(<PlacePhotosView data={await ready()} placeId="u1-mlima" now={NOW} />);
    expect(html.match(/<img/g)).toHaveLength(6);
    expect(html.match(/Photo: the venue/g)).toHaveLength(6);
    await expect(html).toMatchFileSnapshot(saved("place-photos"));
  });

  it("place-error: keeps the name, says what happened, Try again, nothing made up", () => {
    const html = renderToStaticMarkup(<PlaceErrorView name="Mlima Rooftop" placeId="u1-mlima" />);
    expect(html).toContain("Mlima Rooftop didn&#x27;t load.");
    expect(html).toContain("You may be offline, or something went wrong on our side.");
    expect(html).toContain("Try again");
    expect(html).toContain("Back to the list");
    expect(html).not.toContain("Open till");
    expect(renderToStaticMarkup(<PlaceErrorView name={null} placeId="x" />)).toContain("This place didn&#x27;t load.");
  });

  it("an unknown place is an error, not a made-up page", async () => {
    expect(await place("nope")).toContain("didn&#x27;t load");
  });
});

const events = async (s: U1Scenario | "error", chip = "next14") => {
  const d = await loadU1(s, NOW);
  return renderToStaticMarkup(<EventsView data={d} chip={eventChipOf(chip)} now={NOW} />);
};

describe("events (U1)", () => {
  it("events: by Nairobi day, with time, price, source and Few left; the updated line", async () => {
    const html = await events("ok");
    expect(html).toContain("What&#x27;s on");
    expect(html).toContain("Updated today 6am · Fri 11 to Thu 24 Dec");
    expect(html).toMatch(/Fri 11 Dec[\s\S]*9pm[\s\S]*Benga Thursday[\s\S]*KES 1,500[\s\S]*ticket seller[\s\S]*Few left/);
    expect(html).toMatch(/Sat 12 Dec[\s\S]*Garden jazz[\s\S]*Free[\s\S]*venue site/);
    for (const c of ["Next 14 days", "Tonight", "Tickets", "This weekend", "Free", "Live music"]) expect(html).toContain(c);
    await expect(html).toMatchFileSnapshot(saved("events"));
  });

  it("events-empty: nothing tonight names the next day, with a way to the next 14 days", async () => {
    const html = await events("quiet-tonight", "tonight");
    expect(html).toContain("Nothing listed for tonight");
    expect(html).toContain("The next events are on Saturday.");
    expect(html).toContain("See the next 14 days");
    await expect(html).toMatchFileSnapshot(saved("events-empty"));
  });

  it("events-stale: the amber banner; past events still drop", async () => {
    const html = await events("stale");
    expect(html).toContain("Events were last updated yesterday at 6am. Times and prices may have changed.");
    await expect(html).toMatchFileSnapshot(saved("events-stale"));
  });

  it("events-source-off: Tickets chip with the ticket seller paused shows free venue events only, no prices", async () => {
    const html = await events("ticket-paused", "tickets");
    expect(html).toContain("Ticket seller pages are paused for now, so ticketed events are not shown. Free events from venue sites are below.");
    expect(html).toContain('href="/sources"');
    expect(html).not.toContain("KES");
    expect(html).toContain("Garden jazz");
    await expect(html).toMatchFileSnapshot(saved("events-source-off"));
  });

  it("events-error: plain words and Try again", async () => {
    const html = await events("error");
    expect(html).toContain("Events didn&#x27;t load. Check your connection, then try again.");
    expect(html).toContain("Try again");
    expect(html).not.toContain("KES");
    await expect(html).toMatchFileSnapshot(saved("events-error"));
  });

  it("events-offline: the saved list with its time and no Updated claim", async () => {
    const html = await events("offline");
    expect(html).toContain("Saved at 5:12pm");
    expect(html).not.toContain("Updated");
    await expect(html).toMatchFileSnapshot(saved("events-offline"));
  });

  it("event: day, time and venue, Few left, checked time, price, venue link and source", async () => {
    const html = renderToStaticMarkup(<EventPageView data={await ready()} eventId="u1-benga" now={NOW} />);
    for (const t of ["Benga Thursday", "Fri 11 Dec · 9pm · Sauti Lounge", "Few left", "Checked today 6am", "Add to plan", "KES 1,500", "From the ticket seller&#x27;s page · checked 11 Dec"]) expect(html).toContain(t);
    await expect(html).toMatchFileSnapshot(saved("event"));
  });

  it("an event from a paused source does not show", async () => {
    const html = renderToStaticMarkup(<EventPageView data={await ready("ticket-paused")} eventId="u1-benga" now={NOW} />);
    expect(html).not.toContain("KES");
    expect(html).toContain("This event isn&#x27;t listed now.");
  });
});

describe("the /u1 screens are hidden unless the server setting is on", () => {
  it("the layout answers not found without TONIGHTLY_U1=fixtures", async () => {
    const { vi } = await import("vitest");
    const { default: U1Layout } = await import("./layout");
    vi.stubEnv("TONIGHTLY_U1", "");
    expect(() => U1Layout({ children: null })).toThrow();
    vi.stubEnv("TONIGHTLY_U1", "fixtures");
    expect(() => U1Layout({ children: null })).not.toThrow();
    vi.unstubAllEnvs();
  });
});

describe("pu1b review fixes on the web", () => {
  it("the event page shows the stale warning when the daily run did not finish today", async () => {
    const html = renderToStaticMarkup(<EventPageView data={await ready("stale")} eventId="u1-benga" now={NOW} />);
    expect(html).toContain("Events were last updated yesterday at 6am.");
  });
  it("with the venue site paused, the place makes no open claim", async () => {
    const d = await ready();
    const off = { ...d, registry: d.registry.map((s) => (s.id === "venue_site" ? { ...s, state: "paused" as const } : s)) };
    const html = renderToStaticMarkup(<PlacePageView data={off} placeId="u1-mlima" now={NOW} alert={ALERT} />);
    expect(html).not.toContain("Open till");
    expect(html).toContain("Hours not known");
  });
});
