import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";
import { MARK_DARK_SVG, WORDMARK_DARK_SVG, svgDataUri } from "./logo";

/** The WhatsApp link card: 1200 × 630, night gradient, brand fonts (OFL, copied in fonts/). */
export const OG_SIZE = { width: 1200, height: 630 };

const FONT_DIR = join(process.cwd(), "app", "(guest)", "_og", "fonts");
let fonts: Promise<{ display: Buffer; body: Buffer }> | null = null;
function loadFonts() {
  fonts ??= Promise.all([
    readFile(join(FONT_DIR, "BricolageGrotesque_800ExtraBold.ttf")),
    readFile(join(FONT_DIR, "PlusJakartaSans_600SemiBold.ttf")),
  ]).then(([display, body]) => ({ display, body }));
  fonts.catch(() => {
    fonts = null; // try again next time instead of failing every card until a restart
  });
  return fonts;
}

export type CardText = {
  overline: string;
  title: string;
  when: string;
  /** The Glow pill: "Vote in your browser. No app needed." */
  cta: string;
};

export async function linkCard(t: CardText): Promise<ImageResponse> {
  const f = await loadFonts();
  const title = t.title.length > 42 ? `${t.title.slice(0, 40).trimEnd()}…` : t.title;
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", justifyContent: "space-between",
        padding: "64px 72px", background: "linear-gradient(135deg, #2A2140 0%, #4A2A90 100%)", color: "#FFFFFF", fontFamily: "Body", position: "relative" }}>
        <img src={svgDataUri(MARK_DARK_SVG)} width={560} height={560} alt="" style={{ position: "absolute", right: -80, top: -60, opacity: 0.9 }} />
        <div style={{ display: "flex", flexDirection: "column", maxWidth: 820 }}>
          <div style={{ fontSize: 34, color: "#FFB54F", letterSpacing: 0.5 }}>{t.overline}</div>
          <div style={{ fontFamily: "Display", fontSize: title.length > 24 ? 76 : 92, lineHeight: 1.04, letterSpacing: -2, marginTop: 14 }}>{title}</div>
          <div style={{ fontSize: 36, color: "#E9E3FF", marginTop: 18 }}>{t.when}</div>
        </div>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <img src={svgDataUri(WORDMARK_DARK_SVG)} width={330} height={67} alt="" />
          <div style={{ display: "flex", background: "#FFB54F", color: "#221C2B", fontSize: 28, padding: "16px 28px", borderRadius: 999 }}>{t.cta}</div>
        </div>
      </div>
    ),
    {
      ...OG_SIZE,
      fonts: [
        { name: "Display", data: f.display, weight: 800, style: "normal" },
        { name: "Body", data: f.body, weight: 600, style: "normal" },
      ],
      headers: { "cache-control": "public, max-age=300" },
    },
  );
}
