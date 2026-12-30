"use client";
// "Show more" under a list of cards. The new cards come in place, so the keyboard goes on to the first of them, and the
// new count is said. Without scripts it is a plain link.
import { useEffect, useRef } from "react";
import { ButtonLink } from "./links";

export function ShowMore({ href, shown, of }: { /** Null when every card is drawn. */ href: string | null; shown: number; /** "48+": all there are to show. */ of: string }) {
  // How many cards were there when it was pressed.
  const from = useRef<number | null>(null);
  useEffect(() => {
    const n = from.current;
    if (n === null || shown <= n) return;
    from.current = null;
    document.querySelectorAll<HTMLElement>(".c-places .tn-stretch")[n]?.focus();
  }, [shown]);
  return (
    <>
      <p className="tn-sr" role="status">{shown} of {of} places shown</p>
      {href ? (
        <div className="c-more-row" onClick={() => { from.current = shown; }}>
          <ButtonLink href={href} variant="secondary" size="sm" scroll={false} prefetch={false}>Show more</ButtonLink>
        </div>
      ) : null}
    </>
  );
}
