import { describe, expect, it } from "vitest";
import { rideLinks } from "../logic/links";

const venue = { name: "Saffron Yard", address: "Mpaka Rd, Westlands", lat: -1.2649, lng: 36.8037 };

/**
 * Bolt and Little publish no public link or app scheme that takes a destination (checked 2 Dec 2026),
 * so their buttons stay the app makers' home pages and the card shows the address. Uber's published
 * universal link does take the venue. These tests pin that, so a made-up parameter can't slip in.
 */
describe("ride links to the venue", () => {
  it("Uber carries the venue's pin and name", () => {
    const uber = rideLinks(venue)[0]!;
    expect(uber.key).toBe("uber");
    expect(uber.url).toContain("dropoff[latitude]=-1.2649");
    expect(uber.url).toContain("dropoff[longitude]=36.8037");
    expect(uber.url).toContain(`dropoff[nickname]=${encodeURIComponent("Saffron Yard")}`);
    expect(uber.fillsDropOff).toBe(true);
  });

  it("Bolt and Little open the app maker's home page, with no unpublished parameters", () => {
    const [, bolt, little] = rideLinks(venue);
    expect(bolt!.url).toBe("https://bolt.eu/");
    expect(little!.url).toBe("https://little.africa/");
    for (const r of [bolt!, little!]) {
      expect(new URL(r.url).search).toBe("");
      expect(r.url).not.toContain(String(venue.lat));
      expect(r.url).not.toContain(encodeURIComponent(venue.name));
      // They say honestly that the venue is not filled in, so the screen shows the address to paste.
      expect(r.fillsDropOff).toBe(false);
    }
  });

  it("gives the same three apps in the same order with or without a venue, and going home", () => {
    for (const links of [rideLinks(venue), rideLinks(null), rideLinks(venue, { home: true }), rideLinks({ ...venue, lat: null, lng: null })]) {
      expect(links.map((r) => r.key)).toEqual(["uber", "bolt", "little"]);
      expect(links.every((r) => r.url.startsWith("https://"))).toBe(true);
    }
  });

  it("going home (T42) never puts the venue as the drop-off, in any app, and adds no parameter", () => {
    const home = rideLinks(venue, { home: true });
    expect(home.map((r) => r.label)).toEqual(["Uber", "Bolt", "Little"]);
    expect(home.map((r) => r.url)).toEqual(["https://m.uber.com/ul/?action=setPickup&pickup=my_location", "https://bolt.eu/", "https://little.africa/"]);
    for (const r of home) {
      expect(r.fillsDropOff).toBe(false);
      expect(r.url).not.toContain("dropoff");
      expect(r.url).not.toContain(String(venue.lat));
      expect(r.url).not.toContain(encodeURIComponent(venue.name));
      expect(r.url).not.toContain(encodeURIComponent(venue.address));
    }
  });

  it("Uber falls back to a plain open without a pin or going home", () => {
    for (const links of [rideLinks(null), rideLinks({ ...venue, lat: null, lng: null }), rideLinks(venue, { home: true })]) {
      expect(links[0]!.url).not.toContain("dropoff");
      expect(links[0]!.fillsDropOff).toBe(false);
    }
  });
});
