// The thing-to-do page, the Explore row and the plan body made from one. All data is made up.
import { ApiCallError } from "@tonightly/contracts";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { planWhen, thingPrice, thingWindow } from "@/src/consumer/lib/things";

const ID = "00000000-0000-4000-8000-000000000007";
const ACTIVITY = {
  id: ID, title: "Test Forest Walk", kind: "outdoors", kindName: "Outdoors", areaName: "Test Area", placeName: null,
  priceMinMinor: null, priceMaxMinor: null, currency: null, checkedAt: "2026-12-04T09:00:00Z", placeId: null,
  location: { lat: -1.28, lng: 36.8 }, dayParts: ["morning" as const], durationMinMinutes: 60, durationMaxMinutes: 120,
  bestAt: null, bookingMethod: "link" as const, bookingUrl: "https://book.example/walk", setting: "outdoor" as const,
  groupMin: null, groupMax: null, ageLimit: null, goodWithKids: null,
  sources: [{ name: "Made-up source", url: "https://source.example/walk", checkedAt: null }],
};
const api = vi.hoisted(() => ({ listed: true }));

vi.mock("next/navigation", () => ({ notFound: () => { throw new Error("NOT_FOUND"); } }));
vi.mock("@/src/consumer/components/PlaceActions", () => ({
  DirectionsLink: () => null,
  SaveButton: ({ target }: { target: { kind: string; activityId: string } }) => <i data-save={`${target.kind}:${target.activityId}`} />,
  ShareButton: () => null,
  SuggestToPlan: ({ target }: { target: { kind: string; activityId: string } }) => <i data-pitch={`${target.kind}:${target.activityId}`} />,
}));
vi.mock("@/src/consumer/lib/server-api", async (original) => ({
  ...(await original<typeof import("@/src/consumer/lib/server-api")>()),
  serverApi: () => ({
    call: async (name: string) => {
      if (!api.listed) throw new ApiCallError(404, "not_found", "That thing to do isn't listed.");
      return name === "listActivities" ? { activities: [ACTIVITY] } : { activity: ACTIVITY };
    },
  }),
}));

const { default: ThingPage, generateMetadata } = await import("./[activityId]/page");
const { ThingsToDo, thingsToDo } = await import("../explore/ThingsToDo");
const params = { params: Promise.resolve({ activityId: ID }) };

beforeEach(() => void (api.listed = true));

describe("a thing to do on the web", () => {
  it("shows its facts and sources, and starts a plan from it", async () => {
    const html = renderToStaticMarkup(await ThingPage(params));
    expect(html).toContain("Test Forest Walk");
    expect(html).toContain(`/plans/new?activityId=${ID}`);
    expect(html).toContain(`data-pitch="activity:${ID}"`);
    expect(html).toContain(`data-save="activity:${ID}"`);
    expect(html).toContain("Price not stated");
    expect(html).not.toContain("Free");
    expect(html).toContain("Listed in our sources, 4 Dec");
    expect(html).not.toContain("Checked");
    expect(html).toContain("https://source.example/walk");
    expect(html).toContain("https://book.example/walk");
  });

  it("is not found, and not named, when it is not listed", async () => {
    api.listed = false;
    await expect(ThingPage(params)).rejects.toThrow("NOT_FOUND");
    expect(await generateMetadata(params)).toEqual({ title: "Not listed", robots: { index: false } });
    expect(await thingsToDo()).toEqual([]);
  });

  it("is linked from Explore", async () => {
    expect(renderToStaticMarkup(<ThingsToDo things={await thingsToDo()} />)).toContain(`href="/activities/${ID}"`);
  });

  it("says Free only when both prices are 0", () => {
    expect(thingPrice({ priceMinMinor: 0, priceMaxMinor: 0, currency: "KES" })).toBe("Free");
    expect(thingPrice({ priceMinMinor: 0, priceMaxMinor: null, currency: "KES" })).toBe("Price not stated");
  });

  it("sends the plan as a request with the one card, in the right part of the day", () => {
    const window = { start: "2026-12-12T06:00:00Z", end: "2026-12-12T09:00:00Z" };
    expect(planWhen(ID, "2026-12-12", window)).toEqual({ request: { planDate: "2026-12-12", window, cards: [{ activityId: ID }] } });
    expect(planWhen(null, "2026-12-12", window)).toEqual({ planDate: "2026-12-12", proposedWindow: window });
    expect(thingWindow(["late", "morning"])).toEqual([540, 720]);
    expect(thingWindow([])).toBeNull();
  });
});
