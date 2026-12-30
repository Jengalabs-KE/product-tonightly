// pt41: the shared album on the members' night page. It shows only once the plan has happened; the
// view draws what the API sends (switched off, photos, consent tick); the routes go through the
// typed client; the bytes sent carry no location. Photos are made-up fixture files.
import type { AlbumView, Client } from "@tonightly/contracts";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { hasLocation, jpegWithGps } from "../../../../../../packages/contracts/test/image-fixtures";
import { MemberAlbumView, memberAlbum, type MemberAlbumViewProps } from "../_night/Album";
import { phaseOf } from "../_night/card";
import { loadNight } from "../_night/load";
import { NightView, type NightViewProps } from "../_night/NightView";
import { END, ME, PLAN, START, makeWorld } from "./world";

const text = (s: string) => s.replace(/<[^>]+>/g, " ").replace(/&#x27;/g, "'").replace(/&amp;/g, "&").replace(/\s+/g, " ");
const P1 = "11111111-2222-4333-8444-555555555555";
const P2 = "11111111-2222-4333-8444-666666666666";

function album(o: Partial<AlbumView> = {}): AlbumView {
  return {
    planId: PLAN, switchedOn: true, canAdd: true,
    photos: [
      { photoId: P1, url: "https://storage.test/a.jpg?token=r", addedBy: { kind: "guest", firstName: "Testguest" }, mine: false, canRemove: true, addedAt: "2026-12-05T22:00:00.000Z" },
      { photoId: P2, url: null, addedBy: { kind: "member", firstName: "Wanjiru" }, mine: true, canRemove: true, addedAt: "2026-12-05T22:05:00.000Z" },
    ],
    limits: { perPerson: 20, perPlan: 200, maxBytes: 5 * 1024 * 1024 },
    ...o,
  };
}
const view = (o: Partial<MemberAlbumViewProps> = {}) => renderToStaticMarkup(
  <MemberAlbumView album={album()} error={null} busy={null} consent={false} onConsent={() => undefined} onPick={() => undefined} onRemove={() => undefined} {...o} />,
);

async function nightHtml(status: string, slot = <div data-testid="album">album here</div>) {
  const world = makeWorld({ status });
  const r = await loadNight(world.api(ME), PLAN, ME);
  if (r.kind !== "ready") throw new Error(r.kind);
  const now = END + 3600_000;
  const p: NightViewProps = {
    card: r.card, now, phase: phaseOf(r.card, now), travelMin: null, onTravel: () => undefined, marks: null, marksError: null, onRetryMarks: () => undefined,
    onHere: () => undefined, hereBusy: false, onHomeSafe: () => undefined, homeSafeBusy: false, tapError: null, savedNote: null, album: slot,
  };
  return renderToStaticMarkup(<NightView {...p} />);
}

describe("the album on the night page", () => {
  it("shows under Afterwards once the plan has happened", async () => {
    expect(await nightHtml("happened")).toContain('data-testid="album"');
  });

  it("a plan that has not happened, or was called off, has no album", async () => {
    for (const s of ["booked", "locked", "cancelled"]) expect(await nightHtml(s)).not.toContain('data-testid="album"');
    expect(START).toBeLessThan(END);
  });
});

describe("the album view", () => {
  it("is not there at all while photos are off, or not known yet: no empty box", () => {
    const out = view({ album: album({ switchedOn: false, canAdd: false, photos: [] }) });
    expect(out).toBe("");
    expect(view({ album: null })).toBe("");
    // A list that did not load is still said.
    expect(text(view({ album: null, error: "That didn't work on our side." }))).toContain("That didn't work on our side.");
  });

  it("shows guests' and members' photos, the consent tick, and remove where allowed", () => {
    const out = view();
    expect(text(out)).toContain("Added by Testguest");
    expect(text(out)).toContain("Added by you");
    expect(text(out)).toContain("Photo not available just now");
    expect(out).toContain(`album-remove-${P1}`);
    expect(text(out)).toContain("The people in this photo are happy for it to be shared.");
    expect(view({ album: album({ canAdd: false }) })).toContain('data-testid="album-full"');
  });
});

describe("reporting a photo", () => {
  it("a member can report a photo someone else added, not their own; once sent it says so", () => {
    const out = view({ onReport: () => undefined });
    expect(out).toContain(`album-report-${P1}`);
    expect(out).not.toContain(`album-report-${P2}`);
    const sent = view({ onReport: () => undefined, reported: [P1] });
    expect(sent).not.toContain(`album-report-${P1}`);
    expect(text(sent)).toContain("A person will look at it within 24 hours");
  });
});

describe("the album routes", () => {
  it("go through the typed client, and the bytes sent carry no location", async () => {
    const calls: [string, unknown][] = [];
    const api = { call: vi.fn(async (name: string, req: unknown) => {
      calls.push([name, req]);
      if (name === "startAlbumPhoto") return { photoId: P1, uploadUrl: "https://storage.test/u", method: "PUT", headers: {}, expiresAt: "2026-12-05T23:00:00.000Z", maxBytes: 100_000 };
      return album();
    }) } as unknown as Client;
    const routes = memberAlbum(api, PLAN);
    expect((await routes.list()).photos).toHaveLength(2);
    let sent: Uint8Array | null = null;
    await routes.add(new Blob([jpegWithGps() as BlobPart], { type: "image/jpeg" }), true, { redraw: async () => null, put: async (_l, b) => { sent = b; } });
    expect(hasLocation(sent!)).toBe(false);
    await routes.remove(P2);
    await routes.report(P1, "That's me");
    expect(calls.map(([n]) => n)).toEqual(["getAlbum", "startAlbumPhoto", "finishAlbumPhoto", "removeAlbumPhoto", "reportAlbumPhoto"]);
    expect(calls[4]![1]).toEqual({ params: { planId: PLAN, photoId: P1 }, body: { note: "That's me" } });
    expect(calls[1]![1]).toMatchObject({ params: { planId: PLAN }, body: { contentType: "image/jpeg", consent: true } });
    expect(calls[3]![1]).toEqual({ params: { planId: PLAN, photoId: P2 } });
  });
});
