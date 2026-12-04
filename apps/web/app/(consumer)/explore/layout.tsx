// The Explore routes draw their time switch, kind chips and why sheet with the v2 kit parts
// (@tonightly/ui-web ExploreParts). Every v2 rule is scoped under .p2, which the v2 ThemeProvider
// puts on the page, and v2.css is loaded here only, so no page outside /explore changes.
// The old-kit parts inside use the tn- classes, which .p2 does not touch.
import "@tonightly/ui-web/v2.css";
import { ThemeProvider } from "@tonightly/ui-web/v2";

export default function ExploreLayout({ children }: { children: React.ReactNode }) {
  return <ThemeProvider theme="system">{children}</ThemeProvider>;
}
