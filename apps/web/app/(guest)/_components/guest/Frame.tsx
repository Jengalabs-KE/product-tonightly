import type { ReactNode } from "react";
import { Logo } from "./Logo";

/**
 * The guest page frame: the Plansy logo and "No app needed", one centred column on wide screens.
 * `bar="wide"`: the poster hero carries the logo itself on a phone, so the bar shows only on wide screens.
 */
export function Frame({ children, bar = "always" }: { children: ReactNode; bar?: "always" | "wide" }) {
  return (
    <div className="pg">
      <header className={bar === "wide" ? "pg-bar pg-bar--wide" : "pg-bar"}>
        <Logo height={26} />
        <span className="pg-bar-note">No app needed</span>
      </header>
      <main className="pg-main pg-col" id="main">{children}</main>
    </div>
  );
}
