import type { NextConfig } from "next";

const config: NextConfig = {
  transpilePackages: ["@tonightly/core", "@tonightly/tokens", "@tonightly/contracts", "@tonightly/ui-web", "@tonightly/geo", "@tonightly/payments"],
  poweredByHeader: false,
  // Do not write agent instruction files into the repo on `next dev`.
  agentRules: false,
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(self)" },
        ],
      },
    ];
  },
};

export default config;
