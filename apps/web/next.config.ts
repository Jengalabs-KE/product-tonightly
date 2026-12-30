import type { NextConfig } from "next";

// The API as browsers reach it. Consumer pages read NEXT_PUBLIC_TONIGHTLY_API_URL, guest pages
// NEXT_PUBLIC_API_URL; the policy allows both, so setting either one works.
// Map tiles: OpenFreeMap by default, or the hosts of the styles set by env (ExploreMap.tsx).
const origin = (u: string | undefined) => {
  try {
    return u ? new URL(u).origin : null;
  } catch {
    return null;
  }
};
const apiUrls = [process.env.NEXT_PUBLIC_TONIGHTLY_API_URL, process.env.NEXT_PUBLIC_API_URL].filter(Boolean);
const APIS = [...new Set((apiUrls.length ? apiUrls : ["http://127.0.0.1:5185"]).map((u) => origin(u)).filter(Boolean))].join(" ");
const TILES = [...new Set(["https://tiles.openfreemap.org", origin(process.env.NEXT_PUBLIC_MAP_STYLE_URL), origin(process.env.NEXT_PUBLIC_MAP_STYLE_DARK_URL)].filter(Boolean))].join(" ");
// Photos live in Storage (album uploads PUT there, photos GET from there).
const STORAGE = origin(process.env.NEXT_PUBLIC_STORAGE_ORIGIN) ?? origin(process.env.NEXT_PUBLIC_SUPABASE_URL);
const storagePart = STORAGE ? ` ${STORAGE}` : "";
const prod = process.env.NODE_ENV === "production";

// Content-Security-Policy. Scripts must allow inline: Next streams its page data in inline scripts,
// and a nonce would make every page dynamic (no cached place pages). The rest is strict: the page
// may only talk to itself, the API and the map tiles, so an injected script has nowhere to send data
// by fetch, and nothing can frame, re-base or post the page elsewhere.
const CSP = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${prod ? "" : " 'unsafe-eval'"}`,
  "style-src 'self' 'unsafe-inline'",
  `connect-src 'self' ${APIS} ${TILES}${storagePart}${prod ? "" : " ws:"}`,
  `img-src 'self' data: blob: ${TILES}${storagePart}`,
  "font-src 'self' data:",
  "worker-src 'self' blob:",
  "object-src 'none'",
  "base-uri 'none'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join("; ");

const config: NextConfig = {
  transpilePackages: ["@tonightly/core", "@tonightly/tokens", "@tonightly/contracts", "@tonightly/ui-web", "@tonightly/geo", "@tonightly/payments"],
  poweredByHeader: false,
  // pt5: the app version a tester's feedback carries. The day of the build, unless the deploy names one.
  env: { NEXT_PUBLIC_APP_VERSION: process.env.PLANSY_APP_VERSION || new Date().toISOString().slice(0, 10) },
  // The first-screen check builds into its own folder, so it never overwrites a build someone is serving.
  distDir: process.env.PLANSY_DIST_DIR || ".next",
  // Do not write agent instruction files into the repo on `next dev`.
  agentRules: false,
  // One Square up on the web. The plan's own calculator never read the shared split, so it could give a wrong
  // sum and name the wrong person to pay; old links and bookmarks go to the one that does.
  async redirects() {
    return [{ source: "/plans/:planId/square-up", destination: "/night/:planId/square-up", permanent: false }];
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
          { key: "Content-Security-Policy", value: CSP },
          ...(prod ? [{ key: "Strict-Transport-Security", value: "max-age=31536000; includeSubDomains" }] : []),
        ],
      },
      // A link may bring a question in its address. What this page loads does not pass that address on.
      { source: "/ask", headers: [{ key: "Referrer-Policy", value: "strict-origin" }] },
    ];
  },
};

export default config;
