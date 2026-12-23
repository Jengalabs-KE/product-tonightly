"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Fragment } from "react";
import { SCREENS, type ScreenId } from "../lib/roles.ts";

/**
 * Pages that sit under a screen and get their own line beneath it (the per-source page under Data
 * quality). They carry data-subpage, not data-screen, so the screen list stays the roles' list.
 */
const SUB_PAGES: Partial<Record<ScreenId, { path: string; title: string; id: string }>> = {
  quality: { path: "/quality/sources", title: "Data quality by source", id: "quality-sources" },
};

export function Nav({ screens, badges }: { screens: ScreenId[]; badges: Partial<Record<ScreenId, number>> }) {
  const path = usePathname();
  return (
    <nav aria-label="Screens">
      {screens.map((id) => {
        const s = SCREENS[id];
        const sub = SUB_PAGES[id];
        const onSub = sub ? path === sub.path || path.startsWith(`${sub.path}/`) : false;
        const current = !onSub && (s.path === "/" ? path === "/" : path === s.path || path.startsWith(`${s.path}/`));
        const n = badges[id];
        return (
          <Fragment key={id}>
            <Link href={s.path} aria-current={current ? "page" : undefined} data-screen={id}>
              <span>{s.title}</span>
              <span className="code">{n ? <span className="badge warn">{n}</span> : "code" in s ? s.code : ""}</span>
            </Link>
            {sub ? (
              <Link href={sub.path} aria-current={onSub ? "page" : undefined} data-subpage={sub.id}>
                <span>{sub.title}</span>
              </Link>
            ) : null}
          </Fragment>
        );
      })}
    </nav>
  );
}
