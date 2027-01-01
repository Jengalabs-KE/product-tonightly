// The controls of Explore, search and the map, at most two rows of them (design fix spec, Explore): the search field with
// Filters in it, then one row of chips. The area is a button beside the title, List and Map one button at the top right.
// On the map the title is for screen readers only, so the map starts high on a phone.
// Chips are links and the forms are plain GET forms, so all of it works before (or without) the page's scripts.
import type { ReactNode } from "react";
import { Icon } from "@tonightly/ui-web";
import Link from "next/link";
import { ButtonLink } from "./links";
import { PickMenu } from "./PickMenu";

export type FindControlsProps = {
  map: boolean;
  title: string;
  /** Read after the title, not drawn: the area is on the button beside it. */
  titleMore?: string;
  area: { picked: string | null; links: ReadonlyArray<{ name: string; href: string }>; all: string };
  /** The way to the other view. */
  view: string;
  search: { action: string; label: string; placeholder: string; q: string; maxLength: number; hidden: ReactNode };
  filters: { count: number; panel: ReactNode };
  chips: ReactNode;
};

export function FindControls({ map, title, titleMore, area, view, search, filters, chips }: FindControlsProps) {
  const areas = (
    // A new key for each pick, so the list is shut on the page it leads to.
    <PickMenu key={area.picked ?? "all"} name="Area" label={area.picked ?? "Nairobi"}>
      <nav aria-label="Area">
        <Link href={area.all} aria-current={area.picked ? undefined : "page"} prefetch={false}>All of Nairobi</Link>
        {area.links.map((a) => <Link key={a.name} href={a.href} aria-current={a.name === area.picked ? "page" : undefined} prefetch={false}>{a.name}</Link>)}
      </nav>
    </PickMenu>
  );
  const other = <ButtonLink href={view} variant="secondary" size="sm" icon={map ? "list-bullets" : "map-pin"} prefetch={false}>{map ? "List" : "Map"}</ButtonLink>;
  const words = filters.count ? `Filters (${filters.count})` : "Filters";
  const field = (
    <div className="c-find">
      <form action={search.action} method="get" role="search" className="tn-field-box c-find-form">
        <button type="submit" className="c-find-go" aria-label="Search"><Icon name="magnifying-glass" size={20} /></button>
        <input className="tn-field-input" type="search" name="q" aria-label={search.label} defaultValue={search.q} placeholder={search.placeholder} maxLength={search.maxLength} enterKeyHint="search" autoComplete="off" />
        {search.hidden}
      </form>
      <PickMenu className="c-find-filters" align="end" button={(
        <summary className="c-find-tune" data-testid="filters" aria-label={words} title={words}>
          <Icon name="sliders-horizontal" size={20} />
          {filters.count ? <span aria-hidden>{filters.count}</span> : null}
        </summary>
      )}>
        {filters.panel}
      </PickMenu>
    </div>
  );
  return (
    <div className={map ? "c-toolbar c-toolbar-map" : "c-toolbar"}>
      {map ? <h1 className="tn-sr">{title}{titleMore}</h1> : (
        <div className="c-row-between c-find-head">
          <div className="c-find-title">
            <h1 className="tn-text tn-t-title-1" style={{ overflowWrap: "anywhere" }}>{title}{titleMore ? <span className="tn-sr">{titleMore}</span> : null}</h1>
            {areas}
          </div>
          {other}
        </div>
      )}
      <div className="c-find-row">{field}{map ? other : null}</div>
      <div className="c-pickrow">{map ? areas : null}{chips}</div>
    </div>
  );
}
