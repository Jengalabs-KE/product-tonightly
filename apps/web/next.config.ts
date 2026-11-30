import type { NextConfig } from "next";

const config: NextConfig = {
  transpilePackages: ["@tonightly/core", "@tonightly/tokens", "@tonightly/contracts"],
  poweredByHeader: false,
  // Do not write agent instruction files into the repo on `next dev`.
  agentRules: false,
};

export default config;
