// pf22: report a problem, claim this page and the ticket link: the rules web and phone share.
import { describe, expect, it } from "vitest";
import { EventRecord, buildEventView, type DataSource } from "../src/data-rules";
import { LISTING_REPORT_REASONS, ListingReportBody, PageClaimBody, VENUE_TERMS_VERSION, webLink } from "../src/listings";
import { routes } from "../src/routes";

const src = (id: DataSource["id"], state: DataSource["state"] = "on"): DataSource => ({
  id, label: id, gives: "test", group: id, cadence: "weekly", state, lastOkAt: "2026-12-11T03:00:00.000Z",
});
const ALL_ON: DataSource[] = (["overture", "openstreetmap", "foursquare_open", "venue_claim", "venue_site", "gmaps_public", "tiktok_cc", "instagram_public", "ticket_seller", "takes"] as const).map((id) => src(id));
const ID = "11111111-1111-4111-8111-111111111111";

describe("a web link we are willing to open", () => {
  it("takes plain http and https addresses", () => {
    expect(webLink("https://tickets.example.com/benga?x=1")).toBe("https://tickets.example.com/benga?x=1");
    expect(webLink("  http://example.co.ke  ")).toBe("http://example.co.ke/");
  });

  it("refuses everything else", () => {
    for (const bad of [
      null, undefined, "", "example.com", "javascript:alert(1)", "data:text/html,hi", "ftp://example.com", "mailto:a@example.com",
      "http://localhost:3000", "http://app.localhost/x", "http://intranet/x", "http://127.0.0.1", "http://2130706433", "http://[::1]/",
      "https://user@example.com", "https://user:pw@example.com", `https://example.com/${"a".repeat(2000)}`,
    ])
      expect(webLink(bad), String(bad).slice(0, 40)).toBeNull();
  });
});

describe("the ticket link on an event", () => {
  const now = new Date("2026-12-11T13:00:00.000Z");
  const event = (extra: Record<string, unknown> = {}) =>
    EventRecord.parse({
      id: "e1", name: "Benga Thursday", placeId: null, venueName: "Sauti Lounge", startsAt: "2026-12-11T18:00:00.000Z", endsAt: null,
      priceMinor: 150_000, currency: "KES", ticketState: "on_sale", source: "ticket_seller", checkedAt: "2026-12-11T12:00:00.000Z", tags: [],
      ticketUrl: "https://tickets.example.com/benga", ...extra,
    });
  const url = (extra: Record<string, unknown> = {}) => buildEventView(event(extra), ALL_ON, now)?.ticketUrl;

  it("shows the organiser's page when we hold a real link and tickets are on sale", () => {
    expect(url()).toBe("https://tickets.example.com/benga");
    expect(url({ ticketState: "few_left" })).toBe("https://tickets.example.com/benga");
  });

  it("shows no button without one", () => {
    expect(url({ ticketUrl: null })).toBeNull();
    expect(url({ ticketUrl: undefined })).toBeNull();
    expect(url({ ticketUrl: "javascript:alert(1)" })).toBeNull();
    expect(url({ ticketUrl: "soon" })).toBeNull();
  });

  it("shows none when tickets are not sold there", () => {
    expect(url({ ticketState: "sold_out" })).toBeNull();
    expect(url({ source: "venue_site" })).toBeNull();
    expect(url({ priceMinor: null })).toBeNull();
    expect(url({ priceMinor: 0 })).toBeNull();
  });
});

describe("what a report and a claim request may say", () => {
  const report = (kind: string, reason: string) => ListingReportBody.safeParse({ kind, id: ID, reason }).success;

  it("a reason must fit the kind of page", () => {
    for (const kind of ["place", "event"] as const) for (const r of LISTING_REPORT_REASONS[kind]) expect(report(kind, r.key), `${kind} ${r.key}`).toBe(true);
    expect(report("place", "cancelled")).toBe(false);
    expect(report("event", "closed")).toBe(false);
    expect(report("event", "wrong_hours")).toBe(false);
  });

  it("a claim needs a real link and the current terms, and can't set its own status", () => {
    const body = { role: "owner", link: "https://example.com/us", termsVersion: VENUE_TERMS_VERSION };
    expect(PageClaimBody.safeParse(body).success).toBe(true);
    expect(PageClaimBody.safeParse({ ...body, link: "example.com" }).success).toBe(false);
    expect(PageClaimBody.safeParse({ ...body, termsVersion: "VT-0" }).success).toBe(false);
    expect(PageClaimBody.safeParse({ ...body, status: "verified" }).success).toBe(false);
  });

  it("both need a signed-in member", () => {
    expect(routes.reportListing.access).toBe("member");
    expect(routes.requestPageClaim.access).toBe("member");
  });
});

describe("pf22-fix1: what gets past the contract fits the database", () => {
  it("drops control characters and the marks that re-order text from a note", () => {
    const note = (s: string) => ListingReportBody.parse({ kind: "place", id: ID, reason: "other", note: s }).note;
    expect(note("a\u0000b\u0007c\u202Ed\u2066e")).toBe("abcde");
    expect(note("first line\nsecond\tline")).toBe("first line\nsecond\tline");
  });

  it("measures a claim link after it is cleaned", () => {
    const claim = (link: string) => PageClaimBody.safeParse({ role: "owner", link, termsVersion: VENUE_TERMS_VERSION }).success;
    expect(claim(`https://example.com/${"é".repeat(90)}`)).toBe(false);
    expect(claim(`https://example.com/${"é".repeat(60)}`)).toBe(true);
  });

  it("refuses names that only work inside a private network", () => {
    for (const bad of ["http://printer.local/x", "http://db.internal/", "http://app.localhost./x"]) expect(webLink(bad), bad).toBeNull();
    expect(webLink("https://local.example.com/")).toBe("https://local.example.com/");
  });
});

describe("names that only work inside a network", () => {
  const inside = ["https://box.lan/x", "https://wiki.corp/x", "https://router.home.arpa/x", "https://home.arpa/x", "https://host.localdomain./x", "https://BOX.LAN/x",
    "https://wiki.intranet/x", "https://nas.home/x", "https://box.private/x", "https://NAS.HOME./x"];

  it("are refused, and no ticket button shows for one", () => {
    for (const bad of inside) {
      expect(webLink(bad), bad).toBeNull();
      const event = EventRecord.parse({
        id: "e1", name: "Benga Thursday", placeId: null, venueName: "Sauti Lounge", startsAt: "2026-12-11T18:00:00.000Z", endsAt: null,
        priceMinor: 150_000, currency: "KES", ticketState: "on_sale", source: "ticket_seller", checkedAt: "2026-12-11T12:00:00.000Z", tags: [], ticketUrl: bad,
      });
      expect(buildEventView(event, ALL_ON, new Date("2026-12-11T13:00:00.000Z"))?.ticketUrl, bad).toBeNull();
    }
    for (const good of ["https://lan.example.com/x", "https://home.example.com/x", "https://myhome.example/x"]) expect(webLink(good)).toBe(good);
  });
});
