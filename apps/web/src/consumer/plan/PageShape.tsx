"use client";
// A page on its way, drawn as blocks the size of what is coming, so nothing moves when it lands (M9-11).
// Its own file, not kit.tsx: Me and Privacy load kit.tsx and have no room to spare (first-screen budget).
import { Skeleton } from "@tonightly/ui-web/v2";

export function PageShape({ label, blocks, className }: { label: string; /** A height, or the widths of a row of chips. */
  blocks: Array<number | number[]>; className: string }) {
  return (
    <div className={className} role="progressbar" aria-label={label} aria-busy>
      {blocks.map((b, i) => (
        <div key={i} className={typeof b === "number" ? "plw-pad" : "plw-pad plw-row"}>
          {typeof b === "number" ? <Skeleton height={b} radius={16} /> : b.map((width, j) => <Skeleton key={j} width={width} height={44} radius={22} />)}
        </div>
      ))}
    </div>
  );
}
