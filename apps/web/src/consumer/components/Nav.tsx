"use client";
// Top bar on every consumer page; on phones, the tab bar at the bottom.
// Both read their items from lib/nav.ts (the kit's tab set), so every label is the phone app's word.
import type { ReactNode } from "react";
import Link from "next/link";
import { LowDataSwitch } from "./LowDataSwitch";
import { usePathname } from "next/navigation";
import { Avatar, Icon, Mark } from "@tonightly/ui-web";
import { ASK_TILLY, BOTTOM_TABS, section, TOP_LINKS, topBarCurrent } from "../lib/nav";
import { LinkWait } from "../lib/LinkWait";
import { useSession } from "../session/SessionProvider";
import { useHere } from "../session/useHere";
import { ButtonLink } from "./links";
import { Logo } from "./Logo";

/** Drawn only once the session has loaded and nobody is signed in. Tinted: the filled button is the page's own action. */
function SignInButton() {
  return <ButtonLink href={`/sign-in?next=${encodeURIComponent(useHere())}`} variant="secondary" size="sm">Sign in</ButtonLink>;
}

/** `ask`: the Ask field. The layout hands it over, so its code reaches the browser once: the "not found" page has it too. */
export function TopBar({ ask }: { ask: ReactNode }) {
  const path = usePathname() ?? "/";
  const current = topBarCurrent(path);
  const { state } = useSession();
  return (
    <header className="c-top">
      <div className="c-wrap c-top-in">
        <Logo />
        <nav className="c-top-links" aria-label="Main">
          {TOP_LINKS.map((item) => (
            <Link key={item.key} href={item.path} aria-current={current === item.key ? "page" : undefined}>{item.label}<LinkWait /></Link>
          ))}
          {/* The key cap is a hint for the eye only: the link's name stays the item's label. */}
          <Link href={ASK_TILLY.path} className="c-ask-tilly" aria-current={current === ASK_TILLY.key ? "page" : undefined}>
            <Icon name={ASK_TILLY.icon} size={18} weight="fill" />
            <span>{ASK_TILLY.label}</span>
            <kbd className="c-kbd" aria-hidden>{ASK_TILLY.shortcut}</kbd>
            <LinkWait />
          </Link>
        </nav>
        <div className="c-top-ask">{ask}</div>
        <div className="c-top-end">
          <ButtonLink href="/get-the-app" variant="secondary" size="sm" icon="device-mobile" className="c-top-app">About the app</ButtonLink>
          {state.status === "signed-in" ? (
            <Link href="/me" className="c-avatar-link" aria-label={`Your profile, ${state.me.firstName ?? "you"}`}>
              <Avatar name={state.me.firstName ?? "You"} size={36} decorative />
              <LinkWait />
            </Link>
          ) : state.status === "signed-out" && !path.startsWith("/sign-in") ? (
            <SignInButton />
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
        {BOTTOM_TABS.map((item) => {
          const on = item.key === active;
          return (
            <Link key={item.key} href={item.path} className="tn-tab" aria-current={on ? "page" : undefined}>
              <Icon name={item.icon} weight={on ? "fill" : "regular"} size={26} />
              <span>{item.label}</span>
              <LinkWait />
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
        <span className="c-wrap-row"><Mark size={16} label={null} /> Plansy. Everyone&apos;s in.</span>
        <span className="c-wrap-row" style={{ gap: "1rem" }}>
          <Link href="/explore">Explore Nairobi<LinkWait /></Link>
          <Link href="/events">Events<LinkWait /></Link>
          <Link href="/privacy">Privacy<LinkWait /></Link>
          <Link href="/terms">Terms<LinkWait /></Link>
          <LowDataSwitch compact />
          <span>Map data © OpenStreetMap contributors, Overture Maps</span>
        </span>
      </div>
    </footer>
  );
}
