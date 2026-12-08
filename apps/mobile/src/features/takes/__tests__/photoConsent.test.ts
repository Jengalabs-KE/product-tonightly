/** ps204: the composer's one consent tick for photos: off by default, sent only when ticked, can be withdrawn. */
import { describe, expect, it } from "vitest";
import * as takesContract from "../../../../../api/src/modules/takes/contract";
import { ME, PLACE, take } from "../../me/__tests__/b17Fake";
import { createBody, EMPTY, fromTake, updateBody } from "../model";

const photo = { localUri: "a", path: `${ME}/a.jpg`, state: "ready" as const };

describe("photo consent in the composer (ps204)", () => {
  it("is off by default and not sent", () => {
    expect(EMPTY.photoConsent).toBe(false);
    const body = createBody({ ...EMPTY, overall: 4, photos: [photo] }, { kind: "place", id: PLACE });
    expect(body).not.toHaveProperty("photoConsent");
  });

  it("is sent when ticked with a photo, and the Takes contract accepts it", () => {
    const body = createBody({ ...EMPTY, overall: 4, photos: [photo], photoConsent: true }, { kind: "place", id: PLACE });
    expect(body).toMatchObject({ photos: [{ path: `${ME}/a.jpg` }], photoConsent: true });
    expect(takesContract.CreateTakeBody.safeParse(body).success).toBe(true);
    // A tick with no photo sends nothing.
    expect(createBody({ ...EMPTY, overall: 4, photoConsent: true }, { kind: "place", id: PLACE })).not.toHaveProperty("photoConsent");
  });

  it("an edit can withdraw it, and sends nothing when it did not change", () => {
    const t = { ...take({ id: "33333333-3333-4333-8333-333333333333", overall: 4 }), photos: [{ id: "44444444-4444-4444-8444-444444444444", path: `${ME}/a.jpg`, url: null, dishTag: null }], photoConsent: true };
    const d = fromTake(t);
    expect(d.photoConsent).toBe(true);
    expect(updateBody(d, t)).toBeNull();
    const off = updateBody({ ...d, photoConsent: false }, t)!;
    expect(off).toEqual({ photoConsent: false });
    expect(takesContract.UpdateTakeBody.safeParse(off).success).toBe(true);
    // Removing every photo and withdrawing at once sends both.
    expect(updateBody({ ...d, photos: [], photoConsent: false }, t)).toEqual({ photos: [], photoConsent: false });
  });

  it("someone else's Take (no photoConsent field) reads as off", () => {
    const t = take({ id: "55555555-5555-4555-8555-555555555555", overall: 3 });
    expect(fromTake(t).photoConsent).toBe(false);
  });
});
