import Link from "next/link";
import type { ReactNode } from "react";
import { Icon, Text, type IconName } from "@tonightly/ui-web";
import { LinkWait } from "../lib/LinkWait";

/** A titled block with an optional "See all" link, as in the prototype's web home. */
export function Section({ title, icon, more, children, id, first }: { title: string; icon?: IconName; more?: { href: string; label: string }; children: ReactNode; id?: string; /** The first block under the page's own controls: it sits closer to them. */ first?: boolean }) {
  const hid = id ? `${id}-h` : undefined;
  return (
    <section id={id} className={first ? "c-section c-section-first" : "c-section"} aria-labelledby={hid}>
      <div className="c-row-between" style={{ marginBottom: "0.75rem" }}>
        <Text variant="title-2" as="h2" id={hid}>
          {icon ? <Icon name={icon} weight="fill" size={22} className="tn-c-accent" /> : null} {title}
        </Text>
        {more ? <Link href={more.href} className="tn-t-label c-more" style={{ minHeight: 44, display: "inline-flex", alignItems: "center" }}>{more.label}<LinkWait /></Link> : null}
      </div>
      {children}
    </section>
  );
}
