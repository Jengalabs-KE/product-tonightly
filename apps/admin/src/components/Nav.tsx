"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { SCREENS, type ScreenId } from "../lib/roles.ts";

export function Nav({ screens, badges }: { screens: ScreenId[]; badges: Partial<Record<ScreenId, number>> }) {
  const path = usePathname();
  return (
    <nav aria-label="Screens">
      {screens.map((id) => {
        const s = SCREENS[id];
        const current = s.path === "/" ? path === "/" : path === s.path || path.startsWith(`${s.path}/`);
        const n = badges[id];
        return (
          <Link key={id} href={s.path} aria-current={current ? "page" : undefined} data-screen={id}>
            <span>{s.title}</span>
            <span className="code">{n ? <span className="badge warn">{n}</span> : "code" in s ? s.code : ""}</span>
          </Link>
        );
      })}
    </nav>
  );
}
