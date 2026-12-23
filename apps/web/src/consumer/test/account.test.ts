// The v3 account steps on the web: the taste tiles feed the suggestion engine, food needs map to the
// API's diet and allergy slugs, the consent words match docs/legal/07, and saves made without an
// account stay in this browser and move to the account at sign-in.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { TASTE_TILES, tasteFromOnboarding } from "../../../../../packages/ranking/src/taste";
import { BROWSER_SAVES_KEY, isKept, moveBrowserSaves, pruneBrowserSaves, readBrowserSaves, toggleBrowserSave, type KeptStore } from "../session/browserKept";
import { C_CON, C_LOC, C_PER, C_SEN, FOOD_NEEDS, TASTES, afterCode, codeHelp, sensitiveFromNeeds, toggle } from "../session/onboarding";

const flat = (s: string) => s.replace(/\s+/g, " ");
const legal = flat(readFileSync(new URL("../../../../../docs/legal/07-consent-wording.md", import.meta.url), "utf8").replace(/\*\*/g, ""));

function memory(): KeptStore & { data: Map<string, string> } {
  const data = new Map<string, string>();
  return { data, getItem: (k) => data.get(k) ?? null, setItem: (k, v) => void data.set(k, v), removeItem: (k) => void data.delete(k) };
}

describe("taste pick", () => {
  it("every v3 tile is a taste tile of the suggestion engine and gives it weights", () => {
    const ids = TASTE_TILES.map((t) => t.id);
    for (const t of TASTES) expect(ids).toContain(t.key);
    const p = tasteFromOnboarding({ tiles: TASTES.map((t) => t.key) });
    expect(Object.keys(p.categoryWeights).length).toBeGreaterThan(0);
  });

  it("toggle adds, removes and keeps to the cap", () => {
    expect(toggle([], "a")).toEqual(["a"]);
    expect(toggle(["a"], "a")).toEqual([]);
    expect(toggle(["a", "b"], "c", 2)).toEqual(["a", "b"]);
  });
});

describe("food needs", () => {
  it("map to diet, faith rule and allergy slugs", () => {
    expect(sensitiveFromNeeds(["halal", "vegetarian", "nut_allergy", "gluten_free"])).toEqual({
      allergies: ["peanut", "tree_nut", "gluten"],
      diet: ["vegetarian"],
      faithRules: ["halal"],
    });
    expect(sensitiveFromNeeds([])).toEqual({ allergies: [], diet: [], faithRules: [] });
    expect(FOOD_NEEDS.map((n) => n.key)).toEqual(["halal", "vegetarian", "no_pork", "nut_allergy", "gluten_free"]);
  });
});

describe("consent words", () => {
  it("C-PER and C-SEN are the exact docs/legal/07 v1 words", () => {
    for (const w of [C_PER.title, C_PER.body, C_PER.yes, C_PER.no, C_SEN.body, C_SEN.checkbox, C_SEN.ifNo]) expect(legal).toContain(flat(w));
    expect(C_PER.version).toBe("c-per-1");
    expect(C_SEN.version).toBe("c-sen-1");
    // pb6: the words Privacy shows when contacts or location are turned back on.
    for (const w of [C_LOC, C_CON]) for (const t of [w.title, w.body, w.yes, w.no, w.ifNo]) expect(legal).toContain(flat(t));
    expect(C_LOC.version).toBe("c-loc-1");
    expect(C_CON.version).toBe("c-con-1");
  });
});

describe("after the code", () => {
  it("new accounts name themselves; returning ones see what moved, or go straight on", () => {
    expect(afterCode({ firstName: null }, 0)).toBe("name");
    expect(afterCode({ firstName: "Wanjiru" }, 2)).toBe("done");
    expect(afterCode({ firstName: "Wanjiru" }, 0)).toBe("next");
    expect(afterCode({ firstName: "Wanjiru", deleteAt: "2026-12-20T00:00:00Z" }, 3)).toBe("privacy");
  });

  it("the code help gives the API's real expiry", () => {
    expect(codeHelp(300)).toContain("Codes last 5 minutes");
    expect(codeHelp(60)).toContain("Codes last 1 minute,");
  });
});

describe("saves in this browser", () => {
  const place = { kind: "place" as const, placeId: "00000000-0000-4000-8000-000000000001" };
  const event = { kind: "event" as const, eventId: "00000000-0000-4000-8000-000000000002" };

  it("save and unsave, newest first, nothing about the person", () => {
    const s = memory();
    expect(toggleBrowserSave(s, place, "Rooftop A")).toBe(true);
    expect(toggleBrowserSave(s, event, "Gig B")).toBe(true);
    expect(readBrowserSaves(s).map((x) => x.name)).toEqual(["Gig B", "Rooftop A"]);
    expect(isKept(s, place.placeId)).toBe(true);
    expect(toggleBrowserSave(s, place, "Rooftop A")).toBe(false);
    expect(isKept(s, place.placeId)).toBe(false);
    expect(Object.keys(JSON.parse(s.data.get(BROWSER_SAVES_KEY)!)[0]).sort()).toEqual(["name", "savedAt", "target"]);
  });

  it("a thing to do is kept, then moves to the account at sign-in; a gone one is dropped", async () => {
    const s = memory();
    const thing = { kind: "activity" as const, activityId: "00000000-0000-4000-8000-000000000003" };
    const gone = { kind: "activity" as const, activityId: "00000000-0000-4000-8000-000000000004" };
    expect(toggleBrowserSave(s, thing, "Pottery C")).toBe(true);
    toggleBrowserSave(s, gone, "Walk D");
    expect(isKept(s, thing.activityId)).toBe(true);
    const sent: unknown[] = [];
    const api = { call: async (_name: string, req: { body: { activityId?: string } }) => {
      if (req.body.activityId === gone.activityId) throw Object.assign(new Error("gone"), { status: 404 });
      sent.push(req.body);
      return {};
    } };
    expect(await moveBrowserSaves(api as never, s)).toEqual(["Pottery C"]);
    expect(sent).toEqual([{ activityId: thing.activityId }]);
    expect(readBrowserSaves(s)).toEqual([]);
  });

  it("broken or missing storage keeps nothing and never throws", () => {
    const s = memory();
    s.setItem(BROWSER_SAVES_KEY, "{not json");
    expect(readBrowserSaves(s)).toEqual([]);
    expect(readBrowserSaves(null)).toEqual([]);
    expect(toggleBrowserSave(null, place, "x")).toBe(false);
  });

  it("a saved place, event or thing to do that was taken down leaves the browser; offline keeps the rest", async () => {
    const s = memory();
    const ids = ["1", "2", "3"].map((n) => `00000000-0000-4000-8000-00000000000${n}`);
    ids.forEach((id, i) => toggleBrowserSave(s, i === 1 ? { kind: "event", eventId: id } : i === 2 ? { kind: "activity", activityId: id } : { kind: "place", placeId: id }, `Saved ${i + 1}`));
    const api = (down: string[], code = "not_found") => ({
      call: async (name: string, opts: { params: { placeId?: string; eventId?: string; activityId?: string } }) => {
        const id = (opts.params.placeId ?? opts.params.eventId ?? opts.params.activityId)!;
        if (down.includes(id)) throw Object.assign(new Error("offline"), { status: 503 });
        if (id !== ids[0]) throw Object.assign(new Error(`${name}: gone`), { status: 404, code });
        return {};
      },
    }) as unknown as Parameters<typeof pruneBrowserSaves>[0];
    // Newest first: 3 is asked first. Offline there: nothing is dropped.
    await pruneBrowserSaves(api([ids[2]!]), s);
    expect(readBrowserSaves(s).map((x) => x.name)).toEqual(["Saved 3", "Saved 2", "Saved 1"]);
    // A 404 that is not our API's own answer (a wrong address, say) drops nothing.
    await pruneBrowserSaves(api([], "unknown"), s);
    expect(readBrowserSaves(s)).toHaveLength(3);
    await pruneBrowserSaves(api([]), s);
    expect(readBrowserSaves(s).map((x) => x.name)).toEqual(["Saved 1"]);
  });

  it("move to the account at sign-in: already saved counts, gone is dropped, other errors stay", async () => {
    const s = memory();
    const ids = ["1", "2", "3", "4"].map((n) => `00000000-0000-4000-8000-00000000000${n}`);
    ids.forEach((id, i) => toggleBrowserSave(s, { kind: "place", placeId: id }, `Place ${i + 1}`));
    const calls: unknown[] = [];
    const api = {
      call: async (_name: string, opts: { body: { placeId?: string } }) => {
        calls.push(opts.body);
        const id = opts.body.placeId;
        if (id === ids[1]) throw Object.assign(new Error("exists"), { status: 409 });
        if (id === ids[2]) throw Object.assign(new Error("gone"), { status: 404 });
        if (id === ids[3]) throw Object.assign(new Error("down"), { status: 503 });
        return { save: { id: "s" } };
      },
    } as unknown as Parameters<typeof moveBrowserSaves>[0];
    const moved = await moveBrowserSaves(api, s);
    expect(calls).toHaveLength(4);
    expect(moved.sort()).toEqual(["Place 1", "Place 2"]);
    expect(readBrowserSaves(s).map((x) => x.name)).toEqual(["Place 4"]);
  });
});
