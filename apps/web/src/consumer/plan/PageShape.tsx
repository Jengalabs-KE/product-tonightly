"use client";
// A page on its way, drawn as blocks the size of what is coming, so nothing moves when it lands (M9-11).
// Its own file, not kit.tsx: Me and Privacy load kit.tsx and have no room to spare (first-screen budget).
import { Skeleton } from "@tonightly/ui-web/v2";

export function PageShape({ label, blocks, className }: { label: string; blocks: number[]; className: string }) {
  return (
    <div className={className} role="progressbar" aria-label={label} aria-busy>
      {blocks.map((height, i) => <div key={i} className="plw-pad"><Skeleton height={height} radius={16} /></div>)}
    </div>
  );
}
