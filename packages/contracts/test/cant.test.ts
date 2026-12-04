/** Can't (plg3k): the shapes of the bodies and answers, and the routes' access. */
import { describe, expect, it } from "vitest";
import { CantAnswer, CantBody, CantOverrideBody, CantView, GuestCantBody, routes } from "../src";

const id = "0b1f2f9e-3a53-4f55-9c6e-1e5a0a1d2c3b";

describe("Can't bodies", () => {
  it("take an optional reason of up to 200 characters, and nothing else", () => {
    expect(CantBody.safeParse({}).success).toBe(true);
    expect(CantBody.parse({ reason: "  too far  " }).reason).toBe("too far");
    expect(CantBody.safeParse({ reason: "x".repeat(201) }).success).toBe(false);
    expect(CantBody.safeParse({ reason: "far", extra: 1 }).success).toBe(false);
  });

  it("a guest's body names the place", () => {
    expect(GuestCantBody.safeParse({ pitchId: id }).success).toBe(true);
    expect(GuestCantBody.safeParse({ pitchId: "nope" }).success).toBe(false);
    expect(GuestCantBody.safeParse({}).success).toBe(false);
  });

  it("the organiser's answer is keep or remove", () => {
    expect(CantOverrideBody.safeParse({ choice: "keep" }).success).toBe(true);
    expect(CantOverrideBody.safeParse({ choice: "remove" }).success).toBe(true);
    expect(CantOverrideBody.safeParse({ choice: "maybe" }).success).toBe(false);
  });
});

describe("Can't answers", () => {
  it("the organiser's view carries counts, never a person or a reason", () => {
    const place = { pitchId: id, name: "Test Place", memberCants: 1, guestCants: 0, removed: true, override: null, breaksLimit: false,
      line: "1 person can't do this one", canKeep: true, canRemove: false };
    expect(CantView.safeParse({ places: [place], notes: [], floor: 2 }).success).toBe(true);
    // A strict object: a stray key such as who tapped or why is refused.
    expect(CantView.safeParse({ places: [{ ...place, who: "x" }], notes: [], floor: 2 }).success).toBe(false);
    expect(CantView.safeParse({ places: [{ ...place, reason: "x" }], notes: [], floor: 2 }).success).toBe(false);
    expect(CantAnswer.safeParse({ pitchId: id, removed: false, line: "ok" }).success).toBe(true);
  });
});

describe("Can't routes", () => {
  it("are signed-in routes for members, and a public route for a guest", () => {
    expect(routes.castCant).toMatchObject({ method: "PUT", path: "/plans/:planId/pitches/:pitchId/cant", access: "user" });
    expect(routes.getCants).toMatchObject({ method: "GET", path: "/plans/:planId/cants", access: "user" });
    expect(routes.overrideCant).toMatchObject({ method: "PUT", path: "/plans/:planId/pitches/:pitchId/cant/override", access: "user" });
    expect(routes.cantGuestPlan).toMatchObject({ method: "PUT", path: "/guest/plans/:linkCode/cant", access: "public" });
  });
});
