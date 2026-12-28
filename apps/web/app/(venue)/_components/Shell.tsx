"use client";
import { VENUE_TERMS } from "@tonightly/contracts";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, type KeyboardEvent, type ReactNode } from "react";
import { Badge, Button, TabBar, Text, Wordmark, type TabItem } from "@tonightly/ui-web";
import { mayLeave } from "../_lib/leave";
import { heldKey } from "../_lib/radios";
import { useVenueSession } from "../_lib/session";
import type { StaffRole } from "../_lib/types";

export const VENUE_TABS: TabItem[] = [
  { key: "listing", label: "Listing", icon: "storefront" },
  { key: "menu", label: "Menu", icon: "fork-knife" },
  { key: "bookings", label: "Bookings", icon: "clock" },
  { key: "takes", label: "Takes", icon: "star" },
  { key: "help", label: "Help", icon: "info" },
];

const ROLE: Record<StaffRole, string> = { owner: "Owner", manager: "Manager", host: "Host (view only)" };

function Brand() {
  return (
    <Link href="/venues" className="v-brand" aria-label="Plansy for venues, your venues">
      <span className="v-wm v-wm-light"><Wordmark height={28} /></span>
      <span className="v-wm v-wm-dark"><Wordmark height={28} dark /></span>
      <span className="tn-t-caption tn-c-muted v-brand-for">for venues</span>
    </Link>
  );
}

/** Top bar for pages outside one venue (home, claim). */
export function TopBar({ right }: { right?: ReactNode }) {
  const { state, signOut } = useVenueSession();
  return (
    <header className="v-top">
      <Brand />
      {right ?? (state.status === "signed-in" ? <Button variant="ghost" size="sm" onClick={() => void signOut()}>Sign out</Button> : null)}
    </header>
  );
}

/** One venue's pages: header with the venue and your role, and the five tabs. */
export function VenueShell({ placeId, name, role, children }: { placeId: string; name: string; role: StaffRole | null; children: ReactNode }) {
  const router = useRouter();
  const { claimsOpen } = useVenueSession();
  const path = usePathname() ?? "";
  const base = `/venues/${placeId}`;
  const rest = path.startsWith(base) ? path.slice(base.length).split("/")[1] ?? "" : "";
  const active = VENUE_TABS.some((t) => t.key === rest) ? rest : "listing";
  // The section asked for and not open yet. Going back to the one on screen must then be asked for too.
  const coming = useRef<string | null>(null);
  useEffect(() => {
    if (coming.current === active) coming.current = null;
  }, [active]);
  const open = (k: string) => {
    if (k !== active && !mayLeave()) return false;
    if (k !== active || (coming.current ?? active) !== k) {
      coming.current = k;
      router.push(k === "listing" ? base : `${base}/${k}`);
    }
    return true;
  };
  // The arrows, taken before the kit sees them: it counts from the section on screen, not from the tab in
  // focus, and it takes Alt+Left too. In the sidebar the tabs stand in a column, so Up and Down move as well.
  const onArrows = (e: KeyboardEvent<HTMLDivElement>) => {
    if (!e.key.startsWith("Arrow")) return;
    e.stopPropagation();
    if (heldKey(e)) return;
    const flat = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
    const step = flat || (e.key === "ArrowDown" ? 1 : -1);
    if (!flat && !window.matchMedia("(min-width: 1024px)").matches) return;
    const tabs = [...e.currentTarget.querySelectorAll<HTMLButtonElement>('[role="tab"]')];
    const at = tabs.indexOf(e.target as HTMLButtonElement);
    if (at < 0) return;
    e.preventDefault();
    const to = (at + step + tabs.length) % tabs.length;
    if (open(VENUE_TABS[to]!.key)) tabs[to]!.focus();
  };
  return (
    <div className="v-app">
      <aside className="v-side">
        <div className="v-side-brand"><Brand /></div>
        <div className="v-nav" onKeyDownCapture={onArrows}>
          <TabBar items={VENUE_TABS} active={active} label={`${name}: venue page`} onChange={open} />
        </div>
        <div className="v-side-plan v-soft">
          <Text variant="label" as="p">Free plan</Text>
          <Text variant="caption" color="muted" as="p">{claimsOpen && VENUE_TERMS.final ? "Claim, fix your page and reply to Takes." : "Fix your page and reply to Takes."} Inbox and insights come with Pro, later in 2027.</Text>
        </div>
      </aside>
      <div className="v-body">
        <header className="v-head">
          <div className="v-head-row">
            <span className="v-head-brand"><Brand /></span>
            <SignOut />
          </div>
          <div className="v-head-venue">
            <Text variant="title-2" as="h1" className="v-venue-name">{name}</Text>
            {role ? <Badge tone="dusk" icon="seal-check" iconWeight="fill">{ROLE[role]}</Badge> : null}
          </div>
        </header>
        <main className="v-main" id="main">{children}</main>
      </div>
    </div>
  );
}

function SignOut() {
  const { state, signOut } = useVenueSession();
  if (state.status !== "signed-in") return null;
  return <Button variant="ghost" size="sm" onClick={() => void signOut()}>Sign out</Button>;
}
