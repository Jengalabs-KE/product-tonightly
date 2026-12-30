"use client";
// One row that opens: what is there for who wants it, and not in the way of the vote.
// Its own file, not kit.tsx: other pages load kit.tsx and have no room to spare (first-screen budget).
import type { ReactNode } from "react";
import { Heading, Icon } from "./kit";

/** The browser's own open and close, so it works by key and before the page's code is there. */
export function Fold({ id, title, note, open, children }: { id: string; title: string; note?: string; open?: boolean; children: ReactNode }) {
  return (
    <details className="plw-card plw-fold" open={open}>
      <summary aria-labelledby={`${id}-h`} aria-describedby={note ? `${id}-n` : undefined}>
        <span className="plw-grow">
          <Heading id={`${id}-h`} variant="headline">{title}</Heading>
          {note ? <span id={`${id}-n`} className="t-footnote c-muted plw-block">{note}</span> : null}
        </span>
        <Icon name="caret-right" size={18} />
      </summary>
      <div className="plw-fold-in">{children}</div>
    </details>
  );
}
