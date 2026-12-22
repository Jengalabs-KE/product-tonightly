"use client";

import type { ReactNode } from "react";
import { Avatar, AvatarStack, Icon, Text, ThemeProvider, Wordmark, type Person } from "@tonightly/ui-web";

/** The guest page frame: wordmark, "No app needed", one narrow column (prototype: web-guest). */
export function Shell({ children, arrive = false }: { children: ReactNode; /** This content takes a skeleton's place: it fades in. */ arrive?: boolean }) {
  return (
    <ThemeProvider theme="system" className="g-root">
      <header className="g-top">
        {/* Ink wordmark on light, the light-on-night one in dark mode; CSS shows one. */}
        <span className="g-wm g-wm-light"><Wordmark height={28} /></span>
        <span className="g-wm g-wm-dark" aria-hidden><Wordmark height={28} dark /></span>
        <Text variant="caption" color="muted">No app needed</Text>
      </header>
      <main className={arrive ? "g-main g-arrive" : "g-main"} id="main">{children}</main>
    </ThemeProvider>
  );
}

export type HeroProps = {
  /** "Amani invited you to". */
  overline: string;
  title: string;
  when: string;
  /** "5 people". */
  count?: string;
  /** "Votes close 6pm". */
  closes?: string | null;
  organiser?: string | null;
  people?: Person[];
  /** A plain card instead of the night gradient, when another night block follows ("It's on"). */
  plain?: boolean;
  children?: ReactNode;
};

/** The night-gradient invite card at the top of every guest page. */
export function Hero({ overline, title, when, count, closes, organiser, people, plain, children }: HeroProps) {
  return (
    <section className={plain ? "g-hero g-hero-plain" : "g-hero"} aria-labelledby="g-hero-title">
      <div className="g-hero-head">
        {organiser ? <Avatar name={organiser} size={44} decorative /> : null}
        <div className="tn-grow">
          <Text variant="label" color="inherit" className="g-hero-soft" as="p">{overline}</Text>
          <Text variant="title-1" color="inherit" as="h1" id="g-hero-title">{title}</Text>
        </div>
      </div>
      <ul className="g-hero-facts">
        <li><Icon name="clock" size={18} />{when}</li>
        {count ? <li><Icon name="users" size={18} />{count}</li> : null}
        {closes ? <li><Icon name="timer" size={18} />{closes}</li> : null}
      </ul>
      {people && people.length > 1 ? (
        <div className="g-hero-people"><AvatarStack people={people} size={28} max={6} label={`${people.length} people in this plan`} /></div>
      ) : null}
      {children}
    </section>
  );
}
