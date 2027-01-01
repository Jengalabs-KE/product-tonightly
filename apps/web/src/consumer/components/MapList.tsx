// The same results as the map, as links: for a screen reader, and for the keyboard, which makes the list show.
import Link from "next/link";
import type { Pin } from "./ExploreMap";

export function MapList({ pins }: { pins: readonly Pin[] }) {
  if (!pins.length) return null;
  return (
    <section className="c-maplist" aria-labelledby="map-list-h">
      <h3 id="map-list-h" className="tn-text tn-t-title-3">On the map</h3>
      <ul data-testid="map-pins">
        {pins.map((p) => (
          <li key={p.id} data-pin={p.id}><Link href={p.href} prefetch={false}>{p.name}</Link><span className="tn-t-caption tn-c-muted"> {[p.meta, p.note].filter(Boolean).join(" · ")}</span></li>
        ))}
      </ul>
    </section>
  );
}
