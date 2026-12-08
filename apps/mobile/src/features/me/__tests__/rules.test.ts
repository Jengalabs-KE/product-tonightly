/**
 * B17's rules without screens: the composer model, Activity's helpers, consent words against the
 * legal pack, and the route table against B30's and B24's real contracts.
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { routes } from "@tonightly/contracts";
import { describe, expect, it } from "vitest";
import * as takesContract from "../../../../../api/src/modules/takes/contract";
import { DELETION_GRACE_DAYS, DeletionStatus, privacyRoutes, RequestDeletionBody } from "../../../../../api/src/modules/privacy/contract";
import { notifyRoutes } from "../../../../../../packages/contracts/src/notify";
import { bucket, hrefFor, iconFor } from "../../activity";
import { latestConsents, SETTINGS_LINES, C_MIC, ASKS, plansy } from "../../settings/consents";
import { blocker, cleanCustomTag, createBody, EMPTY, fromTake, halfStep, overallLabel, starTap, suggestionsFrom, toggle, updateBody } from "../../takes/model";
import { inCache } from "../../takes/files";
import { BADGE, criteriaLine, photoUrl } from "../../takes/TakeBlock";
import { b17Routes } from "../data/routes";
import { isUuid, nav } from "../nav";
import { humanise } from "../Profile";
import { ago, artFor, nameOf } from "../ui";
import { ME, PLACE, take } from "./b17Fake";

const read = (p: string) => readFileSync(resolve(process.cwd(), "../..", p), "utf8");

describe("composer model", () => {
  it("half steps from 1 to 5, the left half of a star is n - 0.5", () => {
    expect([halfStep(0), halfStep(2.2), halfStep(2.3), halfStep(7)]).toEqual([1, 2, 2.5, 5]);
    expect(starTap(4, true)).toBe(3.5);
    expect(starTap(4, false)).toBe(4);
    expect(starTap(1, true)).toBe(1);
    expect(overallLabel(4.5)).toBe("Loved it");
    expect(overallLabel(null)).toBe("Tap the stars");
  });

  it("Post waits for stars, a text under 2,000 characters and every photo", () => {
    expect(blocker(EMPTY)).toBe("Pick your stars first.");
    expect(blocker({ ...EMPTY, overall: 4 })).toBeNull();
    expect(blocker({ ...EMPTY, overall: 4, text: "x".repeat(2001) })).toMatch(/2,000/);
    expect(blocker({ ...EMPTY, overall: 4, photos: [{ localUri: "a", path: null, state: "uploading" }] })).toMatch(/photos/);
  });

  it("sends only what was given, and a body B30's own schema accepts", () => {
    const body = createBody({ ...EMPTY, overall: 4.5, text: "  Great nyama  ", tags: ["live-music"], criteria: { food: 5 },
      photos: [{ localUri: "a", path: `${ME}/a.jpg`, state: "ready" }, { localUri: "b", path: null, state: "failed" }],
      voice: { id: "11111111-1111-4111-8111-111111111111", transcript: "", text: "", language: "en", suggested: { overall: null, criteria: {}, tags: [] }, expiresAt: "" } },
      { kind: "place", id: PLACE }, "22222222-2222-4222-8222-222222222222");
    expect(body).toEqual({ placeId: PLACE, overall: 4.5, criteria: { food: 5 }, text: "Great nyama", tags: ["live-music"], photos: [{ path: `${ME}/a.jpg` }],
      planId: "22222222-2222-4222-8222-222222222222", draftId: "11111111-1111-4111-8111-111111111111" });
    expect(takesContract.CreateTakeBody.safeParse(body).success).toBe(true);
    const bare = createBody({ ...EMPTY, overall: 3 }, { kind: "event", id: PLACE });
    expect(bare).toEqual({ eventId: PLACE, overall: 3 });
    expect(takesContract.CreateTakeBody.safeParse(bare).success).toBe(true);
    expect(takesContract.CreateTakeBody.safeParse(createBody({ ...EMPTY, overall: 4, isSafetyReport: true }, { kind: "place", id: PLACE })).success).toBe(true);
  });

  it("an edit sends only what changed (a cleared text as null); nothing changed sends nothing", () => {
    const t = take({ id: "33333333-3333-4333-8333-333333333333", overall: 4, text: "Nice", tags: ["chill"], criteria: { food: 4 } });
    const d = fromTake(t);
    expect(updateBody(d, t)).toBeNull();
    const u = updateBody({ ...d, overall: 3.5, text: "" }, t)!;
    expect(u).toEqual({ overall: 3.5, text: null });
    expect(takesContract.UpdateTakeBody.safeParse(u).success).toBe(true);
  });

  it("Tilly's suggestions are offered, never applied, and only when they differ", () => {
    const voice = { id: "x", transcript: "t", text: "t", language: "en", suggested: { overall: 4.4, criteria: {}, tags: ["chill", "live-music"] }, expiresAt: "" };
    expect(suggestionsFrom({ ...EMPTY, voice })).toEqual({ overall: 4.5, tags: ["chill", "live-music"] });
    expect(suggestionsFrom({ ...EMPTY, voice, overall: 4.5, tags: ["chill"] })).toEqual({ overall: null, tags: ["live-music"] });
    expect(suggestionsFrom(EMPTY)).toEqual({ overall: null, tags: [] });
  });

  it("custom tags are trimmed and capped; toggles respect the limit", () => {
    expect(cleanCustomTag("  best   chapati \n in town ")).toBe("best chapati in town");
    expect(cleanCustomTag("x".repeat(60))).toHaveLength(40);
    expect(toggle(["a", "b"], "c", 2)).toEqual(["a", "b"]);
    expect(toggle(["a", "b"], "a", 2)).toEqual(["b"]);
  });
});

describe("cards and labels", () => {
  it("badges use the app's name and the levels of docs/product/06", () => {
    expect(BADGE).toEqual({ v0: null, v1: "Visited", v2: "Booked with Plansy", v3: "Verified receipt" });
  });
  it("criteria line, names, illustrations, slugs", () => {
    expect(criteriaLine(take({ id: "a", criteria: { food: 5, vibe: 4.5 } }))).toBe("Food 5 · Vibe 4.5");
    expect(nameOf(null)).toBe("Former user");
    expect(nameOf({ firstName: null, handle: "zawadi" })).toBe("@zawadi");
    expect(artFor("food", "street-food")).toBe("grill");
    expect(artFor("nightlife")).toBe("music");
    expect(humanise("street-food")).toBe("Street food");
    expect(ago(new Date(Date.now() - 3 * 3600_000).toISOString())).toBe("3h ago");
  });
  it("photos load only from a configured base or a full address", () => {
    expect(photoUrl(`${ME}/a.jpg`, undefined)).toBeNull();
    expect(photoUrl(`${ME}/a.jpg`, "https://cdn.example/takes/")).toBe(`https://cdn.example/takes/${ME}/a.jpg`);
    expect(photoUrl("file:///x.jpg", undefined)).toBe("file:///x.jpg");
  });
});

describe("Activity", () => {
  it("opens the shell's allowed links and B17's Take links; anything else opens nothing", () => {
    expect(hrefFor("tonightly://plan/00000000-0000-4000-8000-000000000001/vote")).toBe("/plan/00000000-0000-4000-8000-000000000001/vote");
    expect(hrefFor(`tonightly://take/${PLACE}`)).toBe(nav.take(PLACE));
    expect(hrefFor("https://evil.example/phish")).toBeNull();
    expect(hrefFor("tonightly://settings/delete")).toBeNull();
  });
  it("groups by Nairobi day and picks an icon by type", () => {
    const now = new Date("2026-12-04T18:00:00+03:00");
    expect(bucket("2026-12-04T08:00:00+03:00", now)).toBe("Today");
    expect(bucket("2026-12-01T08:00:00+03:00", now)).toBe("This week");
    expect(bucket("2026-11-01T08:00:00+03:00", now)).toBe("Earlier");
    expect(iconFor("take_comment")).toBe("pencil-simple-line");
    expect(iconFor("booking_confirmed")).toBe("storefront");
    expect(iconFor("mystery_kind")).toBe("bell");
  });
});

describe("navigation", () => {
  it("every link B17 builds is a page of /seen or /settings, with IDs encoded", () => {
    expect(nav.take(PLACE)).toBe(`/seen?view=take&id=${PLACE}`);
    expect(nav.write({ kind: "place", id: PLACE, name: "Kiko's & Co" })).toBe(`/seen?view=write&kind=place&id=${PLACE}&name=Kiko's%20%26%20Co`);
    expect(nav.settings("delete")).toBe("/settings?page=delete");
    expect(isUuid(PLACE)).toBe(true);
    expect(isUuid("../etc")).toBe(false);
  });
});

describe("files the app may delete from the phone", () => {
  it("only inside the app's own cache folder", () => {
    const ios = "file:///var/mobile/Containers/Data/Application/AB12/Library/Caches/";
    expect(inCache(`${ios}ExpoAudio/rec-1.m4a`, ios)).toBe(true);
    expect(inCache("file:///private/var/mobile/Containers/Data/Application/AB12/Library/Caches/ImageManipulator/x.jpg", ios)).toBe(true);
    expect(inCache("file:///data/user/0/app/cache/ImagePicker/a%20b.jpg", "file:///data/user/0/app/cache")).toBe(true);
    expect(inCache("file:///storage/emulated/0/DCIM/Camera/IMG_1.jpg", "file:///data/user/0/app/cache/")).toBe(false);
    expect(inCache("content://media/external/images/1", "file:///data/user/0/app/cache/")).toBe(false);
    expect(inCache("file:///data/user/0/app/cache/../files/keep.json", "file:///data/user/0/app/cache/")).toBe(false);
    expect(inCache("blob:http://localhost/1", null)).toBe(false);
  });
});

describe("consent words follow docs/legal/07 (with the app's new name)", () => {
  const doc = read("docs/legal/07-consent-wording.md").replace(/\*\*/g, "").replace(/Tonightly/g, "Plansy");
  const section = (id: string) => {
    const start = doc.indexOf(`## ${id} v1`);
    expect(start).toBeGreaterThan(0);
    return doc.slice(start, doc.indexOf("\n## ", start + 5));
  };
  it("C-MIC: title, body, buttons, version", () => {
    const s = section("C-MIC");
    expect(s).toContain(`Title: ${C_MIC.title}`);
    expect(s).toContain(`Body: ${C_MIC.body}`);
    expect(s).toContain(`[${C_MIC.yes}] [${C_MIC.no}]`);
    expect(C_MIC.version).toBe("c-mic-1");
  });
  it("each Settings line is the document's", () => {
    const ids: Record<string, string> = { location: "C-LOC", contacts: "C-CON", personalisation: "C-PER" };
    for (const l of SETTINGS_LINES.filter((x) => ids[x.type])) {
      const s = section(ids[l.type]!);
      // C-PER's settings line is the label alone ("Personalised picks [On/Off]"); the others carry a line.
      if (l.type === "personalisation") expect(s, l.type).toContain(`Settings line: ${l.label} [On/Off]`);
      else expect(s.toLowerCase(), l.type).toContain(l.line.replace(/\.$/, "").toLowerCase());
      if (l.offNote) expect(s, l.type).toContain(l.offNote);
    }
  });
  it("re-asks in Settings show Plansy, never the old name", () => {
    for (const w of Object.values(ASKS)) expect(JSON.stringify(w)).not.toMatch(/Tonightly/);
    expect(plansy({ title: "Tonightly", body: "Tonightly x", yes: "y", no: "n", ifNo: "" }).body).toBe("Plansy x");
  });
  it("the newest answer per type wins", () => {
    const m = latestConsents([
      { type: "location", granted: true, at: "2026-11-30T10:00:00Z" },
      { type: "location", granted: false, at: "2026-11-30T11:00:00Z" },
    ]);
    expect(m.get("location")?.granted).toBe(false);
  });
});

describe("route table against the real contracts", () => {
  const real: Record<string, { method: string; path: string; access: string; file?: string }> = { ...takesContract.takeRoutes, ...notifyRoutes, ...privacyRoutes };
  for (const [name, def] of Object.entries(b17Routes)) {
    if (def.backend !== "built") continue;
    it(`${name} (${def.owner})`, () => {
      const r = real[name];
      expect(r, `${name} is gone from ${def.owner}'s contract`).toBeTruthy();
      expect({ method: def.method, path: def.path, access: def.access }).toEqual({ method: r!.method, path: r!.path, access: r!.access });
    });
  }
  it("data rights use B37's privacy routes: what the app sends and reads, a zip where the API sends one", () => {
    expect(b17Routes.requestAccountDeletion).toMatchObject({ method: privacyRoutes.requestAccountDeletion.method, path: privacyRoutes.requestAccountDeletion.path, backend: "built" });
    expect(b17Routes.downloadMyData).toMatchObject({ method: privacyRoutes.downloadMyData.method, path: privacyRoutes.downloadMyData.path, backend: "built", file: privacyRoutes.downloadMyData.file });
    expect(privacyRoutes.requestAccountDeletion.status).toBe(202);
    // The body the delete page sends, both ways, passes the API's strict schema; the old shape does not.
    for (const keepTakes of [true, false]) expect(RequestDeletionBody.safeParse({ confirm: "DELETE", keepTakes }).success).toBe(true);
    expect(RequestDeletionBody.safeParse({ confirm: "delete", keepTakes: false }).success).toBe(false);
    // The fake's 202 is a real DeletionStatus, so the screen tests read what the API answers.
    expect(DeletionStatus.safeParse({ scheduled: true, deleteAt: "2026-12-15T17:00:00.000Z", keepTakes: false, dueBy: "2026-12-16" }).success).toBe(true);
    // No route the API lacks is left in the app's table.
    for (const n of ["deleteAccount", "listDataRequests", "requestDataExport"]) expect(Object.prototype.hasOwnProperty.call(b17Routes, n), n).toBe(false);
  });
  it("the delete page's '7 days' is the API's grace period", () => {
    expect(DELETION_GRACE_DAYS).toBe(7);
    const page = read("apps/mobile/src/features/settings/Data.tsx");
    expect(page).toContain(`After ${DELETION_GRACE_DAYS} days we delete your account`);
    expect(page).not.toMatch(/opens soon/i);
  });
  it("no proposed route clashes with a route that exists", () => {
    const all = Object.values({ ...routes, ...takesContract.takeRoutes, ...notifyRoutes, ...privacyRoutes }).map((r) => `${r.method} ${r.path}`);
    for (const [n, d] of Object.entries(b17Routes)) if (d.backend === "pending") expect(all.includes(`${d.method} ${d.path}`), n).toBe(false);
  });
  it("no B17 route is already in the shared table (use useApi() for those)", () => {
    for (const n of Object.keys(b17Routes)) expect(Object.prototype.hasOwnProperty.call(routes, n), n).toBe(false);
  });
});
