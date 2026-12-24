import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";
import type { GuestIDecide, IDecideWallpaper } from "@tonightly/contracts";
import { loadFonts, MAX_CARD_BYTES, OG_SIZE } from "./card";
import { askedBy, dayLine, fitHeadline } from "./i-decide-text";
import { svgDataUri, WORDMARK_DARK_SVG, wordmarkWidth } from "./logo";
import { smallPng } from "./small-png";

/**
 * The "I decide" picture, 1200 x 630 (plan/25): the question itself, large, on a full-size drawing.
 * The six drawings are ours (public/i-decide), so no venue photo and no licence is involved.
 */
const art = new Map<IDecideWallpaper, Promise<string>>();
function wallpaper(name: IDecideWallpaper): Promise<string> {
  let p = art.get(name);
  if (!p) {
    p = readFile(join(process.cwd(), "public", "i-decide", `${name}.svg`), "utf8").then(svgDataUri);
    p.catch(() => art.delete(name)); // try again next time
    art.set(name, p);
  }
  return p;
}

const NIGHT = "#17181C";
const WHITE = "#FFFFFF";
const AMBER = "#FFB547";
const MARGIN = 64;

/**
 * Letters outside the scripts the drawing library sets correctly. It draws left to right and places no
 * marks, so Hebrew comes out back to front, Arabic unjoined and Indic and Thai words misspelled; scripts
 * it has no type for come out as empty boxes. None of this raises an error.
 */
const NO_TYPE = /[^\P{L}\p{scx=Common}\p{scx=Latin}\p{scx=Greek}\p{scx=Cyrillic}\p{scx=Han}\p{scx=Hiragana}\p{scx=Katakana}\p{scx=Hangul}]/u;
export const drawable = (name: string | null): string | null => (name !== null && NO_TYPE.test(name) ? null : name);

/**
 * A name that cannot be drawn right is left out before drawing. Should the library still throw part way,
 * the picture is drawn again without the organiser's name, then without the place's instead, and last
 * without both.
 */
export async function iDecideCard(facts: GuestIDecide, organiser: string | null): Promise<Response> {
  const bg = await wallpaper(facts.wallpaper).catch(() => null);
  const named = { ...facts, place: { ...facts.place, name: drawable(facts.place.name) } };
  const unnamed = { ...facts, place: { ...facts.place, name: null } };
  const by = drawable(organiser);
  for (const [f, who] of [[named, by], [named, null], [unnamed, by]] as const) {
    try {
      return await picture(f, who, bg);
    } catch {
      // Try the next one.
    }
  }
  return picture(unnamed, null, bg);
}

async function picture(facts: GuestIDecide, organiser: string | null, bg: string | null): Promise<Response> {
  for (const art of [bg, null]) {
    const drawn = await draw(facts, organiser, art);
    const png = smallPng(Buffer.from(await drawn.arrayBuffer()));
    // WhatsApp drops a picture that is too big. The question matters more than the drawing.
    if (png.byteLength <= MAX_CARD_BYTES || art === null) return new Response(new Uint8Array(png), { status: 200, headers: { "content-type": "image/png", "cache-control": "public, max-age=300" } });
  }
  throw new Error("unreachable");
}

async function draw(facts: GuestIDecide, organiser: string | null, bg: string | null): Promise<ImageResponse> {
  const f = await loadFonts();
  const { size, lines } = fitHeadline(facts);
  const by = askedBy(facts, organiser);
  const quiet = facts.phase === "off" || facts.phase === "over";
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", position: "relative", background: NIGHT, color: WHITE, fontFamily: "Figtree" }}>
        {bg ? <img src={bg} width={OG_SIZE.width} height={OG_SIZE.height} alt="" style={{ position: "absolute", left: 0, top: 0 }} /> : null}
        {/* Flat, not a gradient: it keeps the file small and the words at 4.5:1 or better everywhere. */}
        <div style={{ position: "absolute", left: 0, top: 0, width: OG_SIZE.width, height: OG_SIZE.height, background: NIGHT, opacity: quiet ? 0.8 : 0.58 }} />
        <div style={{ position: "absolute", left: 0, top: 0, display: "flex", flexDirection: "column", justifyContent: "space-between", width: OG_SIZE.width, height: OG_SIZE.height, padding: MARGIN - 8 }}>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", width: "100%" }}>
            <img src={svgDataUri(WORDMARK_DARK_SVG)} width={wordmarkWidth(48)} height={48} alt="" />
            {by ? <div style={{ display: "flex", fontSize: 36, lineHeight: "44px", fontWeight: 600 }}>{by}</div> : null}
          </div>
          <div style={{ display: "flex", flexDirection: "column" }}>
            {lines.map((l, i) => (
              <div key={i} style={{ display: "flex", whiteSpace: "nowrap", fontSize: size, lineHeight: `${Math.round(size * 1.06)}px`, fontWeight: 800, letterSpacing: "-0.01em" }}>{l}</div>
            ))}
            <div style={{ display: "flex", marginTop: 20, fontSize: 52, lineHeight: "60px", fontWeight: 800, color: quiet ? WHITE : AMBER }}>{dayLine(facts)}</div>
          </div>
        </div>
      </div>
    ),
    {
      ...OG_SIZE,
      fonts: [
        { name: "Figtree", data: f.extraBold, weight: 800, style: "normal" },
        { name: "Figtree", data: f.semiBold, weight: 600, style: "normal" },
      ],
    },
  );
}
