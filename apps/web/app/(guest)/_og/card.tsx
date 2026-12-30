import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";
import { WORDMARK_DARK_SVG, svgDataUri, wordmarkWidth } from "./logo";
import { CARD_FOOTER, SITE_CARD, clampTitle } from "./text";

/**
 * The share card, 1200 × 630, one layout for every link: plan invite, party, place, event and site.
 * Dark grey background, the Plansy wordmark top left, the title (two lines at most), one line,
 * "Everyone's in." at the foot. An optional photo takes the right-hand 480 px under the scrim, but
 * only if the finished PNG is still under 100 KB; no route passes one today.
 * Colours are the v2 tokens (brand/v2/tokens.json); the font is Figtree (OFL, copied in fonts/).
 */
export const OG_SIZE = { width: 1200, height: 630 };

const C = {
  bg: "#17181C", // grey-950
  title: "#F3F4F6", // grey-50
  text: "#D3D6DC", // grey-200
  muted: "#9EA2AA", // grey-300
  surface: "#FFFFFF",
  ink: "#17181C",
  scrim: "linear-gradient(to bottom, #17181C00, #17181CB3)",
};
const MARGIN = 64;
const PHOTO_WIDTH = 480;

const FONT_DIR = join(process.cwd(), "app", "(guest)", "_og", "fonts");
let fonts: Promise<{ extraBold: Buffer; semiBold: Buffer }> | null = null;
export function loadFonts() {
  fonts ??= Promise.all([
    readFile(join(FONT_DIR, "Figtree_800ExtraBold.ttf")),
    readFile(join(FONT_DIR, "Figtree_600SemiBold.ttf")),
  ]).then(([extraBold, semiBold]) => ({ extraBold, semiBold }));
  fonts.catch(() => {
    fonts = null; // try again next time instead of failing every card until a restart
  });
  return fonts;
}

export type CardSpec = {
  /** Small line above the title, sentence case. */
  overline?: string;
  title: string;
  /** One line under the title. */
  line?: string;
  /** A white pill under the line, e.g. "Vote in your browser. No app needed." */
  pill?: string;
  /** A photo of the place or event, only when one exists. Never an illustration. */
  photo?: string | null;
  /** Leaves out "Everyone's in.", for a plan or an event that is called off. */
  noFooter?: boolean;
  /** Three lines for the title, in smaller letters when it is long (place and event cards). */
  longTitle?: boolean;
};

/**
 * Every card must stay under this many bytes: WhatsApp drops a preview image that is too big
 * (plan/17 T33). The plain card is far below it. A photo drawn into a PNG is not, so a card with a
 * photo that comes out over the limit is drawn again without the photo.
 */
export const MAX_CARD_BYTES = 100 * 1024;

export async function renderCard(spec: CardSpec): Promise<Response> {
  if (spec.photo) {
    try {
      const drawn = await draw(spec);
      const bytes = await drawn.arrayBuffer();
      if (bytes.byteLength <= MAX_CARD_BYTES) return new Response(bytes, { status: 200, headers: drawn.headers });
    } catch {
      // The photo could not be fetched or read: the card is still worth sending without it.
    }
    return draw({ ...spec, photo: null });
  }
  return draw(spec);
}

async function draw(spec: CardSpec): Promise<ImageResponse> {
  const f = await loadFonts();
  const title = clampTitle(spec.title, spec.longTitle ? 100 : undefined);
  const small = spec.longTitle && title.length > 48;
  const photo = spec.photo || null;
  const footer = spec.noFooter || title === CARD_FOOTER ? null : CARD_FOOTER;
  const columnWidth = photo ? OG_SIZE.width - PHOTO_WIDTH : OG_SIZE.width;
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", background: C.bg, color: C.title, fontFamily: "Figtree" }}>
        <div style={{ display: "flex", flexDirection: "column", justifyContent: "space-between", width: columnWidth, height: "100%", padding: MARGIN }}>
          <div style={{ display: "flex" }}>
            <img src={svgDataUri(WORDMARK_DARK_SVG)} width={wordmarkWidth(48)} height={48} alt="" />
          </div>
          <div style={{ display: "flex", flexDirection: "column" }}>
            {spec.overline ? <div style={{ display: "flex", fontSize: 32, lineHeight: "40px", fontWeight: 600, color: C.text, marginBottom: 12 }}>{spec.overline}</div> : null}
            <div style={{ display: "block", fontSize: small ? 56 : 72, lineHeight: small ? "62px" : "76px", fontWeight: 800, color: C.title, lineClamp: spec.longTitle ? 3 : 2, textOverflow: "ellipsis" }}>{title}</div>
            {spec.line ? <div style={{ display: "flex", fontSize: 32, lineHeight: "40px", fontWeight: 600, color: C.text, marginTop: 16 }}>{spec.line}</div> : null}
            {spec.pill ? (
              <div style={{ display: "flex", marginTop: 28 }}>
                <div style={{ display: "flex", background: C.surface, color: C.ink, fontSize: 28, lineHeight: "34px", fontWeight: 600, padding: "14px 28px", borderRadius: 999 }}>{spec.pill}</div>
              </div>
            ) : null}
          </div>
          <div style={{ display: "flex", fontSize: 28, lineHeight: "34px", fontWeight: 600, color: C.muted, height: 34 }}>{footer}</div>
        </div>
        {photo ? (
          <div style={{ display: "flex", position: "relative", width: PHOTO_WIDTH, height: "100%" }}>
            <img src={photo} width={PHOTO_WIDTH} height={OG_SIZE.height} alt="" style={{ objectFit: "cover" }} />
            <div style={{ position: "absolute", left: 0, top: 0, width: PHOTO_WIDTH, height: OG_SIZE.height, background: C.scrim }} />
          </div>
        ) : null}
      </div>
    ),
    {
      ...OG_SIZE,
      fonts: [
        { name: "Figtree", data: f.extraBold, weight: 800, style: "normal" },
        { name: "Figtree", data: f.semiBold, weight: 600, style: "normal" },
      ],
      headers: { "cache-control": "public, max-age=300" },
    },
  );
}

/** The card when a page cannot be read (or the link has nothing to say): the site line. */
export function siteCard(pill?: string): Promise<Response> {
  return renderCard({ title: SITE_CARD.title, line: SITE_CARD.line, pill });
}

export type CardText = {
  overline: string;
  title: string;
  /** "Fri 4 Dec · 7:30 to 10pm", with the head count when 3 or more are in. */
  when: string;
  /** The white pill: "Vote in your browser. No app needed." */
  cta: string;
};

/** The invite card for a plan or a party. */
export function linkCard(t: CardText): Promise<Response> {
  return renderCard({ overline: t.overline, title: t.title, line: t.when, pill: t.cta });
}
