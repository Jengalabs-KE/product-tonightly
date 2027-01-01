/**
 * pt41: the album and "Plan your own night" on the guest page of a happened plan; nothing changes on
 * an open plan's page; the site's album routes pass the cookie's token and the consent tick; the
 * browser flow strips location data before upload. The photos are made-up fixture files.
 */
import * as React from "react";
import { createElement } from "react";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { hasLocation, jpegWithGps } from "../../../../../packages/contracts/test/image-fixtures";

const h = vi.hoisted(() => ({ jar: new Map<string, string>() }));
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (n: string) => (h.jar.has(n) ? { name: n, value: h.jar.get(n)! } : undefined),
    set: (n: string, v: string) => { h.jar.set(n, v); },
    delete: (n: string) => { h.jar.delete(n); },
  }),
  headers: async () => new Headers(),
}));

import { AlbumPanel, PLAN_YOUR_OWN_HREF, PlanYourOwn, type AlbumPanelProps } from "../_components/guest/Album";
import { GuestApp } from "../_components/guest/GuestApp";
import { addAlbumPhoto, AlbumFlowError, type AlbumLink } from "../_lib/guest/album-flow";
import { albumSwitchedOff, guestAlbumApi, type GuestAlbum } from "../_lib/guest/album";
import type { GuestCard } from "../_lib/guest/contract";
import { mockBackend, resetMock, setMockStatus } from "../_lib/guest/mock";
import { GET as albumGET, POST as albumPOST } from "../guest-api/[code]/album/route";
import { DELETE as photoDELETE, POST as photoPOST } from "../guest-api/[code]/album/[photoId]/route";
import { POST as reportPOST } from "../guest-api/[code]/album/[photoId]/report/route";

(globalThis as { React?: typeof React }).React = React;

const text = (s: string) => s.replace(/<[^>]+>/g, " ").replace(/&#x27;/g, "'").replace(/&amp;/g, "&").replace(/\s+/g, " ");
const PHOTO = "11111111-2222-4333-8444-555555555555";
const OTHER = "11111111-2222-4333-8444-666666666666";

function album(o: Partial<GuestAlbum> = {}): GuestAlbum {
  return {
    planId: "0b8f2b5e-3c1d-4a2b-9c8d-7e6f5a4b3c2d", switchedOn: true, canAdd: true,
    photos: [
      { photoId: PHOTO, url: "https://storage.test/sign/plan-albums/a.jpg?token=r", addedBy: { kind: "member", firstName: "Amani" }, mine: false, canRemove: false, addedAt: "2030-01-05T22:00:00Z" },
      { photoId: OTHER, url: "https://storage.test/sign/plan-albums/b.jpg?token=r", addedBy: { kind: "guest", firstName: "Testguest" }, mine: true, canRemove: true, addedAt: "2030-01-05T22:05:00Z" },
    ],
    limits: { perPerson: 20, perPlan: 200, maxBytes: 5 * 1024 * 1024 },
    ...o,
  };
}
const panel = (o: Partial<AlbumPanelProps> = {}) => renderToStaticMarkup(createElement(AlbumPanel, {
  album: album(), loading: false, error: null, busy: null, consent: false, onConsent: () => undefined, onPick: () => undefined, onRemove: () => undefined, ...o,
}));

/** A card from the local mock: joined (or not), then moved to `status`. */
async function mockCard(status: GuestCard["status"] | null, joined = true): Promise<GuestCard> {
  const be = mockBackend();
  let token: string | null = null;
  if (joined) {
    const j = await be.join("FRIDINNER", "Brian");
    if (!j.ok) throw new Error("join failed");
    token = j.value.token;
  }
  if (status) setMockStatus("FRIDINNER", status);
  const c = await be.card("FRIDINNER", token);
  if (!c.ok) throw new Error("no card");
  return c.value;
}
const page = (card: GuestCard) => text(renderToStaticMarkup(createElement(GuestApp, { code: "FRIDINNER", initial: card })));

beforeEach(() => {
  vi.stubEnv("GUEST_PLAN_MOCK", "1");
  vi.stubEnv("TONIGHTLY_ENV", "test");
  h.jar.clear();
  resetMock();
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("the guest page of a happened plan", () => {
  it("shows the album to a joined guest, and Plan your own night", async () => {
    const out = renderToStaticMarkup(createElement(GuestApp, { code: "FRIDINNER", initial: await mockCard("happened") }));
    expect(out).toContain('data-testid="album"');
    expect(out).toContain('data-testid="plan-your-own"');
    expect(out).toContain(`href="${PLAN_YOUR_OWN_HREF}"`);
    expect(text(out)).toContain("That was the night.");
    expect(out).not.toContain('data-testid="nudge"');
  });

  it("someone with only the link sees Plan your own night, and no album", async () => {
    const out = renderToStaticMarkup(createElement(GuestApp, { code: "FRIDINNER", initial: await mockCard("happened", false) }));
    expect(out).not.toContain('data-testid="album"');
    expect(out).toContain('data-testid="plan-your-own"');
  });

  it("Plan your own night leads to the existing start-a-plan page, which asks for sign-in", () => {
    expect(PLAN_YOUR_OWN_HREF).toBe("/plans/new");
    const route = join(__dirname, "../../(consumer)/plans/new/page.tsx");
    expect(existsSync(route)).toBe(true);
    expect(text(renderToStaticMarkup(createElement(PlanYourOwn)))).toContain("Plan your own night");
  });

  it("an open plan's page and a locked plan's page are unchanged: no album, no Plan your own night", async () => {
    // Before the plan's own day (the made-up plans are for 4 December 2026).
    vi.setSystemTime(new Date("2026-12-03T12:00:00Z"));
    for (const status of [null, "locked"] as const) {
      resetMock();
      const t = page(await mockCard(status));
      expect(t).not.toContain("The album");
      expect(t).not.toContain("Plan your own night");
    }
    resetMock();
    expect(page(await mockCard("locked"))).toContain("It's on.");
    vi.useRealTimers();
  });
});

describe("the album panel", () => {
  it("says photos are not switched on when there is no Storage, with nothing to add", () => {
    const out = panel({ album: albumSwitchedOff() });
    expect(text(out)).toContain("Photos are not switched on here yet.");
    expect(out).not.toContain('data-testid="album-add"');
    expect(out).not.toContain("<img");
  });

  it("shows everyone's photos by first name, a remove button only on one's own, and the consent tick", () => {
    const out = panel();
    expect(text(out)).toContain("Added by Amani");
    expect(text(out)).toContain("Added by you");
    expect(out).toContain(`album-remove-${OTHER}`);
    expect(out).not.toContain(`album-remove-${PHOTO}`);
    expect(text(out)).toContain("The people in this photo are happy for it to be shared.");
    // The file picker is off until the tick.
    expect(out).toMatch(/disabled=""[^>]*data-testid="album-file"/);
    expect(panel({ consent: true })).not.toMatch(/disabled=""[^>]*data-testid="album-file"/);
  });

  it("a viewer can report a photo someone else added, and not their own; once sent it says so", () => {
    const out = panel({ onReport: () => undefined });
    expect(out).toContain(`album-report-${PHOTO}`);
    expect(out).not.toContain(`album-report-${OTHER}`);
    expect(text(out)).toContain("Report this photo");
    const sent = panel({ onReport: () => undefined, reported: [PHOTO] });
    expect(sent).not.toContain(`album-report-${PHOTO}`);
    expect(text(sent)).toContain("A person will look at it within 24 hours");
  });

  it("over a limit, the add button is gone; an empty album says so", () => {
    expect(panel({ album: album({ canAdd: false }) })).toContain('data-testid="album-full"');
    expect(panel({ album: album({ photos: [] }) })).toContain('data-testid="album-empty"');
  });
});

describe("adding a photo from the browser", () => {
  const steps = () => {
    const calls: unknown[] = [];
    const link: AlbumLink = { photoId: PHOTO, uploadUrl: "https://storage.test/upload", method: "PUT", headers: {}, maxBytes: 5 * 1024 * 1024 };
    let sent: Uint8Array | null = null;
    return {
      calls,
      sent: () => sent,
      steps: { start: async (b: unknown) => (calls.push(["start", b]), link), done: async (id: string) => (calls.push(["done", id]), album()) },
      opts: { redraw: async () => null, put: async (_l: AlbumLink, b: Uint8Array) => { sent = b; } },
    };
  };
  const file = (bytes: Uint8Array, type: string) => new Blob([bytes as BlobPart], { type });

  it("strips the made-up GPS tags before the bytes leave, then asks, sends and says done", async () => {
    const s = steps();
    await addAlbumPhoto(file(jpegWithGps(), "image/jpeg"), true, s.steps, s.opts);
    expect(hasLocation(s.sent()!)).toBe(false);
    expect(s.calls).toEqual([["start", { contentType: "image/jpeg", bytes: s.sent()!.length, consent: true }], ["done", PHOTO]]);
  });

  it("refuses without the consent tick, a gif, and a photo over the limit, before asking for a link", async () => {
    const s = steps();
    await expect(addAlbumPhoto(file(jpegWithGps(), "image/jpeg"), false, s.steps, s.opts)).rejects.toThrow(AlbumFlowError);
    await expect(addAlbumPhoto(file(new TextEncoder().encode("GIF89a"), "image/gif"), true, s.steps, s.opts)).rejects.toThrow("jpg, png or webp");
    await expect(addAlbumPhoto(file(jpegWithGps(), "image/jpeg"), true, s.steps, { ...s.opts, maxBytes: 10 })).rejects.toThrow("too big");
    expect(s.calls).toEqual([]);
  });
});

describe("this site's album routes", () => {
  const ctx = (code: string, photoId?: string) => ({ params: Promise.resolve({ code, photoId: photoId ?? "" }) });
  const req = (method: string, body?: unknown) =>
    new Request("http://x.test/guest-api", { method, headers: { "content-type": "application/json" }, body: body === undefined ? undefined : JSON.stringify(body) });

  it("without this browser's token: 401, nothing sent to the API", async () => {
    const f = vi.fn();
    vi.stubGlobal("fetch", f);
    expect((await albumGET(req("GET"), ctx("FRIDINNER"))).status).toBe(401);
    expect((await albumPOST(req("POST", { contentType: "image/jpeg", bytes: 10, consent: true }), ctx("FRIDINNER"))).status).toBe(401);
    expect((await photoPOST(req("POST"), ctx("FRIDINNER", PHOTO))).status).toBe(401);
    expect((await photoDELETE(req("DELETE"), ctx("FRIDINNER", PHOTO))).status).toBe(401);
    expect((await reportPOST(req("POST", {}), ctx("FRIDINNER", PHOTO))).status).toBe(401);
    expect(f).not.toHaveBeenCalled();
  });

  it("a report goes to the API with the guest's own token, and someone not on the plan is refused by it", async () => {
    vi.stubEnv("GUEST_PLAN_MOCK", "0");
    vi.stubEnv("API_URL", "http://api.test");
    h.jar.set("pgt_FRIDINNER", "gst_abcdefghijklmnopqrstuvwx");
    const seen: { url: string; token: string | null; body: unknown }[] = [];
    vi.stubGlobal("fetch", vi.fn(async (url: string, init: RequestInit) => {
      const token = new Headers(init.headers).get("x-guest-token");
      seen.push({ url, token, body: JSON.parse(String(init.body)) });
      return token === "gst_abcdefghijklmnopqrstuvwx" ? Response.json({ received: true }) : Response.json({ error: { code: "guest_token_invalid", message: "This browser is not on this plan." } }, { status: 401 });
    }));
    const res = await reportPOST(req("POST", { note: "That's me" }), ctx("FRIDINNER", PHOTO));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ report: { received: true } });
    expect(seen).toEqual([{ url: `http://api.test/guest/plans/FRIDINNER/album/photos/${PHOTO}/report`, token: "gst_abcdefghijklmnopqrstuvwx", body: { note: "That's me" } }]);
    const stranger = await guestAlbumApi.report("FRIDINNER", "gst_zzzzzzzzzzzzzzzzzzzzzzzz", PHOTO);
    expect(stranger.ok).toBe(false);
  });

  it("refuses an upload without the consent tick or of another type", async () => {
    h.jar.set("pgt_FRIDINNER", "gst_abcdefghijklmnopqrstuvwx");
    const noTick = await albumPOST(req("POST", { contentType: "image/jpeg", bytes: 10 }), ctx("FRIDINNER"));
    expect(noTick.status).toBe(400);
    expect(((await noTick.json()) as { error: { message: string } }).error.message).toContain("happy for it to be shared");
    expect((await albumPOST(req("POST", { contentType: "image/gif", bytes: 10, consent: true }), ctx("FRIDINNER"))).status).toBe(400);
  });

  it("with the local mock, the album says photos are not switched on", async () => {
    h.jar.set("pgt_FRIDINNER", "gst_abcdefghijklmnopqrstuvwx");
    const res = await albumGET(req("GET"), ctx("FRIDINNER"));
    expect(res.status).toBe(200);
    expect(((await res.json()) as { album: GuestAlbum }).album.switchedOn).toBe(false);
  });

  it("against the API: sends the guest's own token on every call, and passes the API's refusal through", async () => {
    vi.stubEnv("GUEST_PLAN_MOCK", "0");
    vi.stubEnv("API_URL", "http://api.test");
    const seen: { url: string; token: string | null; method: string }[] = [];
    vi.stubGlobal("fetch", vi.fn(async (url: string, init: RequestInit) => {
      seen.push({ url, token: new Headers(init.headers).get("x-guest-token"), method: init.method ?? "GET" });
      if (url.endsWith("/album")) return Response.json(album());
      return Response.json({ error: { code: "conflict", message: "The album opens once the night has happened." } }, { status: 409 });
    }));
    const ok = await guestAlbumApi.list("FRIDINNER", "gst_abcdefghijklmnopqrstuvwx");
    expect(ok.ok && ok.value.photos).toHaveLength(2);
    const no = await guestAlbumApi.start("FRIDINNER", "gst_abcdefghijklmnopqrstuvwx", { contentType: "image/jpeg", bytes: 10, consent: true });
    expect(no).toMatchObject({ ok: false, message: "The album opens once the night has happened." });
    expect(seen).toEqual([
      { url: "http://api.test/guest/plans/FRIDINNER/album", token: "gst_abcdefghijklmnopqrstuvwx", method: "GET" },
      { url: "http://api.test/guest/plans/FRIDINNER/album/uploads", token: "gst_abcdefghijklmnopqrstuvwx", method: "POST" },
    ]);
  });
});
