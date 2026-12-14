/** ps204: the place photo route only passes on a photo the API lists now, of an image type, within the limit. */
import { describe, expect, it } from "vitest";
import { loadPlacePhoto, MAX_CARD_PHOTO_BYTES, MAX_PLACE_PHOTO_BYTES, placePhotoHref } from "./photo";

const PLACE = "11111111-1111-4111-8111-111111111111";
const PHOTO = "22222222-2222-4222-8222-222222222222";
const LISTED = [{ id: PHOTO, url: "https://storage.test/object/sign/place-photos/x.jpg?token=r" }];
const image = (type = "image/jpeg", bytes = 10) => async () => new Response(new Uint8Array(bytes), { status: 200, headers: { "content-type": type } });

describe("place photo route (ps204)", () => {
  it("serves a listed photo", async () => {
    const r = await loadPlacePhoto(PLACE, PHOTO, async () => LISTED, image());
    expect(r).toMatchObject({ kind: "ok", contentType: "image/jpeg" });
    expect(placePhotoHref(PLACE, PHOTO)).toBe(`/places/${PLACE}/photos/${PHOTO}`);
  });

  it("a photo no longer listed (removed, consent withdrawn), an unknown place or a bad ID is not found", async () => {
    expect(await loadPlacePhoto(PLACE, PHOTO, async () => [], image())).toEqual({ kind: "not_found" });
    expect(await loadPlacePhoto(PLACE, PHOTO, async () => null, image())).toEqual({ kind: "not_found" });
    expect(await loadPlacePhoto("nope", PHOTO, async () => LISTED, image())).toEqual({ kind: "not_found" });
    expect(await loadPlacePhoto(PLACE, "../x", async () => LISTED, image())).toEqual({ kind: "not_found" });
  });

  it("a failed fetch, a wrong type or a file over the limit is an error, never passed on", async () => {
    expect(await loadPlacePhoto(PLACE, PHOTO, async () => LISTED, async () => { throw new Error("down"); })).toEqual({ kind: "error" });
    expect(await loadPlacePhoto(PLACE, PHOTO, async () => LISTED, async () => new Response("no", { status: 403 }))).toEqual({ kind: "error" });
    expect(await loadPlacePhoto(PLACE, PHOTO, async () => LISTED, image("text/html"))).toEqual({ kind: "error" });
    expect(await loadPlacePhoto(PLACE, PHOTO, async () => LISTED, image("image/png", MAX_PLACE_PHOTO_BYTES + 1))).toEqual({ kind: "error" });
    expect(await loadPlacePhoto(PLACE, PHOTO, async () => { throw new Error("api down"); }, image())).toEqual({ kind: "error" });
  });

  it("a list photo is held to 40 KB: a bigger source is too big, so the art stand-in shows", async () => {
    expect(MAX_CARD_PHOTO_BYTES).toBe(40 * 1024);
    expect(placePhotoHref(PLACE, PHOTO, "card")).toBe(`/places/${PLACE}/photos/${PHOTO}?size=card`);
    const small = await loadPlacePhoto(PLACE, PHOTO, async () => LISTED, image("image/jpeg", MAX_CARD_PHOTO_BYTES), MAX_CARD_PHOTO_BYTES);
    expect(small.kind).toBe("ok");
    const big = await loadPlacePhoto(PLACE, PHOTO, async () => LISTED, image("image/jpeg", MAX_CARD_PHOTO_BYTES + 1), MAX_CARD_PHOTO_BYTES);
    expect(big).toEqual({ kind: "too_big" });
    // The opened page still gets the full photo.
    expect((await loadPlacePhoto(PLACE, PHOTO, async () => LISTED, image("image/jpeg", MAX_CARD_PHOTO_BYTES + 1))).kind).toBe("ok");
  });
});
