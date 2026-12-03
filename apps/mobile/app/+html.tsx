import { themeColors } from "@tonightly/ui-native/v2";
import { ScrollViewStyleReset } from "expo-router/html";
import type { ReactNode } from "react";

/**
 * The web build's page, before any script runs: the page colour (`bg`, light or dark from the system setting) from
 * the first byte, so a cold open never flashes white.
 */
const pageColour = `
html, body { background-color: ${themeColors.light.bg}; }
@media (prefers-color-scheme: dark) { html, body { background-color: ${themeColors.dark.bg}; } }
`;

export default function Root({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <head>
        <meta charSet="utf-8" />
        <meta httpEquiv="X-UA-Compatible" content="IE=edge" />
        <meta name="viewport" content="width=device-width, initial-scale=1, shrink-to-fit=no, viewport-fit=cover" />
        <meta name="theme-color" media="(prefers-color-scheme: light)" content={themeColors.light.bg} />
        <meta name="theme-color" media="(prefers-color-scheme: dark)" content={themeColors.dark.bg} />
        <ScrollViewStyleReset />
        <style dangerouslySetInnerHTML={{ __html: pageColour }} />
      </head>
      <body>{children}</body>
    </html>
  );
}
