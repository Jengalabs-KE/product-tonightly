import type { ExpoConfig } from "expo/config";

/**
 * app.json, plus one thing a build can switch on: the site's plan links (`https://<site>/p/<code>`) open this app when
 * it is installed. `EXPO_PUBLIC_APP_LINKS=on`, with the site in `EXPO_PUBLIC_WEB_URL` (https). The site must answer with
 * its two files first (`apps/web/src/consumer/lib/appLinks.ts`), and an iOS build then needs Associated Domains on its
 * app id. Not set: app.json as it is.
 */
export default ({ config }: { config: ExpoConfig }): ExpoConfig => {
  const host = /^https:\/\/([a-z0-9.-]+)\/*$/i.exec(process.env.EXPO_PUBLIC_WEB_URL?.trim() ?? "")?.[1]?.toLowerCase();
  if (process.env.EXPO_PUBLIC_APP_LINKS?.trim() !== "on" || !host) return config;
  return {
    ...config,
    ios: { ...config.ios, associatedDomains: [`applinks:${host}`] },
    android: {
      ...config.android,
      intentFilters: [{ action: "VIEW", autoVerify: true, data: [{ scheme: "https", host, pathPrefix: "/p/" }], category: ["BROWSABLE", "DEFAULT"] }],
    },
  };
};
