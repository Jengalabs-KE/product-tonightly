/**
 * Writing a Take on the web: the rules (same as the phone's), the body checked against the API's real
 * schema, the calls, and the form in each state.
 */
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import * as contract from "../../../../../api/src/modules/takes/contract";
import { ComposerView, type ComposerActions, type ComposerViewState } from "../_components/Composer";
import {
  blocker, markCleared, cleanCustomTag, cleanDish, composeCalls, composeHref, createBody, EMPTY, halfStep, MAX_DISH_CHARS, overallLabel, quickTagSlugs, starTap, targetFromQuery, toggle, toggleDish, withAddedPhoto,
  type Draft, type Photo,
} from "../_lib/compose";

const PLACE = "22222222-2222-4222-8222-222222222222";
const PLAN = "33333333-3333-4333-8333-333333333333";
const target = { kind: "place", id: PLACE } as const;
const ready: Photo = { id: "a", previewUrl: "blob:a", path: `${PLAN}/a.jpg`, state: "ready" };
const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

describe("the rules", () => {
  it("stars go in half steps from 1 to 5", () => {
    expect(halfStep(0)).toBe(1);
    expect(halfStep(7)).toBe(5);
    expect(halfStep(3.3)).toBe(3.5);
    expect(starTap(3, true)).toBe(2.5);
    expect(starTap(3, false)).toBe(3);
    expect(starTap(1, true)).toBe(1);
    expect(overallLabel(null)).toBe("Tap the stars");
    expect(overallLabel(4.5)).toBe("Loved it");
  });

  it("Post is off until there are stars, the words fit and photos are done", () => {
    expect(blocker(EMPTY)).toBe("Pick your stars first.");
    expect(blocker({ ...EMPTY, overall: 4 })).toBeNull();
    expect(blocker({ ...EMPTY, overall: 4, text: "x".repeat(2001) })).toBe("Keep it under 2,000 characters.");
    expect(blocker({ ...EMPTY, overall: 4, photos: [{ ...ready, state: "uploading" }] })).toBe("Wait for your photos to finish.");
  });

  it("tags: at most the limit, typed tags cleaned", () => {
    expect(toggle(["a"], "b", 2)).toEqual(["a", "b"]);
    expect(toggle(["a", "b"], "c", 2)).toEqual(["a", "b"]);
    expect(toggle(["a", "b"], "a", 2)).toEqual(["b"]);
    expect(cleanCustomTag("  best   chapati  ")).toBe("best chapati");
    expect(cleanCustomTag("x".repeat(60))).toHaveLength(40);
  });

  it("the four vibe tags come first, only when the shared list has them", () => {
    const groups = [{ group: "vibe", tags: [{ slug: "chill", label: "Chill" }, { slug: "cosy", label: "Cosy" }] }, { group: "taste", tags: [{ slug: "delicious", label: "Delicious" }] }];
    expect(quickTagSlugs(groups, [])).toEqual(["chill", "delicious", "cosy"]);
    expect(quickTagSlugs(groups, ["cosy"])).toEqual(["chill", "cosy", "delicious"]);
  });

  it("adding a photo unticks the consent box", () => {
    const d: Draft = { ...EMPTY, overall: 4, photos: [ready], photoConsent: true };
    expect(withAddedPhoto(d, { ...ready, id: "b" }).photoConsent).toBe(false);
  });

  it("reads the place or event from the address, one of them, a real id", () => {
    const q = (s: string) => new URLSearchParams(s);
    expect(targetFromQuery(q(`placeId=${PLACE}`))).toEqual({ kind: "place", id: PLACE });
    expect(targetFromQuery(q(`eventId=${PLACE}`))).toEqual({ kind: "event", id: PLACE });
    expect(targetFromQuery(q(""))).toBeNull();
    expect(targetFromQuery(q(`placeId=${PLACE}&eventId=${PLACE}`))).toBeNull();
    expect(targetFromQuery(q("placeId=nope"))).toBeNull();
    expect(composeHref(target, PLAN)).toBe(`/takes/new?placeId=${PLACE}&planId=${PLAN}`);
  });
});

describe("the body for POST /takes parses with the API's own schema", () => {
  it("stars only", () => {
    const b = createBody({ ...EMPTY, overall: 3.5 }, target);
    expect(b).toEqual({ placeId: PLACE, overall: 3.5 });
    expect(contract.CreateTakeBody.parse(b)).toBeTruthy();
  });

  it("everything filled in; failed and uploading photos are left out; consent only with a photo", () => {
    const d: Draft = {
      overall: 4.5, criteria: { food: 5, service: 3 }, tags: ["chill"], customTags: ["best chapati"], dishes: ["Mbuzi choma"], text: "  Worth the wait.  ",
      photos: [ready, { ...ready, id: "f", path: null, state: "failed" }], isSafetyReport: true, photoConsent: true,
    };
    const b = createBody(d, { kind: "event", id: PLACE }, PLAN);
    expect(b).toEqual({
      eventId: PLACE, overall: 4.5, criteria: { food: 5, service: 3 }, text: "Worth the wait.", tags: ["chill"], customTags: ["best chapati"],
      dishes: ["Mbuzi choma"], photos: [{ path: ready.path }], photoConsent: true, planId: PLAN, isSafetyReport: true,
    });
    expect(contract.CreateTakeBody.parse(b)).toBeTruthy();
    expect(createBody({ ...d, photos: [] }, target)).not.toHaveProperty("photoConsent");
  });
});

describe("the calls", () => {
  it("posts with the token and device, and says what the API said when it refuses", async () => {
    const f = vi.fn(async () => json(201, { take: { id: PLAN } }));
    const calls = composeCalls("http://api.test/", async () => "tok", "dev1", f as unknown as typeof fetch);
    await expect(calls.createTake({ placeId: PLACE, overall: 4 })).resolves.toEqual({ take: { id: PLAN } });
    const [url, init] = f.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("http://api.test/takes");
    expect(init.method).toBe("POST");
    expect((init.headers as Record<string, string>).authorization).toBe("Bearer tok");
    expect(JSON.parse(init.body as string)).toEqual({ placeId: PLACE, overall: 4 });
    const refused = composeCalls("http://api.test", async () => "tok", "d", (async () => json(400, { error: { message: "Tell us who is in this photo." } })) as unknown as typeof fetch);
    await expect(refused.createTake({ placeId: PLACE, overall: 4 })).rejects.toMatchObject({ status: 400, message: "Tell us who is in this photo." });
    const out = composeCalls("http://api.test", async () => null, "d", f as unknown as typeof fetch);
    await expect(out.createTake({ placeId: PLACE, overall: 4 })).rejects.toMatchObject({ status: 401 });
  });

  it("a cleared photo is marked by its place in what was sent, not in the form (pxbill)", async () => {
    const lost: Photo = { ...ready, id: "lost", path: null, state: "failed" };
    const stale: Photo = { ...ready, id: "stale", path: `${PLAN}/stale.jpg` };
    const d: Draft = { ...EMPTY, overall: 4, photos: [lost, ready, stale] };
    const sent = createBody(d, target);
    const calls = composeCalls("http://api.test", async () => "tok", "d", (async () =>
      json(400, { error: { code: "bad_request", message: "A photo waited too long and was cleared. Remove it and add it again.", issues: [{ path: "body.photos.1.path", message: "Add this photo again." }] } })) as unknown as typeof fetch);
    const e = await calls.createTake(sent).then(() => null, (x: unknown) => x);
    const after = markCleared(d, sent.photos, (e as { issues?: { path: string }[] }).issues);
    expect(after.photos.map((p) => [p.id, p.state])).toEqual([["lost", "failed"], ["a", "ready"], ["stale", "failed"]]);
    expect(createBody(after, target).photos).toEqual([{ path: ready.path }]); // the next Post leaves it out
    // Anything else wrong marks nothing.
    expect(markCleared(d, sent.photos, [{ path: "body.photos.1.dishTag" }, { path: "body.text" }])).toBe(d);
    expect(markCleared(d, sent.photos, undefined)).toBe(d);
  });

  it("asks for an upload link for a Take photo, then puts the file to it", async () => {
    const link = { bucket: "takes", path: `${PLAN}/x.jpg`, uploadUrl: "https://files.test/put?t=1", method: "PUT" as const, headers: { "x-up": "1" }, expiresAt: "2026-12-11T10:00:00Z", maxBytes: 5242880 };
    const f = vi.fn(async (url: string) => (url.endsWith("/me/uploads") ? json(201, link) : new Response(null, { status: 200 })));
    const calls = composeCalls("http://api.test", async () => "tok", "d", f as unknown as typeof fetch);
    expect(await calls.uploadLink(1234)).toEqual(link);
    expect(JSON.parse((f.mock.calls[0] as unknown as [string, RequestInit])[1].body as string)).toEqual({ purpose: "take_photo", contentType: "image/jpeg", bytes: 1234 });
    expect(contract.CreateTakeBody.shape).toBeTruthy();
    await calls.upload(link, new Blob(["x"]));
    const [url, init] = f.mock.calls[1] as unknown as [string, RequestInit];
    expect(url).toBe(link.uploadUrl);
    expect(init.method).toBe("PUT");
    expect((init.headers as Record<string, string>)["content-type"]).toBe("image/jpeg");
  });
});

const noop = () => undefined;
const ON: ComposerActions = {
  stars: noop, tag: noop, removeCustom: noop, addCustom: noop, customTag: noop, dish: noop, dishInput: noop, addDish: noop, criterion: noop, text: noop, addPhotos: noop, removePhoto: noop,
  consent: noop, safety: noop, toggleDetails: noop, toggleTags: noop, post: noop, close: noop, keep: noop, drop: noop,
};
const VIEW: ComposerViewState = {
  name: "Saffron Yard", from: "Place", d: EMPTY, quick: ["chill"], tagLabel: new Map([["chill", "Chill"]]), groups: [], tagsFailed: false, crit: null, critFailed: false,
  showDetails: false, showTags: false, customTag: "", dish: "", popular: [], posting: false, error: null, why: "Pick your stars first.", discardAsk: false, photosFull: false,
};
const draw = (v: Partial<ComposerViewState> = {}) => renderToStaticMarkup(<ComposerView view={{ ...VIEW, ...v }} on={ON} />);

describe("the form", () => {
  it("opens with the phone's words and Post off", () => {
    const h = draw();
    expect(h).toContain("How was Saffron Yard?");
    expect(h).toContain("Tap the stars");
    expect(h).toContain("Rate the details (optional)");
    expect(h).toContain("A few words (optional)");
    expect(h).toContain("What did you have?");
    expect(h).toContain("Add photos");
    expect(h).toContain("This is a safety report");
    expect(h).toMatch(/<button[^>]*disabled=""[^>]*>[^<]*(<[^>]*>)*[^<]*Post Take/);
    expect(h).not.toContain("Pick your stars first.");
  });

  it("with stars: shows the label and the reason Post is off only when there is one", () => {
    const h = draw({ d: { ...EMPTY, overall: 4.5 }, why: null });
    expect(h).toContain("Loved it");
    expect(draw({ d: { ...EMPTY, overall: 4.5, text: "x" }, why: "Keep it under 2,000 characters." })).toContain("Keep it under 2,000 characters.");
  });

  it("with a photo: the consent box shows, off, with its words; the removal line is there", () => {
    const h = draw({ d: { ...EMPTY, overall: 4, photos: [ready] }, why: null });
    expect(h).toContain("Show my photos on the place page");
    expect(h).toContain("From a Take");
    expect(h).toContain('aria-checked="false"');
    expect(h).toContain("We remove location and camera details from photos");
    expect(draw()).not.toContain("Show my photos on the place page");
  });

  it("details, failed photos, errors and the drop question", () => {
    const crit = { set: "restaurant", criteria: [{ key: "food" as const, label: "Food" }], optional: [] };
    expect(draw({ showDetails: true, crit })).toContain("Food");
    expect(draw({ d: { ...EMPTY, photos: [{ ...ready, state: "failed" }] } })).toContain("Some photos didn&#x27;t upload.");
    expect(draw({ error: "Tell us who is in this photo." })).toContain("Tell us who is in this photo.");
    expect(draw({ discardAsk: true })).toContain("Drop this Take?");
    expect(draw({ showDetails: true, critFailed: true })).toContain("Details open soon.");
  });
});

describe("T31: tag a dish", () => {
  it("cleans a typed dish, keeps each once in any case, and stops at 3", () => {
    expect(cleanDish("  Mbuzi    choma ")).toBe("Mbuzi choma");
    expect(cleanDish("x".repeat(80))).toHaveLength(MAX_DISH_CHARS);
    let list: string[] = [];
    list = toggleDish(list, "Mbuzi choma");
    list = toggleDish(list, "Kachumbari");
    expect(toggleDish(list, "mbuzi CHOMA")).toEqual(["Kachumbari"]);
    list = toggleDish(toggleDish(list, "Pilau"), "Chapati");
    expect(list).toEqual(["Mbuzi choma", "Kachumbari", "Pilau"]);
    expect(toggleDish(list, "   ")).toBe(list);
  });

  it("offers what others tagged here, with counts, and never offers a dish already picked", () => {
    const h = draw({ d: { ...EMPTY, dishes: ["Kuku choma"] }, popular: [{ name: "Mbuzi choma", takes: 21 }, { name: "kuku choma", takes: 12 }] });
    expect(h).toContain("Tag a dish (optional)");
    expect(h).toContain("Mbuzi choma · 21");
    expect(h).not.toContain("kuku choma · 12");
    expect(h).toContain("never with your name");
  });

  it("hides the picker's offers and field once 3 are picked", () => {
    const h = draw({ d: { ...EMPTY, dishes: ["A one", "B two", "C three"] }, popular: [{ name: "Mbuzi choma", takes: 21 }] });
    expect(h).not.toContain("Mbuzi choma · 21");
    expect(h).not.toContain("Add dish");
  });

  it("asks the place's Popular here list without signing in; an event has none", async () => {
    const f = vi.fn(async () => json(200, { placeId: PLACE, dishes: [{ name: "Pilau", takes: 3 }] }));
    const calls = composeCalls("http://api.test", async () => null, "d", f as unknown as typeof fetch);
    expect((await calls.dishes(target)).dishes).toEqual([{ name: "Pilau", takes: 3 }]);
    const [url, init] = f.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe(`http://api.test/places/${PLACE}/dishes`);
    expect((init.headers as Record<string, string>).authorization).toBeUndefined();
    expect((await calls.dishes({ kind: "event", id: PLACE })).dishes).toEqual([]);
    expect(f).toHaveBeenCalledTimes(1);
  });
});

describe("just posted (pb7)", () => {
  it("the toast stands in for the form, so nothing can be typed that would then be lost", () => {
    const html = draw({ posted: true, audience: "friends", d: { ...VIEW.d, text: "Great nyama." } });
    expect(html).toContain("Your Take is up. Only friends can see it.");
    expect(html).not.toContain("<textarea");
    expect(html).not.toContain("Post Take");
    expect(draw()).toContain("Post Take");
  });
});
