// Share cards (Open Graph images) for place and event pages: night gradient, the drawn wordmark,
// the name and one line. What WhatsApp and other apps show when a link is shared.
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";

export const SHARE_SIZE = { width: 1200, height: 630 };

let wordmark: Promise<string> | null = null;
function wordmarkUri(): Promise<string> {
  wordmark ??= readFile(join(process.cwd(), "public/tonightly-wordmark-dark.svg"), "utf8")
    .then((svg) => `data:image/svg+xml;base64,${Buffer.from(svg).toString("base64")}`)
    .catch(() => "");
  return wordmark;
}

export async function shareCard({ over, title, line }: { over: string; title: string; line: string }) {
  const logo = await wordmarkUri();
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", justifyContent: "space-between", padding: "64px 72px", background: "linear-gradient(135deg, #2A2140 0%, #4A2A90 100%)", color: "#FFFFFF", fontFamily: "sans-serif" }}>
        <div style={{ display: "flex", alignItems: "center" }}>
          {logo ? <img src={logo} height={56} width={275} alt="" /> : null}
        </div>
        <div style={{ display: "flex", flexDirection: "column" }}>
          <div style={{ fontSize: 28, letterSpacing: 4, color: "#FFB54F", textTransform: "uppercase", fontWeight: 700 }}>{over}</div>
          <div style={{ fontSize: title.length > 28 ? 64 : 84, fontWeight: 800, lineHeight: 1.05, marginTop: 16, letterSpacing: -2 }}>{title}</div>
          <div style={{ fontSize: 34, color: "#E9E3FF", marginTop: 20 }}>{line}</div>
        </div>
        <div style={{ fontSize: 28, color: "#E9E3FF" }}>Tonight, sorted. Suggest. Vote. Go.</div>
      </div>
    ),
    SHARE_SIZE,
  );
}
