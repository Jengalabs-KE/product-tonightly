"use client";
// The Explore map: the current results as pins on open map tiles (MapLibre, OpenFreeMap, no key).
// MapLibre is large, so it loads only when someone opens the map view.
import { useEffect, useRef, useState } from "react";
import { Notice } from "@tonightly/ui-web";
import "maplibre-gl/dist/maplibre-gl.css";
import "../../../app/(consumer)/explore/motion.css";

export type Pin = { id: string; name: string; href: string; meta: string; lat: number; lng: number; kind?: "place" | "event" };

const LIGHT = process.env.NEXT_PUBLIC_MAP_STYLE_URL ?? "https://tiles.openfreemap.org/styles/positron";
const DARK = process.env.NEXT_PUBLIC_MAP_STYLE_DARK_URL ?? "https://tiles.openfreemap.org/styles/dark";

function prefersDark(): boolean {
  const t = document.documentElement.getAttribute("data-theme");
  if (t) return t === "dark";
  return window.matchMedia("(prefers-color-scheme: dark)").matches;
}

export function ExploreMap({ pins, centre }: { pins: Pin[]; centre: { lat: number; lng: number } }) {
  const el = useRef<HTMLDivElement>(null);
  const [failed, setFailed] = useState(false);
  // (the map's own error events are tile-level and not shown)

  useEffect(() => {
    let map: import("maplibre-gl").Map | null = null;
    let gone = false;
    import("maplibre-gl")
      .then((ml) => {
        if (gone || !el.current) return;
        ml.setWorkerUrl("/maplibre/maplibre-gl-worker.mjs");
        map = new ml.Map({
          container: el.current,
          style: prefersDark() ? DARK : LIGHT,
          center: [centre.lng, centre.lat],
          zoom: 12,
          attributionControl: { compact: true },
        });
        map.addControl(new ml.NavigationControl({ showCompass: false }), "top-right");
        const bounds = new ml.LngLatBounds();
        for (const p of pins) {
          const a = document.createElement("a");
          a.href = p.href;
          a.className = p.kind === "event" ? "c-pin c-pin-event" : "c-pin";
          a.setAttribute("aria-label", `${p.name}. ${p.meta}`);
          a.title = p.name;
          // An event sits at its place: nudge its square up and right so it never covers the place dot.
          new ml.Marker({ element: a, offset: p.kind === "event" ? [16, -16] : [0, 0] }).setLngLat([p.lng, p.lat]).addTo(map);
          bounds.extend([p.lng, p.lat]);
        }
        if (pins.length > 1) map.fitBounds(bounds, { padding: 48, maxZoom: 15, duration: 0 });
        // Only a style that never loads counts as failed; a single missing tile is normal.
        const t = setTimeout(() => map && !map.isStyleLoaded() && setFailed(true), 15_000);
        map.once("load", () => {
          clearTimeout(t);
          // Start the credit box closed on small screens (the footer credits OpenStreetMap too).
          el.current?.querySelector(".maplibregl-ctrl-attrib")?.classList.remove("maplibregl-compact-show");
        });
      })
      .catch(() => setFailed(true));
    return () => {
      gone = true;
      map?.remove();
    };
  }, [pins, centre.lat, centre.lng]);

  return (
    <div>
      <div ref={el} className="c-map" role="region" aria-label="Map of these results. Each pin links to its place." />
      {failed ? <div style={{ marginTop: 8 }}><Notice tone="warning">The map didn&apos;t load. The list has every result.</Notice></div> : null}
    </div>
  );
}
