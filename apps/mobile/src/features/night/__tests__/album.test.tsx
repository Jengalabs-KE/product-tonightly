// pt41: the shared album on the phone's night screen, with a fake port (no phone, no server), and the
// live port's steps with a fake client and a fake phone. Photos are made-up; no real people.
import { ApiCallError, type AlbumView, type Client } from "@tonightly/contracts";
import { ThemeProvider } from "@tonightly/ui-native";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AlbumError, liveAlbum, NEEDS_CONSENT, type AlbumPhone, type AlbumPort } from "../data/album";
import { NightAlbum } from "../ui/Album";
import { hookedUp, listening } from "@/src/shell/__tests__/listening";

const PLAN = "0b8f2b5e-3c1d-4a2b-9c8d-7e6f5a4b3c2d";
const P1 = "11111111-2222-4333-8444-555555555555";
const P2 = "11111111-2222-4333-8444-666666666666";

function album(o: Partial<AlbumView> = {}): AlbumView {
  return {
    planId: PLAN, switchedOn: true, canAdd: true,
    photos: [
      { photoId: P1, url: "https://storage.test/a.jpg?token=r", addedBy: { kind: "guest", firstName: "Testguest" }, mine: false, canRemove: false, addedAt: "2026-12-05T22:00:00.000Z" },
      { photoId: P2, url: "https://storage.test/b.jpg?token=r", addedBy: { kind: "member", firstName: "Wanjiru" }, mine: true, canRemove: true, addedAt: "2026-12-05T22:05:00.000Z" },
    ],
    limits: { perPerson: 20, perPlan: 200, maxBytes: 5 * 1024 * 1024 },
    ...o,
  };
}

const wrap = (ui: ReactNode) => <ThemeProvider theme="light" fonts="system">{ui}</ThemeProvider>;
const id = (t: string) => screen.getByTestId(t);

function fakePort(first: AlbumView): AlbumPort & { added: boolean[]; removed: string[]; reports: string[] } {
  const added: boolean[] = [];
  const removed: string[] = [];
  const reports: string[] = [];
  return {
    added, removed, reports,
    report: vi.fn(async (_p: string, photoId: string) => { reports.push(photoId); }),
    list: vi.fn(async () => first),
    add: vi.fn(async (_p: string, consent: boolean) => {
      added.push(consent);
      return album({ photos: [...first.photos, { photoId: "11111111-2222-4333-8444-777777777777", url: "https://storage.test/c.jpg", addedBy: { kind: "member", firstName: "Amani" }, mine: true, canRemove: true, addedAt: "2026-12-05T23:00:00.000Z" }] });
    }),
    remove: vi.fn(async (_p: string, photoId: string) => {
      removed.push(photoId);
      return album({ photos: first.photos.filter((p) => p.photoId !== photoId) });
    }),
  };
}

afterEach(cleanup);

describe("the album on the night screen", () => {
  it("shows guests' and members' photos, with remove only on one's own", async () => {
    render(wrap(<NightAlbum planId={PLAN} port={fakePort(album())} />));
    await waitFor(() => expect(id("album-photos")).toBeTruthy());
    expect(id(`album-photo-${P1}`).textContent).toContain("Added by Testguest");
    expect(id(`album-photo-${P2}`).textContent).toContain("Added by you");
    expect(screen.queryByTestId(`album-remove-${P1}`)).toBeNull();
    expect(id(`album-remove-${P2}`)).toBeTruthy();
  });

  it("adds a photo only after the consent tick, then shows it", async () => {
    const port = fakePort(album());
    render(wrap(<NightAlbum planId={PLAN} port={port} />));
    await waitFor(() => expect(id("album-add-button")).toBeTruthy());
    fireEvent.click(id("album-add-button"));
    expect(port.added).toEqual([]);
    fireEvent.click(id("album-consent"));
    fireEvent.click(id("album-add-button"));
    await waitFor(() => expect(port.added).toEqual([true]));
    await waitFor(() => expect(id("album-photo-11111111-2222-4333-8444-777777777777")).toBeTruthy());
  });

  it("removes one's own photo", async () => {
    const port = fakePort(album());
    render(wrap(<NightAlbum planId={PLAN} port={port} />));
    fireEvent.click(await screen.findByTestId(`album-remove-${P2}`));
    await waitFor(() => expect(screen.queryByTestId(`album-photo-${P2}`)).toBeNull());
    expect(port.removed).toEqual([P2]);
  });

  it("reports someone else's photo and says a person will look; one's own has no report button", async () => {
    const port = fakePort(album());
    render(wrap(<NightAlbum planId={PLAN} port={port} />));
    expect(screen.queryByTestId(`album-report-${P2}`)).toBeNull();
    fireEvent.click(await screen.findByTestId(`album-report-${P1}`));
    await waitFor(() => expect(id(`album-reported-${P1}`).textContent).toContain("within 24 hours"));
    expect(port.reports).toEqual([P1]);
  });

  it("sends the report through the typed client", async () => {
    const calls: [string, unknown][] = [];
    const api = { call: vi.fn(async (n: string, r: unknown) => { calls.push([n, r]); return { received: true }; }) } as never;
    await liveAlbum(api).report(PLAN, P1);
    expect(calls).toEqual([["reportAlbumPhoto", { params: { planId: PLAN, photoId: P1 }, body: {} }]]);
  });

  it("says photos are not switched on when there is no Storage, with no crash and nothing to add", async () => {
    render(wrap(<NightAlbum planId={PLAN} port={fakePort(album({ switchedOn: false, canAdd: false, photos: [] }))} />));
    expect((await screen.findByTestId("album-off")).textContent).toContain("Photos are not switched on here yet.");
    expect(screen.queryByTestId("album-add")).toBeNull();
  });

  it("a refusal from the API shows in words (a plan that has not happened has no album)", async () => {
    const port = fakePort(album());
    port.list = vi.fn(async () => { throw new ApiCallError(409, "conflict", "The album opens once the night has happened."); });
    render(wrap(<NightAlbum planId={PLAN} port={port} />));
    expect((await screen.findByTestId("album-error")).textContent).toContain("The album opens once the night has happened.");
    expect(screen.queryByTestId("album-add")).toBeNull();
  });
});

describe("the live album port", () => {
  function fakes(o: { picked?: string | null; bytes?: number } = {}) {
    const calls: [string, unknown][] = [];
    const api = { call: vi.fn(async (name: string, req: unknown) => {
      calls.push([name, req]);
      if (name === "startAlbumPhoto") return { photoId: P1, uploadUrl: "https://storage.test/u", method: "PUT", headers: {}, expiresAt: "2026-12-05T23:00:00.000Z", maxBytes: 100 };
      return album();
    }) } as unknown as Client;
    const steps: string[] = [];
    const phone: AlbumPhone = {
      pick: async () => (steps.push("pick"), o.picked === undefined ? "file:///cache/picked.jpg" : o.picked),
      clean: async (uri) => (steps.push(`clean ${uri}`), { uri: "file:///cache/clean.jpg", bytes: o.bytes ?? 50 }),
      put: async (_l, uri) => { steps.push(`put ${uri}`); },
      discard: async (uri) => { steps.push(`discard ${uri}`); },
    };
    return { api, phone, calls, steps };
  }

  it("re-draws the photo, sends only the clean copy, says done, and tidies both files", async () => {
    const f = fakes();
    await liveAlbum(f.api, f.phone).add(PLAN, true, 100);
    expect(f.steps).toEqual(["pick", "clean file:///cache/picked.jpg", "put file:///cache/clean.jpg", "discard file:///cache/picked.jpg", "discard file:///cache/clean.jpg"]);
    expect(f.calls.map(([n]) => n)).toEqual(["startAlbumPhoto", "finishAlbumPhoto"]);
    expect(f.calls[0]![1]).toEqual({ params: { planId: PLAN }, body: { contentType: "image/jpeg", bytes: 50, consent: true } });
  });

  it("without the tick nothing is picked; a cancelled picker sends nothing; too big is refused before any link", async () => {
    const f = fakes();
    await expect(liveAlbum(f.api, f.phone).add(PLAN, false)).rejects.toThrow(NEEDS_CONSENT);
    expect(f.steps).toEqual([]);
    const c = fakes({ picked: null });
    expect(await liveAlbum(c.api, c.phone).add(PLAN, true)).toBeNull();
    expect(c.calls).toEqual([]);
    const big = fakes({ bytes: 101 });
    await expect(liveAlbum(big.api, big.phone).add(PLAN, true, 100)).rejects.toThrow(AlbumError);
    expect(big.calls).toEqual([]);
    expect(big.steps).toContain("discard file:///cache/clean.jpg");
  });
});

describe("P6 on the album: M3-15 and M9-05", () => {
  it("holds the photos' place while the list loads, then fades each photo in", async () => {
    let done!: (a: AlbumView) => void;
    const port = { ...fakePort(album()), list: () => new Promise<AlbumView>((r) => (done = r)) };
    render(wrap(<NightAlbum planId={PLAN} port={port} />));
    expect(id("album-skeleton").getAttribute("aria-label")).toBe("Loading the photos");
    done(album());
    await waitFor(() => expect(id("album-photos")).toBeTruthy());
    expect(screen.queryByTestId("album-skeleton")).toBeNull();
    const photo = id(`album-photo-${P1}`).querySelector("img")!;
    expect(photo.getAttribute("data-fade")).toBe("180");
    expect(photo.getAttribute("alt")).toBe("Photo added by Testguest");
  });

  it("the consent tick answers a touch", async () => {
    render(wrap(<NightAlbum planId={PLAN} port={fakePort(album())} />));
    await waitFor(() => expect(id("album-consent")).toBeTruthy());
    const el = id("album-consent");
    await listening(el);
    fireEvent.mouseDown(el, { button: 0 });
    await waitFor(() => expect(Number(el.style.opacity || "1")).toBeLessThan(1));
    fireEvent.mouseUp(el, { button: 0 });
  });

  it("the consent row is at least 44 points tall", async () => {
    render(wrap(<NightAlbum planId={PLAN} port={fakePort(album())} />));
    await waitFor(() => expect(id("album-consent")).toBeTruthy());
    expect(parseFloat(getComputedStyle(id("album-consent")).minHeight)).toBeGreaterThanOrEqual(44);
  });
});

describe("one photo added or removed does not blank the album", () => {
  const P3 = "11111111-2222-4333-8444-777777777777";
  /** Signs every link afresh on each answer, as the server does. */
  function signingPort(): AlbumPort {
    let n = 0;
    const sign = (ids: string[]) => {
      n++;
      return album({ photos: ids.map((photoId) => ({ ...album().photos[0]!, photoId, canRemove: true, url: `https://storage.test/${photoId}?token=${n}` })) });
    };
    return {
      list: async () => sign([P1, P2]),
      add: async () => sign([P1, P2, P3]),
      remove: async () => sign([P1]),
      report: async () => undefined,
    };
  }
  const src = (p: string) => id(`album-photo-${p}`).querySelector("img")!.getAttribute("src");

  afterEach(() => { vi.restoreAllMocks(); });

  it("keeps the links already on screen when a photo is added or removed", async () => {
    render(wrap(<NightAlbum planId={PLAN} port={signingPort()} />));
    await waitFor(() => expect(id("album-photos")).toBeTruthy());
    fireEvent.click(id("album-consent"));
    fireEvent.click(id("album-add-button"));
    await waitFor(() => expect(id(`album-photo-${P3}`)).toBeTruthy());
    expect(src(P1)).toBe(`https://storage.test/${P1}?token=1`);
    expect(src(P2)).toBe(`https://storage.test/${P2}?token=1`);
    expect(src(P3)).toBe(`https://storage.test/${P3}?token=2`);
    // The new photo shows while Remove is still off from the adding.
    await waitFor(() => expect(id(`album-remove-${P2}`).getAttribute("aria-disabled")).toBeNull());
    await hookedUp();
    fireEvent.click(id(`album-remove-${P2}`));
    await waitFor(() => expect(screen.queryByTestId(`album-photo-${P2}`)).toBeNull());
    expect(src(P1)).toBe(`https://storage.test/${P1}?token=1`);
  });

  it("takes the new link once the one on screen is close to its hour", async () => {
    const start = Date.now();
    const clock = vi.spyOn(Date, "now").mockReturnValue(start);
    render(wrap(<NightAlbum planId={PLAN} port={signingPort()} />));
    await waitFor(() => expect(id("album-photos")).toBeTruthy());
    clock.mockReturnValue(start + 55 * 60_000);
    fireEvent.click(id(`album-remove-${P2}`));
    await waitFor(() => expect(screen.queryByTestId(`album-photo-${P2}`)).toBeNull());
    expect(src(P1)).toBe(`https://storage.test/${P1}?token=2`);
  });
});
