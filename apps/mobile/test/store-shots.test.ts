// The store screenshot pipeline (scripts/store-shots): its settings and checks, without a browser.
// @vitest-environment node
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import { EMPTY_COPY, ERROR_COPY } from "../../../packages/ui-native/src/lib/copy";
import { verifyOutputs } from "../scripts/store-shots/check.mjs";
import { parseArgs } from "../scripts/store-shots/cli.mjs";
import {
  DARK_SUFFIX, DEFAULT_OUT, DEFAULT_PORT, DEVICES, ERROR_TEST_IDS, PORT_RANGE, SCREENS, STORE_RULES,
  expectedFiles, fileName, findForbidden, resolveRoute, screensFor, stalePngs,
} from "../scripts/store-shots/config.mjs";
import { startServer } from "../scripts/store-shots/server.mjs";
import { isFakePhone } from "../../../packages/fixtures/src/phones";
import { isAllowedUrl } from "../scripts/store-shots/net.mjs";
import { checkPng, decodePng, encodePng, readPngInfo, toOpaquePng } from "../scripts/store-shots/png.mjs";

const ids = { plan: "plan-1", place: (n: string) => (n === "Ndizi Grill" ? "place-1" : null), event: (t: string) => (t === "Rooftop house sessions" ? "event-1" : null) };

/** A small picture: left half opaque red, right half see-through blue. */
function picture(width: number, height: number) {
  const rgba = Buffer.alloc(width * height * 4);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) rgba.set(x < width / 2 ? [255, 0, 0, 255] : [0, 0, 255, 128], (y * width + x) * 4);
  }
  return { width, height, rgba };
}

const tmp = mkdtempSync(join(tmpdir(), "store-shots-test-"));
afterAll(() => rmSync(tmp, { recursive: true, force: true }));

describe("sizes follow each store's rules", () => {
  it("final pixels are viewport x scale", () => {
    for (const d of DEVICES) {
      expect({ w: d.viewport.width * d.scale, h: d.viewport.height * d.scale }).toEqual({ w: d.width, h: d.height });
    }
  });

  it("covers the iPhone 6.9 inch, the iPad 13 inch and an Android phone, each with a rule", () => {
    expect(DEVICES.map((d) => d.id)).toEqual(["ios-69", "ios-ipad13", "android-phone"]);
    for (const d of DEVICES) expect(STORE_RULES[d.id as keyof typeof STORE_RULES], d.id).toBeTruthy();
  });

  it("Apple sizes are on Apple's list", () => {
    const apple = (id: string) => DEVICES.find((d) => d.id === id)!;
    const on = (id: string) => (STORE_RULES[id as "ios-69"] as { accepted: number[][] }).accepted.some(([w, h]) => w === apple(id).width && h === apple(id).height);
    expect(on("ios-69")).toBe(true);
    expect(on("ios-ipad13")).toBe(true);
    expect([apple("ios-69").width, apple("ios-69").height]).toEqual([1320, 2868]);
    expect([apple("ios-ipad13").width, apple("ios-ipad13").height]).toEqual([2064, 2752]);
  });

  it("the Android phone size is within Google Play's limits", () => {
    const d = DEVICES.find((x) => x.id === "android-phone")!;
    const r = STORE_RULES["android-phone"];
    expect(Math.min(d.width, d.height)).toBeGreaterThanOrEqual(r.minSide);
    expect(Math.max(d.width, d.height)).toBeLessThanOrEqual(r.maxSide);
    expect(Math.max(d.width, d.height) / Math.min(d.width, d.height)).toBeLessThanOrEqual(r.maxRatio);
  });
});

describe("screens", () => {
  it("there are 5 to 8, with unique ids and unique, ordered file names", () => {
    expect(SCREENS.length).toBeGreaterThanOrEqual(5);
    expect(SCREENS.length).toBeLessThanOrEqual(8);
    expect(new Set(SCREENS.map((s) => s.id)).size).toBe(SCREENS.length);
    const names = SCREENS.map((s) => s.file);
    expect(new Set(names).size).toBe(names.length);
    expect([...names].sort()).toEqual(names);
    for (const n of names) expect(n).toMatch(/^\d\d-[a-z-]+$/);
  });

  it("file names are unique across light and dark, and in every device folder", () => {
    const all = expectedFiles({ dark: true });
    expect(new Set(all.map((f) => f.path)).size).toBe(all.length);
    expect(fileName(SCREENS[0]!, true)).toBe(`${SCREENS[0]!.file}${DARK_SUFFIX}.png`);
  });

  it("every screen has a route, a root testID and content testIDs", () => {
    for (const s of SCREENS) {
      expect(s.route, s.id).toMatch(/^\//);
      expect(s.ready, s.id).toBeTruthy();
      expect(s.content.length, s.id).toBeGreaterThan(0);
      for (const c of s.content) expect(c, s.id).toMatch(/^[a-z0-9_-]+\*?$/);
      expect(() => resolveRoute(s.route, ids), s.id).not.toThrow();
      expect(resolveRoute(s.route, ids)).not.toMatch(/[{}]/);
    }
  });

  it("covers Today, Explore, a place, an event, a plan vote, Ask Tilly and Me", () => {
    expect(SCREENS.map((s) => s.id)).toEqual(["today", "explore", "place", "event", "plan", "ask", "me"]);
  });

  it("routes with a token that has no match, or an unknown token, are errors", () => {
    expect(() => resolveRoute("/place/{place:Nowhere}", ids)).toThrow(/no place called/);
    expect(() => resolveRoute("/x/{bogus}", ids)).toThrow(/unknown token/);
    expect(resolveRoute("/plan/{plan}/vote", ids)).toBe("/plan/plan-1/vote");
  });

  it("expects one file per screen and device, less the screens skipped on a device", () => {
    const ipad = DEVICES.find((d) => d.id === "ios-ipad13")!;
    expect(screensFor(ipad).map((s) => s.id)).not.toContain("place");
    expect(expectedFiles().length).toBe(DEVICES.length * SCREENS.length - 1);
    expect(expectedFiles({ dark: true }).length).toBe(2 * (DEVICES.length * SCREENS.length - 1));
    for (const f of expectedFiles()) {
      const d = DEVICES.find((x) => x.id === f.device)!;
      expect([f.width, f.height]).toEqual([d.width, d.height]);
    }
  });
});

describe("the check for empty, loading and unfinished screens", () => {
  it("catches the words that mark them", () => {
    for (const t of ["Voice is coming soon", "Reporting opens soon", "Opening soon", "Illustration: photos coming", "Loading", "Plansy Coming soon", "Fixture data", "Made-up Friend A"]) {
      expect(findForbidden(t), t).not.toBeNull();
    }
  });

  it("catches every empty-state and error title the app's UI kit can show", () => {
    for (const e of [...Object.values(EMPTY_COPY), ...Object.values(ERROR_COPY)]) expect(findForbidden(e.title), e.title).not.toBeNull();
  });

  it("lets real content through", () => {
    for (const t of ["Saturday brunch Tomorrow Huddle open Vote", "Closed now · opens 9pm", "Searched our places and events, and the web · 1s", "Rooftop house sessions"]) {
      expect(findForbidden(t), t).toBeNull();
    }
  });

  it("knows the screens the app draws when it breaks", () => {
    expect(ERROR_TEST_IDS).toContain("error-boundary");
  });
});

describe("the PNG check", () => {
  const opaque = encodePng(picture(8, 12));
  const withAlpha = encodePng(picture(8, 12), { alpha: true });

  it("accepts a plain RGB file of the declared size", () => {
    expect(checkPng(opaque, { width: 8, height: 12 })).toEqual([]);
    expect(readPngInfo(opaque)).toMatchObject({ width: 8, height: 12, bitDepth: 8, colorType: 2, hasAlpha: false });
  });

  it("rejects a wrong size", () => {
    expect(checkPng(opaque, { width: 1320, height: 2868 }).join()).toMatch(/size is 8x12, want 1320x2868/);
  });

  it("rejects a file with an alpha channel", () => {
    expect(readPngInfo(withAlpha).hasAlpha).toBe(true);
    expect(checkPng(withAlpha, { width: 8, height: 12 }).join()).toMatch(/alpha/);
  });

  it("rejects bytes that are not a whole PNG", () => {
    expect(checkPng(Buffer.from("not a picture at all, just words and more words"), { width: 8, height: 12 })).toEqual(["not a PNG"]);
    expect(checkPng(opaque.subarray(0, opaque.length - 20), { width: 8, height: 12 }).length).toBeGreaterThan(0);
    const damaged = Buffer.from(opaque);
    damaged[40] = (damaged[40]! + 1) % 256;
    expect(checkPng(damaged, { width: 8, height: 12 }).length).toBeGreaterThan(0);
  });

  it("turns the browser's RGBA picture into the same picture without alpha", () => {
    const out = toOpaquePng(withAlpha);
    expect(checkPng(out, { width: 8, height: 12 })).toEqual([]);
    const { rgba } = decodePng(out);
    expect([...rgba.subarray(0, 4)]).toEqual([255, 0, 0, 255]); // opaque red stays red
    expect([...rgba.subarray(7 * 4, 7 * 4 + 4)]).toEqual([127, 127, 255, 255]); // half see-through blue sits on white
  });
});

describe("the output check", () => {
  it("passes good files and reports a missing file, a wrong size and an alpha channel", async () => {
    const dir = join(tmp, "out");
    mkdirSync(join(dir, "d"), { recursive: true });
    writeFileSync(join(dir, "d", "good.png"), encodePng(picture(8, 12)));
    writeFileSync(join(dir, "d", "small.png"), encodePng(picture(4, 4)));
    writeFileSync(join(dir, "d", "alpha.png"), encodePng(picture(8, 12), { alpha: true }));
    const want = (name: string) => ({ device: "d", path: `d/${name}.png`, width: 8, height: 12 });
    expect(await verifyOutputs(dir, [want("good")])).toEqual([]);
    const problems = await verifyOutputs(dir, [want("good"), want("gone"), want("small"), want("alpha")]);
    expect(problems.join("\n")).toMatch(/d\/gone\.png: missing/);
    expect(problems.join("\n")).toMatch(/d\/small\.png: size is 4x4/);
    expect(problems.join("\n")).toMatch(/d\/alpha\.png: has an alpha/);
    expect(problems.some((p) => p.startsWith("d/good.png"))).toBe(false);
  });
});

describe("the forbidden text list also knows the fixtures' own test markers", () => {
  it("catches .example.test websites, fx_ Instagram handles and the +254 000 fake phone range", () => {
    for (const t of ["Website: ndizi-grill.example.test", "Instagram: fx_ndizi_grill", "Call +254 000 250003", "+254000250003"]) {
      expect(findForbidden(t), t).not.toBeNull();
    }
    expect(findForbidden("Follow us on Instagram: ndizigrill · +254 722 000 111")).toBeNull();
  });

  it("names the stale pictures a device folder holds beyond this run's files", () => {
    const files = expectedFiles({ devices: DEVICES.filter((d) => d.id === "ios-69"), dark: false });
    const names = ["01-today.png", "01-today-dark.png", "99-gone.png", "notes.txt"];
    expect(stalePngs(names, "ios-69", files)).toEqual(["01-today-dark.png", "99-gone.png"]);
    expect(stalePngs(["01-today.png"], "ios-69", files)).toEqual([]);
  });
});

describe("the made-up world (world.mjs) and the preview server (server.mjs)", () => {
  const mobile = join(__dirname, "..");
  const tsx = join(mobile, "../api/node_modules/tsx/dist/esm/index.mjs");

  /** The world loads the app's TypeScript fakes, so it runs in a child process with tsx, as the runner does. */
  function readWorld(): Record<string, string> {
    const code = `
      import { makeWorld } from ${JSON.stringify(join(mobile, "scripts/store-shots/world.mjs"))};
      const w = makeWorld({ now: Date.parse("2026-12-11T15:30:00.000Z") });
      await w.signIn("store-shots-test");
      const { planId } = await w.seedPlan();
      const paths = ["/me", "/feeds/tonight", "/feeds/events_tonight", "/feeds/new_this_week", "/events", "/places", "/search?q=grill", "/me/takes",
        "/plans/" + planId, "/places/" + w.placeId("Ndizi Grill"), "/events/" + w.eventId("Rooftop house sessions")];
      const out = {};
      for (const p of paths) out[p] = await (await w.api("http://api.test" + p, { method: "GET", headers: {} })).text();
      process.stdout.write(JSON.stringify(out));
    `;
    return JSON.parse(execFileSync(process.execPath, ["--import", tsx, "--input-type=module", "-e", code], { cwd: mobile, maxBuffer: 32 * 1024 * 1024, encoding: "utf8" }));
  }

  it("answers every route the screens use, with plain wording and only fake phone numbers", () => {
    const bodies = readWorld();
    expect(Object.keys(bodies).length).toBeGreaterThan(8);
    for (const [path, raw] of Object.entries(bodies)) {
      expect(raw.length, path).toBeGreaterThan(2);
      // The source credit line of a place is data about the made-up record, not a screen's wording; every other field must be plain.
      const body = raw.replace(/"credits":\[[^\]]*\]/g, '"credits":[]');
      expect(body, path).not.toMatch(/made-up|fixture/i);
      for (const phone of raw.match(/\+254\d{9}/g) ?? []) expect(isFakePhone(phone), `${path}: ${phone}`).toBe(true);
    }
  }, 120_000);

  it("the server refuses a path that climbs out of the web build with 400", async () => {
    const dist = join(tmp, "dist");
    mkdirSync(dist, { recursive: true });
    writeFileSync(join(dist, "index.html"), "<html></html>");
    const server = await startServer({ port: 5187, dist, getWorld: () => null as never });
    try {
      const bad = await fetch(`${server.origin}/..%2f..%2fpackage.json`);
      expect(bad.status).toBe(400);
      expect((await fetch(`${server.origin}/some/route`)).status).toBe(200);
    } finally {
      await server.close();
    }
  });
});

describe("nothing leaves the machine", () => {
  const origin = "http://127.0.0.1:5188";

  it("allows the local preview server and pages that never touch the network", () => {
    expect(isAllowedUrl(`${origin}/`, origin)).toBe(true);
    expect(isAllowedUrl(`${origin}/api/me?x=1`, origin)).toBe(true);
    expect(isAllowedUrl("data:image/png;base64,AAAA", origin)).toBe(true);
    expect(isAllowedUrl("blob:http://127.0.0.1:5188/abc", origin)).toBe(true);
    expect(isAllowedUrl("about:blank", origin)).toBe(true);
  });

  it("refuses an outside address", () => {
    for (const u of [
      "https://example.com/", "http://example.com/a.png", "https://fonts.googleapis.com/css", "http://8.8.8.8/", "http://127.0.0.1:5189/", "http://127.0.0.1:80/",
      "http://localhost:5188/", "https://127.0.0.1:5188/", "ws://127.0.0.1:5188/socket", "wss://example.com/", "ftp://127.0.0.1/", "http://127.0.0.1:5188@evil.example/", "http://[::1]:5188/", "not a url", "",
    ]) {
      expect(isAllowedUrl(u, origin), u).toBe(false);
    }
  });
});

describe("the command line", () => {
  const cwd = "/work/apps/mobile";

  it("defaults: the port is in 5180-5189, the output is in the git-ignored folder", () => {
    const o = parseArgs([], {}, cwd);
    expect(o.port).toBe(DEFAULT_PORT);
    expect(PORT_RANGE).toEqual([5180, 5189]);
    expect(o.port).toBeGreaterThanOrEqual(5180);
    expect(o.port).toBeLessThanOrEqual(5189);
    expect(o.out).toBe(`${cwd}/${DEFAULT_OUT}`);
    expect(o.dark).toBe(false);
    expect(o.devices).toBe(DEVICES);
  });

  it("refuses a port outside 5180-5189 and unknown options, devices and screens", () => {
    expect(() => parseArgs(["--port", "3000"], {}, cwd)).toThrow(/5180 to 5189/);
    expect(() => parseArgs([], { PREVIEW_PORT: "5190" }, cwd)).toThrow(/5180 to 5189/);
    expect(() => parseArgs(["--upload"], {}, cwd)).toThrow(/unknown option/);
    expect(() => parseArgs(["--device", "ios-99"], {}, cwd)).toThrow(/unknown device/);
    expect(() => parseArgs(["--screen", "nope"], {}, cwd)).toThrow(/unknown screen/);
    expect(() => parseArgs(["--out"], {}, cwd)).toThrow(/needs a value/);
  });

  it("--out and the environment change the folder; --dark and filters work", () => {
    expect(parseArgs(["--out", "/tmp/x"], {}, cwd).out).toBe("/tmp/x");
    expect(parseArgs([], { STORE_SHOTS_OUT: "/tmp/y" }, cwd).out).toBe("/tmp/y");
    const o = parseArgs(["--dark", "--device", "ios-69", "--screen", "me,today"], {}, cwd);
    expect(o.dark).toBe(true);
    expect(o.devices.map((d: { id: string }) => d.id)).toEqual(["ios-69"]);
    expect(o.screens.map((s: { id: string }) => s.id)).toEqual(["today", "me"]);
  });

  it("the output folder is git-ignored", () => {
    expect(readFileSync(join(__dirname, "../.gitignore"), "utf8").split("\n")).toContain(`${DEFAULT_OUT}/`);
  });
});
