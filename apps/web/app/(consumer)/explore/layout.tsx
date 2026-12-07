// The new Explore draws its time switch, kind chips and why sheet with the v2 kit parts
// (@tonightly/ui-web ExploreParts). Every v2 rule is scoped under .p2, so v2.css is loaded here and
// ExploreTheme (ExploreView.tsx) puts .p2 around the new Explore only. The place search has no .p2.
// What .p2 changes for its whole subtree: it sets the v2 values of CSS variables the old kit shares
// (--bg, --text, --surface, --primary, --warning, --glass and more), so old-kit parts inside are drawn
// in v2 colours; and it sets the page font (system stack, 17px, -0.43px letter spacing) that every
// element without its own font inherits. explore-theme.css makes those variables follow <html data-theme>.
import "@tonightly/ui-web/v2.css";
import "./explore-theme.css";

export default function ExploreLayout({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
