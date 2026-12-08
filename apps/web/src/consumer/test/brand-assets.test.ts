// Plansy v2 brand assets and first impression (pdes02 fix1): app icon, splash, favicon, web icon,
// share cards and page titles. Reads the files as they are committed; draws the share cards for real.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { deflateSync } from "node:zlib";
import React from "react";
import { describe, expect, it } from "vitest";
import { MAX_CARD_BYTES, OG_SIZE, renderCard, siteCard } from "@/app/(guest)/_og/card";
import { CARD_FOOTER, SITE_CARD, clampTitle, inviteLine, inviteOverline, placeOverline, readableWhen } from "@/app/(guest)/_og/text";

// Vitest compiles JSX the classic way (React.createElement); Next compiles it the automatic way.
(globalThis as { React?: typeof React }).React = React;

const WEB = join(import.meta.dirname, "..", "..", "..");
const REPO = join(WEB, "..", "..");
const MOBILE = join(REPO, "apps", "mobile");
const read = (...p: string[]) => readFileSync(join(WEB, ...p), "utf8");

function png(file: string) {
  const b = readFileSync(file);
  expect(b.subarray(0, 8).toString("hex")).toBe("89504e470d0a1a0a");
  return { width: b.readUInt32BE(16), height: b.readUInt32BE(20), colorType: b[25] as number };
}
function pngBytes(b: Buffer) {
  expect(b.subarray(0, 8).toString("hex")).toBe("89504e470d0a1a0a");
  return { width: b.readUInt32BE(16), height: b.readUInt32BE(20) };
}

type AppJson = { expo: { backgroundColor: string; icon: string; ios: { bundleIdentifier: string; icon: { light: string; dark: string } }; android: { adaptiveIcon: Record<string, string> }; web: { favicon: string }; plugins: Array<string | [string, Record<string, unknown>]> } };
const app = JSON.parse(readFileSync(join(MOBILE, "app.json"), "utf8")) as AppJson;
const splash = app.expo.plugins.find((p) => Array.isArray(p) && p[0] === "expo-splash-screen") as [string, { backgroundColor: string; image: string; imageWidth: number; dark: { backgroundColor: string; image: string } }];

describe("app.json: icon, splash and adaptive icon", () => {
  it("splash is Cobalt in light and night in dark, with the mark at 120", () => {
    expect(splash[1].backgroundColor).toBe("#2457F5");
    expect(splash[1].image).toBe("./assets/splash-icon.png");
    expect(splash[1].dark.backgroundColor).toBe("#17181C");
    expect(splash[1].imageWidth).toBe(120);
    expect(app.expo.backgroundColor).toBe("#F5F6F8");
  });
  it("has the B36 icon, an iOS light and dark icon, the Android adaptive icon and the favicon", () => {
    expect(app.expo.icon).toBe("./assets/icon.png");
    expect(app.expo.ios.icon).toEqual({ light: "./assets/icon.png", dark: "./assets/icon-dark.png" });
    expect(app.expo.android.adaptiveIcon).toEqual({ foregroundImage: "./assets/adaptive-icon.png", backgroundColor: "#2457F5" });
    expect(app.expo.web.favicon).toBe("./assets/favicon.png");
  });
  it("app.json has no conflict markers and the permanent app ID", () => {
    const raw = readFileSync(join(MOBILE, "app.json"), "utf8");
    expect(raw).not.toMatch(/^(<<<<<<<|=======|>>>>>>>)/m);
    expect(app.expo.ios.bundleIdentifier).toBe("com.jengalabs.plansy");
  });
  it("every asset path app.json names exists", () => {
    const paths = JSON.stringify(app).match(/\.\/assets\/[A-Za-z0-9_.-]+/g) ?? [];
    expect(paths.length).toBeGreaterThanOrEqual(7);
    for (const p of new Set(paths)) expect(existsSync(join(MOBILE, p)), p).toBe(true);
  });
});

describe("rendered PNGs", () => {
  const A = (f: string) => join(MOBILE, "assets", f);
  it("icon.png and icon-dark.png are 1024 × 1024 and opaque (no alpha channel)", () => {
    for (const f of ["icon.png", "icon-dark.png", "adaptive-icon-background.png"]) {
      const h = png(A(f));
      expect([f, h.width, h.height, h.colorType]).toEqual([f, 1024, 1024, 2]);
    }
  });
  it("adaptive foreground, splash and favicon are rendered, square and carry alpha", () => {
    expect(png(A("adaptive-icon.png"))).toEqual({ width: 1024, height: 1024, colorType: 6 });
    expect(png(A("adaptive-icon-foreground.png"))).toEqual({ width: 1024, height: 1024, colorType: 6 });
    expect(png(A("splash-icon.png"))).toMatchObject({ width: 512, height: 512, colorType: 6 });
    expect(png(A("splash-icon-dark.png"))).toMatchObject({ width: 480, height: 480, colorType: 6 });
    expect(png(A("favicon.png"))).toMatchObject({ width: 48, height: 48 });
  });
  it("the render script reads brand/v2/logo/, not the v1 logo", () => {
    const s = readFileSync(join(REPO, "scripts", "render-icons.mjs"), "utf8");
    expect(s).toContain("brand/v2/logo");
    expect(s).not.toMatch(/tonightly-(icon|mark)/);
  });
});

describe("web icon and metadata", () => {
  it("app/icon.svg is the v2 Plansy icon", () => {
    const icon = read("app", "icon.svg");
    expect(icon).toBe(readFileSync(join(REPO, "brand", "v2", "logo", "plansy-icon.svg"), "utf8"));
    expect(icon).toContain("Plansy app icon");
    expect(icon).toContain("#4F7DFF");
  });
  it("root layout: Plansy title, template, application name, site name, alt and theme colours", () => {
    const s = read("app", "layout.tsx");
    expect(s).toContain('title: { default: "Plansy: plans with your people", template: "%s · Plansy" }');
    expect(s).toContain('applicationName: "Plansy"');
    expect(s).toContain('siteName: "Plansy"');
    expect(s).toContain('alt: "Plansy"');
    expect(s).toContain('color: "#F5F6F8"');
    expect(s).toContain('color: "#17181C"');
  });
  it("home, get the app and the venue pages carry Plansy titles", () => {
    expect(read("app", "(consumer)", "page.tsx")).toContain('title: { absolute: "Plansy: plans with your people" }');
    expect(read("app", "(consumer)", "get-the-app", "page.tsx")).toMatch(/title: "Get the app", description: "Plansy for iPhone/);
    expect(read("app", "(venue)", "layout.tsx")).toContain('title: { default: "Plansy for venues", template: "%s · Plansy for venues" }');
  });
  it("the invite alt texts say Plansy", () => {
    expect(read("app", "(guest)", "p", "[code]", "opengraph-image.tsx")).toContain('alt = "A Plansy plan invite"');
    expect(read("app", "(guest)", "party", "[code]", "opengraph-image.tsx")).toContain('alt = "A Plansy party invite"');
  });
});

describe("no Tonightly or 'Tonight, sorted' in what this part owns", () => {
  const brandFiles = [
    ["app", "icon.svg"],
    ["public", "plansy-wordmark-dark.svg"],
    ["app", "(guest)", "_og", "card.tsx"],
    ["app", "(guest)", "_og", "logo.ts"],
    ["app", "(guest)", "_og", "text.ts"],
    ["app", "(guest)", "p", "[code]", "opengraph-image.tsx"],
    ["app", "(guest)", "party", "[code]", "opengraph-image.tsx"],
    ["src", "consumer", "lib", "share-card.tsx"],
    ["app", "(consumer)", "cards", "site", "route.tsx"],
    ["app", "(consumer)", "cards", "event", "[eventId]", "route.tsx"],
    ["app", "(consumer)", "cards", "place", "[placeId]", "route.tsx"],
  ];
  it("brand and card files carry no old name, moon, orange or tagline", () => {
    for (const f of brandFiles) {
      const s = read(...f);
      expect(s, f.join("/")).not.toMatch(/tonightly/i);
      expect(s, f.join("/")).not.toMatch(/tonight, sorted/i);
      expect(s, f.join("/")).not.toMatch(/moon|#FFB54F|#FF7A45|#FFC95C|#2A2140|#4A2A90/i);
    }
  });
  it("the metadata blocks carry no old name (code names such as @tonightly/* are not metadata)", () => {
    for (const f of [["app", "layout.tsx"], ["app", "(consumer)", "page.tsx"], ["app", "(consumer)", "get-the-app", "page.tsx"], ["app", "(venue)", "layout.tsx"]]) {
      const s = read(...f);
      const block = s.slice(s.indexOf("export const metadata"), s.indexOf("};", s.indexOf("export const metadata")) + 2);
      expect(block.length, f.join("/")).toBeGreaterThan(40);
      expect(block, f.join("/")).not.toMatch(/tonightly|tonight, sorted/i);
    }
  });
  it("cards never set all-caps or letter spacing (the cause of the doubled word gaps)", () => {
    const s = read("app", "(guest)", "_og", "card.tsx");
    expect(s).not.toMatch(/textTransform|uppercase|letterSpacing/);
  });
  it("the site card line and footer are the Plansy words", () => {
    expect(SITE_CARD).toEqual({ title: "Everyone's in.", line: "Find a place, vote with your crew, go." });
    expect(CARD_FOOTER).toBe("Everyone's in.");
    expect(read("src", "consumer", "lib", "share-card.tsx") + read("app", "(consumer)", "cards", "place", "[placeId]", "route.tsx")).toContain('"On Plansy"');
  });
});

describe("card words", () => {
  it("the invite drops the head count below 3 and keeps it from 3 up", () => {
    expect(inviteLine("Fri 4 Dec · 7:30 – 10pm", 0)).toBe("Fri 4 Dec · 7:30 to 10pm");
    expect(inviteLine("Fri 4 Dec · 7:30 – 10pm", 1)).toBe("Fri 4 Dec · 7:30 to 10pm");
    expect(inviteLine("Fri 4 Dec · 7:30 – 10pm", 2)).toBe("Fri 4 Dec · 7:30 to 10pm");
    expect(inviteLine("Fri 4 Dec · 7:30 – 10pm", 3)).toBe("Fri 4 Dec · 7:30 to 10pm · 3 people");
    expect(inviteLine("Fri 4 Dec · 7:30 – 10pm", 12)).toBe("Fri 4 Dec · 7:30 to 10pm · 12 people");
    expect(inviteLine("Date to be agreed", null)).toBe("Date to be agreed");
  });
  it("the over-line keeps the organiser's first name, or says a friend", () => {
    expect(inviteOverline("Amina")).toBe("Amina invited you to");
    expect(inviteOverline(null)).toBe("A friend invited you to");
    expect(inviteOverline("  ")).toBe("A friend invited you to");
  });
  it("the place over-line is the area only, in sentence case", () => {
    expect(placeOverline("Milimani")).toBe("Milimani");
    expect(placeOverline(null)).toBe("Nairobi");
    expect(placeOverline("Milimani")).not.toMatch(/Business|·/);
  });
  it("time ranges read 'to' and long titles are cut with an ellipsis", () => {
    expect(readableWhen("7:30pm – 1am")).toBe("7:30pm to 1am");
    expect(clampTitle("A".repeat(200)).endsWith("…")).toBe(true);
    expect(clampTitle("Dinner  at   Mama's")).toBe("Dinner at Mama's");
  });
  it("the invite files use the head-count rule and the outage card never says expired", () => {
    const plan = read("app", "(guest)", "p", "[code]", "opengraph-image.tsx");
    expect(plan).toContain("inviteLine(formatWhen(p.planDate, p.proposedWindow), p.memberCount)");
    expect(plan).toContain('r.reason === "expired" ? "This link has expired" : "Open the plan"');
  });
});

describe("the share card is drawn at 1200 × 630", () => {
  const out = process.env.CARD_OUT;
  async function draw(name: string, res: Response) {
    const bytes = Buffer.from(await res.arrayBuffer());
    if (out) {
      mkdirSync(out, { recursive: true });
      writeFileSync(join(out, `${name}.png`), bytes);
    }
    expect(res.headers.get("content-type")).toBe("image/png");
    return pngBytes(bytes);
  }
  it("the site card", async () => {
    expect(await draw("site", await siteCard())).toEqual(OG_SIZE);
  });
  it("a card with no photo", async () => {
    expect(await draw("place-nophoto", await renderCard({ overline: "Milimani", title: "Mama Oliech Restaurant", line: "Restaurant · KSh 1,500 to 2,500" }))).toEqual(OG_SIZE);
  });
  it("a card with a 60-character name", async () => {
    const title = "The Very Long Name of a Restaurant That Never Seems to End.."; // 60 characters
    expect(title).toHaveLength(60);
    expect(await draw("place-long", await renderCard({ overline: "Milimani", title, line: "Restaurant · KSh 1,500 to 2,500" }))).toEqual(OG_SIZE);
    expect(await draw("invite-long", await renderCard({ overline: "Amina invited you to", title, line: "Fri 4 Dec · 7:30 to 10pm · 5 people", pill: "Vote in your browser. No app needed." }))).toEqual(OG_SIZE);
  });
  it("a card with a photo", async () => {
    const photo = `data:image/png;base64,${readFileSync(join(MOBILE, "assets", "icon.png")).toString("base64")}`;
    expect(await draw("event-photo", await renderCard({ overline: "Fri 4 Dec · 7:30pm", title: "Sunset Rooftop Session", line: "Skyline Lounge", photo }))).toEqual(OG_SIZE);
  });
  it("the plan invite and party invite", async () => {
    expect(await draw("invite", await renderCard({ overline: inviteOverline("Amina"), title: "Friday dinner", line: inviteLine("Fri 4 Dec · 7:30 – 10pm", 2), pill: "Vote in your browser. No app needed." }))).toEqual(OG_SIZE);
    expect(await draw("party", await renderCard({ overline: inviteOverline(null), title: "Wanjiku's 30th", line: "Sat 5 Dec · 8pm · Kilimani · 18+", pill: "RSVP in your browser. No app needed." }))).toEqual(OG_SIZE);
  });
});

/** A 480 × 630 PNG of seeded noise: the worst case for a photo, which no PNG squeezes small. */
function noisePhoto() {
  const w = 480;
  const h = 630;
  const raw = Buffer.alloc((w * 3 + 1) * h);
  let seed = 12345;
  for (let i = 0; i < raw.length; i++) {
    seed = (seed * 1103515245 + 12345) & 0x7fffffff;
    raw[i] = i % (w * 3 + 1) === 0 ? 0 : (seed >> 16) & 0xff;
  }
  const crcTable = Array.from({ length: 256 }, (_, n) => {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    return c >>> 0;
  });
  const crc = (b: Buffer) => {
    let c = 0xffffffff;
    for (const x of b) c = (crcTable[(c ^ x) & 0xff] as number) ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
  };
  const chunk = (type: string, data: Buffer) => {
    const len = Buffer.alloc(4);
    len.writeUInt32BE(data.length);
    const body = Buffer.concat([Buffer.from(type), data]);
    const sum = Buffer.alloc(4);
    sum.writeUInt32BE(crc(body));
    return Buffer.concat([len, body, sum]);
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8;
  ihdr[9] = 2;
  const png = Buffer.concat([Buffer.from("89504e470d0a1a0a", "hex"), chunk("IHDR", ihdr), chunk("IDAT", deflateSync(raw)), chunk("IEND", Buffer.alloc(0))]);
  return `data:image/png;base64,${png.toString("base64")}`;
}

describe("every share card is under 100 KB (WhatsApp drops a bigger preview image)", () => {
  const LONG = "The Very Long Name of a Restaurant That Never Seems to End.."; // 60 characters
  const KINDS: Array<[string, () => Promise<Response>]> = [
    ["site", () => siteCard()],
    ["site with a pill", () => siteCard("Get the app")],
    ["plan invite", () => renderCard({ overline: inviteOverline("Amina"), title: "Friday dinner", line: inviteLine("Fri 4 Dec · 7:30 – 10pm", 5), pill: "Vote in your browser. No app needed." })],
    ["party invite", () => renderCard({ overline: inviteOverline(null), title: "Wanjiku's 30th", line: "Sat 5 Dec · 8pm · Kilimani · 18+", pill: "RSVP in your browser. No app needed." })],
    ["place", () => renderCard({ overline: placeOverline("Milimani"), title: "Mama Oliech Restaurant", line: "Restaurant · KSh 1,500 to 2,500" })],
    ["event", () => renderCard({ overline: "Fri 4 Dec · 7:30pm", title: "Sunset Rooftop Session", line: "Skyline Lounge" })],
    ["long title", () => renderCard({ overline: inviteOverline("Amina"), title: LONG.repeat(4), line: "Fri 4 Dec · 7:30 to 10pm · 12 people", pill: "Vote in your browser. No app needed." })],
    ["photo that fits", () => renderCard({ overline: "Fri 4 Dec · 7:30pm", title: "Sunset Rooftop Session", line: "Skyline Lounge", photo: `data:image/png;base64,${readFileSync(join(MOBILE, "assets", "icon.png")).toString("base64")}` })],
    ["photo too big for a PNG", () => renderCard({ overline: "Fri 4 Dec · 7:30pm", title: "Sunset Rooftop Session", line: "Skyline Lounge", photo: noisePhoto() })],
    ["photo that cannot be read", () => renderCard({ overline: "Fri 4 Dec · 7:30pm", title: "Sunset Rooftop Session", photo: "data:image/png;base64,AAAA" })],
  ];

  it.each(KINDS)("%s", async (_name, make) => {
    const res = await make();
    expect(res.headers.get("content-type")).toBe("image/png");
    const bytes = Buffer.from(await res.arrayBuffer());
    expect(pngBytes(bytes)).toEqual(OG_SIZE);
    expect(bytes.byteLength, `${_name} is ${bytes.byteLength} bytes`).toBeLessThan(MAX_CARD_BYTES);
  });

  it("the limit is 100 KB", () => {
    expect(MAX_CARD_BYTES).toBe(100 * 1024);
  });

  it("a photo that would make the card too big is left off, the same card drawn without it", async () => {
    const spec = { overline: "Fri 4 Dec · 7:30pm", title: "Sunset Rooftop Session", line: "Skyline Lounge" };
    const withNoise = Buffer.from(await (await renderCard({ ...spec, photo: noisePhoto() })).arrayBuffer());
    const plain = Buffer.from(await (await renderCard(spec)).arrayBuffer());
    expect(withNoise.equals(plain)).toBe(true);
  });
});
