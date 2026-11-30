"use client";
// Top bar on every consumer page; on phones, the kit's tab bar at the bottom.
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Avatar, Icon, type IconName } from "@tonightly/ui-web";
import { useSession } from "../session/SessionProvider";
import { AskForm } from "./AskForm";
import { ButtonLink } from "./links";
import { Logo } from "./Logo";

const LINKS = [
  { href: "/explore", label: "Explore" },
  { href: "/events", label: "Events" },
  { href: "/plans", label: "Plans" },
];

// The web has no Seen feed at MVP (docs/product/14): four tabs, in the app's order.
const TABS: Array<{ key: string; label: string; icon: IconName }> = [
  { key: "/", label: "Tonight", icon: "moon-stars" },
  { key: "/explore", label: "Explore", icon: "compass" },
  { key: "/plans", label: "Plans", icon: "users-three" },
  { key: "/me", label: "Me", icon: "user-circle" },
];

function section(path: string): string | null {
  if (path === "/") return "/";
  if (path.startsWith("/explore") || path.startsWith("/places") || path.startsWith("/ask") || path.startsWith("/events")) return "/explore";
  if (path.startsWith("/plans")) return "/plans";
  if (path.startsWith("/me") || path.startsWith("/sign-in")) return "/me";
  return null;
}

export function TopBar() {
  const path = usePathname() ?? "/";
  const { state } = useSession();
  // The sign-in button shows only once the session has loaded in the browser, so the query is known.
  const next = encodeURIComponent(typeof window === "undefined" ? path : window.location.pathname + window.location.search);
  return (
    <header className="c-top">
      <div className="c-wrap c-top-in">
        <Logo />
        <nav className="c-top-links" aria-label="Main">
          {LINKS.map((l) => (
            <Link key={l.href} href={l.href} aria-current={path.startsWith(l.href) ? "page" : undefined}>{l.label}</Link>
          ))}
        </nav>
        <div className="c-top-ask"><AskForm id="top-ask" /></div>
        <div className="c-top-end">
          <ButtonLink href="/get-the-app" variant="secondary" size="sm" icon="device-mobile" className="c-top-app">Get the app</ButtonLink>
          {state.status === "signed-in" ? (
            <Link href="/me" className="c-avatar-link" aria-label={`Your profile, ${state.me.firstName ?? "you"}`}>
              <Avatar name={state.me.firstName ?? "You"} size={36} decorative />
            </Link>
          ) : state.status === "signed-out" && !path.startsWith("/sign-in") ? (
            <ButtonLink href={`/sign-in?next=${next}`} size="sm">Sign in</ButtonLink>
          ) : (
            <span style={{ width: 36, height: 36 }} aria-hidden />
          )}
        </div>
      </div>
    </header>
  );
}

/**
 * The phone tab bar. On the web the tabs are pages, so they are links (they work without scripts,
 * open in a new tab, and read as navigation), drawn with the kit's tab bar styles.
 */
export function BottomTabs() {
  const path = usePathname() ?? "/";
  const active = section(path);
  return (
    <nav className="c-tabs" aria-label="Sections">
      <div className="tn-tabbar">
        {TABS.map((t) => {
          const on = t.key === active;
          return (
            <Link key={t.key} href={t.key} className="tn-tab" aria-current={on ? "page" : undefined}>
              <Icon name={t.icon} weight={on ? "fill" : "regular"} size={26} />
              <span>{t.label}</span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}

export function Footer() {
  return (
    <footer className="c-foot">
      <div className="c-wrap c-row-between">
        <span className="c-wrap-row"><Icon name="moon-stars" size={16} /> Tonight, sorted. Suggest. Vote. Go.</span>
        <span className="c-wrap-row" style={{ gap: "1rem" }}>
          <Link href="/explore">Explore Nairobi</Link>
          <Link href="/events">Events</Link>
          <Link href="/privacy">Privacy</Link>
          <span>Map data © OpenStreetMap contributors, Overture Maps</span>
        </span>
      </div>
    </footer>
  );
}
