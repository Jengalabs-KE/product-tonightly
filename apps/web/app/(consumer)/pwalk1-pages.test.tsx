// @vitest-environment jsdom
// pwalk1 m6 to m20: the small findings of the place, activity, Explore and Today pages. All made up.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { ApiCallError } from "@tonightly/contracts";
import { act, type ReactElement } from "react";
import { createRoot } from "react-dom/client";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Section } from "@/src/consumer/components/Section";

const ID = "00000000-0000-4000-8000-000000000001";
const api = vi.hoisted(() => ({
  down: false,
  missing: false,
  place: {} as Record<string, unknown>,
  checkedAt: null as string | null,
  places: [] as Array<Record<string, unknown>>,
}));

vi.mock("@/src/consumer/lib/server-api", async (original) => ({
  ...(await original<typeof import("@/src/consumer/lib/server-api")>()),
  serverApi: () => ({
    call: async (name: string) => {
      if (api.down) throw new Error("unavailable");
      if (api.missing) throw new ApiCallError(404, "not_found", "Not found.");
      if (name === "getPlace") return { place: api.place };
      if (name === "listEvents") return { events: [] };
      if (name === "searchPlaces") return { places: api.places };
      if (name === "getActivity")
        return {
          activity: {
            id: ID, title: "Test Walk", kind: "outdoors", kindName: "Outdoors", areaName: "Test Area", placeName: null, placeId: null,
            priceMinMinor: null, priceMaxMinor: null, currency: null, checkedAt: api.checkedAt, location: null, dayParts: [],
            durationMinMinutes: null, durationMaxMinutes: null, bestAt: null, bookingMethod: null, bookingUrl: null, setting: null,
            groupMin: null, groupMax: null, ageLimit: null, goodWithKids: null, sources: [],
          },
        };
      throw new ApiCallError(404, "not_found", "No such endpoint.");
    },
  }),
}));
vi.mock("next/navigation", () => ({ notFound: () => { throw new Error("NOT_FOUND"); }, permanentRedirect: () => { throw new Error("REDIRECT"); }, unstable_rethrow: () => {} }));
vi.mock("@/src/consumer/components/PlaceActions", () => {
  const none = () => null;
  return { ClaimThisPage: none, DirectionsLink: none, ReportProblem: none, SaveButton: none, ShareButton: none, SuggestToPlan: none };
});
vi.mock("@/app/(consumer)/_lib/takes", async (original) => ({
  ...(await original<typeof import("@/app/(consumer)/_lib/takes")>()),
  placeTakes: async () => ({ takes: [], failed: false }),
  placeRatings: async () => ({ ratings: null, failed: false }),
  placeDishes: async () => [],
}));
vi.mock("@/src/consumer/components/ExploreMapLoader", () => ({ ExploreMapLoader: () => null }));
vi.mock("@/src/consumer/components/FreedAlert", () => ({ FreedAlertButton: () => null }));

const PlacePage = await import("./places/[placeId]/[[...slug]]/page");
const ThingPage = await import("./activities/[activityId]/page");
const { PlacesExplore } = await import("./explore/places-explore");
const { PlaceGallery, photoFailed } = await import("./places/_lib/PlaceGallery");

const place = (over: Record<string, unknown> = {}) => ({
  id: ID, name: "Test Lounge", category: "drinks", subcategory: null, location: { lat: -1.268, lng: 36.81 }, areaId: null,
  priceBand: 2, pricePerHeadMinor: null, currency: null, status: "open", isClaimed: false, distanceM: null, address: null, cityId: null,
  phone: "+254 700 000000", whatsapp: null, website: null, instagram: null, bookingMethod: "call", groupCapacity: null, ageLimit: null,
  description: null, opensOn: null, lastVerified: "2020-01-01T09:00:00Z", lastSeen: null, credits: [], photos: [], bookingNote: null,
  hours: { mon: [["10:00", "22:00"]], tue: [], wed: [], thu: [], fri: [], sat: [], sun: [] },
  ...over,
});
const placeHtml = async () => renderToStaticMarkup(await PlacePage.default({ params: Promise.resolve({ placeId: ID, slug: ["test-lounge"] }) }));

beforeEach(() => {
  api.down = false;
  api.missing = false;
  api.place = place();
  api.checkedAt = null;
  api.places = [];
});

describe("back to the collections (m6)", () => {
  it("a named section can be linked to", () => {
    expect(renderToStaticMarkup(<Section id="collections" title="Collections">x</Section>)).toMatch(/^<section id="collections"/);
  });
});

describe("a place photo that cannot be read (m8)", () => {
  const photo = { src: "/places/a/photos/b", alt: "Photo of Test Lounge. Photo: A. Credit", credit: "A. Credit" };
  const gallery = () => <PlaceGallery photo={photo} art={<span data-art="lead" />} />;
  let unmount = () => {};
  afterEach(() => unmount());
  const mount = async (node: ReactElement) => {
    (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
    const host = document.body.appendChild(document.createElement("div"));
    const root = createRoot(host);
    await act(async () => root.render(node));
    unmount = () => { act(() => root.unmount()); host.remove(); };
    return host;
  };

  it("gives way to the drawn tile, and its credit goes too", async () => {
    const host = await mount(gallery());
    expect(host.querySelector("img")!.getAttribute("alt")).toBe(photo.alt);
    expect(host.textContent).toBe("Photo: A. Credit");
    // One picture, not a row of drawings beside it (F10).
    expect(host.querySelector("[data-art]")).toBeNull();
    await act(async () => void host.querySelector("img")!.dispatchEvent(new Event("error")));
    expect(host.querySelector("img")).toBeNull();
    expect(host.querySelector('[data-art="lead"]')).not.toBeNull();
    expect(host.textContent).not.toContain("A. Credit");
    // The drawing says nothing about itself, and has nothing to read out.
    expect(host.textContent).toBe("");
    expect(host.querySelector(".c-gallery")!.getAttribute("aria-hidden")).toBe("true");
  });

  it("is noticed when it failed before the page woke up", () => {
    expect(photoFailed({ complete: true, naturalWidth: 0 })).toBe(true);
    expect(photoFailed({ complete: false, naturalWidth: 0 })).toBe(false);
    expect(photoFailed({ complete: true, naturalWidth: 800 })).toBe(false);
  });

  it("is so on the place page", async () => {
    api.place = place({ photos: [{ id: "p1", url: "https://storage.test/x.jpg", credit: "A. Credit" }] });
    const host = await mount(await PlacePage.default({ params: Promise.resolve({ placeId: ID, slug: ["test-lounge"] }) }));
    expect(host.textContent).toContain("Photo: A. Credit");
    await act(async () => void host.querySelector('[data-testid="place-photo"]')!.dispatchEvent(new Event("error")));
    expect(host.querySelector('[data-testid="place-photo"]')).toBeNull();
    expect(host.textContent).not.toContain("A. Credit");
  });
});

describe("what the place page says about trust (F8, F10)", () => {
  const text = (html: string) => html.replace(/<script.*?<\/script>/gs, "").replace(/<[^>]+>/g, "|");
  const line = (html: string) => html.match(/data-testid="place-trust"><p[^>]*>(.*?)<\/p>/)?.[1]!.replace(/<span class="tn-sr">.*?<\/span>/, "");
  const trust = (html: string) => html.match(/data-testid="place-trust">(<p.*?<\/p>)/)![1]!;

  it("says what is known once, with its date and source, and leaves out what is not", async () => {
    api.place = place({ isClaimed: true, lastVerified: "2026-11-02T09:00:00Z", credits: [{ source: "test_source", attribution: "A test source" }] });
    expect(line(await placeHtml())).toBe("Claimed by the venue · Checked 2 Nov 2026 · Source: A test source");
    api.place = place({ phone: null, bookingMethod: null });
    const html = await placeHtml();
    expect(line(html)).toBe("Checked 1 Jan 2020");
    for (const gone of ["Not claimed", "Verified", "Found", "not known yet", "No contact details", "Ratings by source", "Illustrations"]) expect(text(html), gone).not.toContain(gone);
  });

  it("an old check, or none, is a warning, seen and read out; a fresh one is not", async () => {
    for (const lastVerified of ["2020-01-01T09:00:00Z", new Date(Date.now() - 8 * 86_400_000).toISOString(), null]) {
      api.place = place({ lastVerified, credits: [{ source: "test_source", attribution: "A test source" }] });
      const t = trust(await placeHtml());
      expect(t).toContain("tn-c-warning");
      expect(t).toMatch(/hecked[^<]*<span class="tn-sr"> \(may be out of date\)<\/span> · Source: A test source/);
    }
    api.place = place({ lastVerified: new Date(Date.now() - 86_400_000).toISOString() });
    const fresh = trust(await placeHtml());
    expect(fresh).toContain("tn-c-muted");
    expect(fresh).not.toContain("out of date");
  });

  it("without scripts there is still a way to write a take", async () => {
    expect((await placeHtml()).match(/<noscript>.*?<\/noscript>/s)?.[0]).toContain(`href="/takes/new?placeId=${ID}"`);
  });

  it("keeps Unconfirmed, a place never checked and Call ahead", async () => {
    api.place = place({ status: "unverified", lastVerified: null, hours: null });
    const html = await placeHtml();
    expect(text(html)).toContain("Unconfirmed");
    expect(line(html)).toBe("Not checked yet");
    expect(text(html)).toContain("Call ahead.");
  });

  it("has one tag near the name", async () => {
    api.place = place({ status: "unverified", lastVerified: null });
    for (const p of [api.place, place()]) {
      api.place = p;
      expect((await placeHtml()).match(/class="tn-badge/g)).toHaveLength(1);
    }
  });

  it("writes a take from the Takes tab only", async () => {
    // The one without scripts is left out: nobody sees both.
    const html = (await placeHtml()).replace(/<noscript>.*?<\/noscript>/s, "");
    expect(html.match(/Write a take/g)).toHaveLength(1);
    expect(html.indexOf("Write a take")).toBeGreaterThan(html.indexOf('role="tablist"'));
  });
});

describe("the tab title when the server is down (m18)", () => {
  const meta = {
    place: () => PlacePage.generateMetadata({ params: Promise.resolve({ placeId: ID }) }),
    thing: () => ThingPage.generateMetadata({ params: Promise.resolve({ activityId: ID }) }),
  };
  it("does not say the page is gone, and still does when it is", async () => {
    api.down = true;
    expect(await meta.place()).toEqual({ title: "Place" });
    expect(await meta.thing()).toEqual({ title: "Thing to do" });
    api.down = false;
    api.missing = true;
    expect(await meta.place()).toMatchObject({ title: "Place not found" });
    expect(await meta.thing()).toMatchObject({ title: "Not listed" });
  });
});

describe("a place closed for good (m19)", () => {
  it("says nothing about hours, calling or booking, which an open place keeps", async () => {
    const open = await placeHtml();
    for (const words of ["call ahead", ">Call<", "Books by phone", "Call to book", "Book with the venue", "Usual hours"]) expect(open).toContain(words);
    api.place = place({ status: "closed_permanently" });
    const html = await placeHtml();
    expect(html).toContain("Closed for good.");
    for (const words of ["call ahead", "Call ahead", ">Call<", "tel:", "Books by phone", "Call to book", "Book with the venue", "Opening hours", "Usual hours", "No contact details"])
      expect(html).not.toContain(words);
    // Its website stays.
    api.place = place({ status: "closed_permanently", website: "https://venue.test" });
    expect(await placeHtml()).toContain('href="https://venue.test/"');
  });
});

describe("a place closed for good, round 1 (minors 5 and 6)", () => {
  const jsonLd = (html: string) => JSON.parse(html.match(/<script type="application\/ld\+json">(.*?)<\/script>/)![1]!) as Record<string, unknown>;

  it("has no box about going, which a place closed for now keeps", async () => {
    api.place = place({ status: "closed_temporarily" });
    const now = await placeHtml();
    for (const words of ["Go with friends", "Not taking plans while it&#x27;s closed.", "Your crew votes on the web"]) expect(now).toContain(words);
    api.place = place({ status: "closed_permanently", website: "https://venue.test", bookingMethod: "partner" });
    const gone = await placeHtml();
    for (const words of ["Go with friends", "Not taking plans", "Your crew votes", "Book on their site", "c-aside"]) expect(gone).not.toContain(words);
  });

  it("uses one column, where a place with a box about going keeps two (round 2, minor E)", async () => {
    const columns = /class="c-two" style="grid-template-columns:minmax\(0, ?1fr\)"/;
    expect(await placeHtml()).not.toMatch(columns);
    api.place = place({ status: "closed_permanently" });
    expect(await placeHtml()).toMatch(columns);
  });

  it("gives search engines no phone number, which an open place keeps", async () => {
    expect(jsonLd(await placeHtml()).telephone).toBe("+254 700 000000");
    api.place = place({ status: "closed_permanently" });
    expect(jsonLd(await placeHtml())).not.toHaveProperty("telephone");
  });
});

describe("a thing to do that was never checked (m20)", () => {
  const html = async () => renderToStaticMarkup(await ThingPage.default({ params: Promise.resolve({ activityId: ID }) }));
  it("says Not checked yet, as search does", async () => {
    expect(await html()).toContain("Not checked yet");
    api.checkedAt = "2026-12-04T09:00:00Z";
    expect(await html()).not.toContain("Not checked yet");
  });
});

describe("Explore's count, distance chip and cards (m12, m13, m14)", () => {
  const row = (n: number, status = "open") => ({
    id: `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`, name: `Test Place ${n}`, category: "food", subcategory: null,
    location: { lat: -1.28, lng: 36.8 }, areaId: null, priceBand: null, pricePerHeadMinor: null, currency: null, status, isClaimed: false, distanceM: 100,
  });
  const explore = async (raw: Record<string, string> = {}) => renderToStaticMarkup(await PlacesExplore({ raw }));

  it("keeps the + when a closed place was dropped from a full answer", async () => {
    api.places = Array.from({ length: 48 }, (_, i) => row(i, i === 0 ? "closed_permanently" : "open"));
    expect(await explore({ view: "map" })).toContain("47+ places, nearest to the centre first");
  });
  it("counts one place as one", async () => {
    api.places = [row(1)];
    expect(await explore({ view: "map" })).toContain("1 place, nearest to the centre first");
  });
  it("says what Within 2 km is counted from", async () => {
    expect(await explore({ view: "map" })).toContain("Within 2 km of the centre<");
    expect(await explore({ view: "map", area: "Westlands" })).toContain("Within 2 km of Westlands<");
  });
  it("lets the card line with the distance wrap", async () => {
    api.places = [row(1)];
    expect(await explore({ category: "food" })).toContain('class="c-grid c-places"');
    const css = readFileSync(join(import.meta.dirname, "explore/places.css"), "utf8");
    expect(css).toMatch(/\.c-places \.tn-card-body > p\.tn-ell \{ white-space: normal; \}/);
  });
});
