"use client";
// The results as dots on open map tiles (MapLibre, OpenFreeMap, no key). Dots that would touch join into a circle with
// their number, and a tap on it zooms in, or shows their names when no zoom can part them. A tap on one dot picks it: its name and facts show in a card at the bottom,
// and only "Open" leaves the map. All of it works by finger, mouse and keyboard, and without the street picture.
// MapLibre is large, so it loads only when someone opens the map view.
import { useEffect, useRef, useState } from "react";
import { Icon, Illustration, Notice, type ArtKind } from "@tonightly/ui-web";
import { groupSpots, neverParts } from "../lib/mapGroups";
import { ButtonLink } from "./links";
import "maplibre-gl/dist/maplibre-gl.css";

export type Pin = {
  id: string; name: string; href: string; meta: string; lat: number; lng: number; kind?: "place" | "event";
  /** What to know before going: "Usually open now", "Sold out", "Hours not checked yet". */
  note?: string | null;
  art?: ArtKind; artVariant?: number;
};

const LIGHT = process.env.NEXT_PUBLIC_MAP_STYLE_URL ?? "https://tiles.openfreemap.org/styles/positron";
const DARK = process.env.NEXT_PUBLIC_MAP_STYLE_DARK_URL ?? "https://tiles.openfreemap.org/styles/dark";
const MAX_ZOOM = 18;

function prefersDark(): boolean {
  const t = document.documentElement.getAttribute("data-theme");
  if (t) return t === "dark";
  return window.matchMedia("(prefers-color-scheme: dark)").matches;
}
const still = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

const said = (p: Pin) => [p.name, p.meta, p.note].filter(Boolean).join(". ");

export function ExploreMap({ pins, centre }: { pins: Pin[]; centre: { lat: number; lng: number } }) {
  const el = useRef<HTMLDivElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const [failed, setFailed] = useState(false);
  // The picked dot, or the few that share one spot.
  const [picked, setPicked] = useState<string[]>([]);
  // Where the keyboard goes back to when the card is shut.
  const from = useRef<string | null>(null);

  useEffect(() => {
    let map: import("maplibre-gl").Map | null = null;
    let gone = false;
    let slow: ReturnType<typeof setTimeout> | undefined;
    import("maplibre-gl")
      .then((ml) => {
        if (gone || !el.current) return;
        ml.setWorkerUrl("/maplibre/maplibre-gl-worker.mjs");
        const m = new ml.Map({
          container: el.current,
          style: prefersDark() ? DARK : LIGHT,
          center: [centre.lng, centre.lat],
          zoom: 12,
          maxZoom: MAX_ZOOM,
          attributionControl: false,
        });
        map = m;
        // Top left, so the card at the bottom never covers the credit.
        m.addControl(new ml.AttributionControl({ compact: true }), "top-left");
        m.addControl(new ml.NavigationControl({ showCompass: false }), "top-right");
        const byId = new Map(pins.map((p) => [p.id, p]));
        const boundsOf = (list: Pin[]) => list.reduce((b, p) => b.extend([p.lng, p.lat]), new ml.LngLatBounds());
        let marks: import("maplibre-gl").Marker[] = [];
        let drawnAt = NaN;

        const draw = () => {
          if (m.getZoom() === drawnAt) return;
          drawnAt = m.getZoom();
          // The keyboard stays with the dot it was on, or with the circle that now holds it.
          const held = document.activeElement instanceof HTMLElement ? document.activeElement.dataset.first : undefined;
          for (const x of marks) x.remove();
          const spots = new Map(pins.map((p) => [p.id, { id: p.id, ...pointOf(m.project([p.lng, p.lat])) }]));
          const closest = 2 ** (MAX_ZOOM - drawnAt);
          marks = groupSpots([...spots.values()]).map((g) => {
            const names = neverParts(g.ids.map((i) => spots.get(i)!), closest);
            const list = g.ids.map((i) => byId.get(i)!);
            const one = list.length === 1 ? list[0]! : null;
            const b = document.createElement("button");
            b.type = "button";
            b.dataset.first = g.ids[0]!;
            b.dataset.ids = g.ids.join(" ");
            b.className = one ? (one.kind === "event" ? "c-pin c-pin-event" : "c-pin") : "c-pins";
            if (one) {
              b.setAttribute("aria-label", said(one));
              b.title = one.name;
            } else {
              b.textContent = String(list.length);
              b.setAttribute("aria-label", names ? `${list.length} at one spot. Show their names` : `${list.length} close together. Zoom in`);
            }
            b.addEventListener("click", (e) => {
              // The map under it would take the same tap as "nothing picked".
              e.stopPropagation();
              const keyboard = e.detail === 0;
              if (one || names) {
                from.current = keyboard ? g.ids[0]! : null;
                setPicked(g.ids);
                return;
              }
              setPicked([]);
              const how = { padding: 72, maxZoom: MAX_ZOOM, duration: still() ? 0 : 240 };
              const to = m.cameraForBounds(boundsOf(list), how);
              // A wide circle on a small screen may fit no closer than now: every tap still goes one step in.
              if (to?.zoom !== undefined && to.zoom < m.getZoom() + 1) m.easeTo({ ...to, zoom: Math.min(MAX_ZOOM, m.getZoom() + 1), duration: how.duration });
              else m.fitBounds(boundsOf(list), how);
            });
            return new ml.Marker({ element: b }).setLngLat(one ? [one.lng, one.lat] : m.unproject([g.x, g.y])).addTo(m);
          });
          if (held) (marks.map((x) => x.getElement()).find((x) => x.dataset.ids?.split(" ").includes(held)))?.focus({ preventScroll: true });
          el.current?.dispatchEvent(new Event("marks"));
        };
        if (pins.length > 1) m.fitBounds(boundsOf(pins), { padding: 48, maxZoom: 15, duration: 0 });
        draw();
        m.on("zoomend", draw);
        m.on("click", () => setPicked([]));
        // Only a style that never loads counts as failed; a single missing tile is normal.
        slow = setTimeout(() => !gone && !m.isStyleLoaded() && setFailed(true), 15_000);
        m.once("load", () => {
          clearTimeout(slow);
          // Start the credit box closed on small screens (the footer credits OpenStreetMap too).
          el.current?.querySelector(".maplibregl-ctrl-attrib")?.classList.remove("maplibregl-compact-show");
        });
      })
      .catch(() => !gone && setFailed(true));
    return () => {
      gone = true;
      clearTimeout(slow);
      map?.remove();
    };
  }, [pins, centre.lat, centre.lng]);

  // The picked dot grows, and says it is picked. Drawn again after each zoom, which makes new dots.
  useEffect(() => {
    const at = el.current;
    if (!at) return;
    const mark = () => at.querySelectorAll<HTMLElement>("[data-ids]").forEach((b) => {
      const on = b.dataset.ids === picked.join(" ");
      b.classList.toggle("c-pin-on", on);
      if (b.classList.contains("c-pin")) b.setAttribute("aria-pressed", String(on));
    });
    mark();
    at.addEventListener("marks", mark);
    // Picked with the keyboard: go on to "Open". The dots between would be a long way round.
    if (picked.length && from.current) box.current?.querySelector<HTMLElement>(".c-mapcard a")?.focus({ preventScroll: true });
    return () => at.removeEventListener("marks", mark);
  }, [picked]);

  const shut = () => {
    const back = from.current ?? picked[0];
    from.current = null;
    setPicked([]);
    if (back) [...(el.current?.querySelectorAll<HTMLElement>("[data-ids]") ?? [])].find((b) => b.dataset.ids!.split(" ").includes(back))?.focus({ preventScroll: true });
  };
  const shown = picked.map((i) => pins.find((p) => p.id === i)).filter((p): p is Pin => !!p);

  return (
    <div>
      <div ref={box} className="c-mapbox" onKeyDown={(e) => { if (e.key === "Escape" && picked.length) { e.stopPropagation(); shut(); } }}>
        <div ref={el} className="c-map" role="region" aria-label="Map of these results. Pick a dot to see its name. The same results are in a list after the map." />
        {/* Always there, so a screen reader hears the name when a dot is picked. */}
        <div role="status" className={shown.length ? "c-mapcard" : undefined} data-testid="map-card">
          {shown.map((p, i) => (
            <div key={p.id} className="c-mapcard-row">
              {p.art ? <Illustration kind={p.art} variant={p.artVariant} className="c-mapcard-art" /> : null}
              <div className="c-mapcard-words">
                <p className="tn-text tn-t-label">{p.name}</p>
                <p className="tn-text tn-t-caption tn-c-muted">{p.meta}</p>
                {p.note ? <p className="tn-text tn-t-caption">{p.note}</p> : null}
              </div>
              <div className="c-mapcard-end">
                {i ? null : <button type="button" className="tn-ibtn" aria-label="Close" onClick={shut}><Icon name="x" size={18} /></button>}
                <ButtonLink href={p.href} size="sm" aria-label={`Open ${p.name}`}>Open</ButtonLink>
              </div>
            </div>
          ))}
        </div>
      </div>
      {failed ? <div style={{ marginTop: 8 }}><Notice tone="warning">We couldn&apos;t load the street map. The dots still work, and the list has every result.</Notice></div> : null}
    </div>
  );
}

const pointOf = (p: { x: number; y: number }) => ({ x: p.x, y: p.y });
