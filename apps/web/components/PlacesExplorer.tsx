"use client";

import {
  CATEGORY_LABELS,
  PLACE_CATEGORIES,
  pinsFromRows,
  type PlaceCategory,
  type PinRow,
  type PlacePin,
} from "@tonightly/core";
import * as maplibregl from "maplibre-gl";
import type { AddLayerObject, GeoJSONSource, MapGeoJSONFeature, MapLayerMouseEvent } from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { CATEGORY_COLORS, DEFAULT_CATEGORIES } from "@/lib/categories";
import {
  countByCategory,
  filterPins,
  humanise,
  inBounds,
  toFeatureCollection,
  type Bounds,
} from "@/lib/places";

const STYLE_URL =
  process.env.NEXT_PUBLIC_MAP_STYLE_URL ?? "https://tiles.openfreemap.org/styles/positron";
// Copied into public/ by scripts/copy-maplibre-worker.mjs.
const WORKER_URL = "/maplibre/maplibre-gl-worker.mjs";
const NAIROBI_CENTER: [number, number] = [36.8219, -1.2864];
const LIST_LIMIT = 200;

type LoadState = { status: "loading" } | { status: "error"; message: string } | { status: "ready" };

type CircleLayer = Extract<AddLayerObject, { type: "circle" }>;
type CircleColor = NonNullable<CircleLayer["paint"]>["circle-color"];
type Point = { coordinates: number[] };

const colorMatch = [
  "match",
  ["get", "category"],
  ...PLACE_CATEGORIES.flatMap((c) => [c, CATEGORY_COLORS[c]]),
  "#888888",
] as unknown as CircleColor;

export function PlacesExplorer() {
  const mapEl = useRef<HTMLDivElement>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const popupRef = useRef<maplibregl.Popup | null>(null);
  const [mapReady, setMapReady] = useState(false);
  const [pins, setPins] = useState<PlacePin[]>([]);
  const [load, setLoad] = useState<LoadState>({ status: "loading" });
  const [selected, setSelected] = useState<Set<PlaceCategory>>(() => new Set(DEFAULT_CATEGORIES));
  const [query, setQuery] = useState("");
  const [bounds, setBounds] = useState<Bounds | null>(null);
  const [activeId, setActiveId] = useState<string | null>(null);

  // Load every Nairobi place once.
  useEffect(() => {
    let cancelled = false;
    fetch("/api/places")
      .then(async (res) => {
        const body = await res.json();
        if (!res.ok) throw new Error(body.error ?? `HTTP ${res.status}`);
        return pinsFromRows(body.rows as PinRow[]);
      })
      .then((p) => {
        if (cancelled) return;
        setPins(p);
        setLoad({ status: "ready" });
      })
      .catch((err: Error) => !cancelled && setLoad({ status: "error", message: err.message }));
    return () => {
      cancelled = true;
    };
  }, []);

  const counts = useMemo(() => countByCategory(pins), [pins]);
  const filtered = useMemo(() => filterPins(pins, selected, query), [pins, selected, query]);
  const visible = useMemo(
    () => (bounds ? inBounds(filtered, bounds) : filtered),
    [filtered, bounds],
  );

  const showPopup = useCallback((pin: Pick<PlacePin, "name" | "subcategory" | "category">, at: [number, number]) => {
    const map = mapRef.current;
    if (!map) return;
    popupRef.current?.remove();
    const el = document.createElement("div");
    el.className = "popup";
    const title = document.createElement("strong");
    title.textContent = pin.name;
    const meta = document.createElement("span");
    meta.textContent = [CATEGORY_LABELS[pin.category], humanise(pin.subcategory)]
      .filter(Boolean)
      .join(" · ");
    el.append(title, meta);
    popupRef.current = new maplibregl.Popup({ offset: 10, closeButton: false })
      .setLngLat(at)
      .setDOMContent(el)
      .addTo(map);
  }, []);

  // Create the map once.
  useEffect(() => {
    if (!mapEl.current) return;
    maplibregl.setWorkerUrl(WORKER_URL);
    const map = new maplibregl.Map({
      container: mapEl.current,
      style: STYLE_URL,
      center: NAIROBI_CENTER,
      zoom: 11.5,
      attributionControl: false,
    });
    mapRef.current = map;
    map.addControl(new maplibregl.NavigationControl({ showCompass: false }), "top-right");
    map.addControl(
      new maplibregl.AttributionControl({
        compact: true,
        customAttribution: "Places: Overture Maps Foundation",
      }),
    );

    const updateBounds = () => {
      const b = map.getBounds();
      setBounds({ west: b.getWest(), south: b.getSouth(), east: b.getEast(), north: b.getNorth() });
    };

    map.on("load", () => {
      map.addSource("places", {
        type: "geojson",
        data: { type: "FeatureCollection", features: [] },
        cluster: true,
        clusterMaxZoom: 15,
        clusterRadius: 44,
      });
      map.addLayer({
        id: "clusters",
        type: "circle",
        source: "places",
        filter: ["has", "point_count"],
        paint: {
          "circle-color": "#5B2EDB",
          "circle-opacity": 0.85,
          "circle-stroke-color": "#FFFFFF",
          "circle-stroke-width": 2,
          "circle-radius": ["step", ["get", "point_count"], 14, 50, 18, 250, 24, 1000, 30],
        },
      });
      map.addLayer({
        id: "cluster-count",
        type: "symbol",
        source: "places",
        filter: ["has", "point_count"],
        layout: {
          "text-field": ["get", "point_count_abbreviated"],
          "text-size": 12,
          "text-font": ["Noto Sans Bold"],
        },
        paint: { "text-color": "#FFFFFF" },
      });
      map.addLayer({
        id: "place",
        type: "circle",
        source: "places",
        filter: ["!", ["has", "point_count"]],
        paint: {
          "circle-color": colorMatch,
          "circle-radius": ["interpolate", ["linear"], ["zoom"], 11, 4, 16, 7],
          "circle-stroke-color": "#FFFFFF",
          "circle-stroke-width": 1.5,
        },
      });

      map.on("click", "clusters", async (e: MapLayerMouseEvent) => {
        const f = e.features?.[0] as MapGeoJSONFeature | undefined;
        if (!f) return;
        const source = map.getSource("places") as GeoJSONSource;
        const [lng, lat] = (f.geometry as unknown as Point).coordinates as [number, number];
        try {
          // The cluster can vanish if the filters change mid-click; then just zoom in a step.
          const zoom = await source.getClusterExpansionZoom(f.properties.cluster_id as number);
          map.easeTo({ center: [lng, lat], zoom });
        } catch {
          map.easeTo({ center: [lng, lat], zoom: map.getZoom() + 2 });
        }
      });
      map.on("click", "place", (e: MapLayerMouseEvent) => {
        const f = e.features?.[0] as MapGeoJSONFeature | undefined;
        if (!f) return;
        const coords = (f.geometry as unknown as Point).coordinates as [number, number];
        const p = f.properties as { id: string; name: string; category: PlaceCategory; subcategory: string | null };
        setActiveId(p.id);
        showPopup({ name: p.name, category: p.category, subcategory: p.subcategory || null }, coords);
      });
      for (const layer of ["clusters", "place"]) {
        map.on("mouseenter", layer, () => (map.getCanvas().style.cursor = "pointer"));
        map.on("mouseleave", layer, () => (map.getCanvas().style.cursor = ""));
      }
      updateBounds();
      setMapReady(true);
    });
    map.on("moveend", updateBounds);

    return () => {
      popupRef.current?.remove();
      map.remove();
      mapRef.current = null;
    };
  }, [showPopup]);

  // Push the filtered places to the map.
  useEffect(() => {
    if (!mapReady) return;
    const source = mapRef.current?.getSource("places") as GeoJSONSource | undefined;
    source?.setData(toFeatureCollection(filtered));
  }, [filtered, mapReady]);

  const toggle = (c: PlaceCategory) =>
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(c)) next.delete(c);
      else next.add(c);
      return next;
    });

  const focus = (p: PlacePin) => {
    setActiveId(p.id);
    const at: [number, number] = [p.location.lng, p.location.lat];
    mapRef.current?.flyTo({ center: at, zoom: Math.max(mapRef.current.getZoom(), 16) });
    showPopup(p, at);
  };

  const total = pins.length;

  return (
    <div className="explorer">
      <aside className="panel" aria-label="Places">
        <div className="panel-head">
          <h1 className="title">Nairobi, tonight</h1>
          <p className="subtitle">
            {load.status === "ready"
              ? `${total.toLocaleString()} places. ${filtered.length.toLocaleString()} match your filters.`
              : load.status === "loading"
                ? "Loading places…"
                : "Places could not load."}
          </p>
          <input
            className="search"
            type="search"
            placeholder="Search by name"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            aria-label="Search places by name"
          />
          <div className="chips" role="group" aria-label="Filter by category">
            {PLACE_CATEGORIES.map((c) => (
              <button
                key={c}
                type="button"
                className="chip"
                aria-pressed={selected.has(c)}
                onClick={() => toggle(c)}
              >
                <span className="dot" style={{ background: CATEGORY_COLORS[c] }} />
                {CATEGORY_LABELS[c]}
                <span className="count">{(counts[c] ?? 0).toLocaleString()}</span>
              </button>
            ))}
          </div>
        </div>

        {load.status === "error" && (
          <p className="error" role="alert">
            {load.message}
          </p>
        )}

        {load.status === "ready" && (
          <>
            <p className="in-view">
              {visible.length.toLocaleString()} in view
              {visible.length > LIST_LIMIT ? ` · showing ${LIST_LIMIT}. Zoom in for more.` : ""}
            </p>
            <ul className="list">
              {visible.slice(0, LIST_LIMIT).map((p) => (
                <li key={p.id}>
                  <button
                    type="button"
                    className="row"
                    aria-current={activeId === p.id}
                    onClick={() => focus(p)}
                  >
                    <span className="dot" style={{ background: CATEGORY_COLORS[p.category] }} />
                    <span className="row-text">
                      <span className="row-name">{p.name}</span>
                      <span className="row-meta">
                        {[humanise(p.subcategory) || CATEGORY_LABELS[p.category], p.address]
                          .filter(Boolean)
                          .join(" · ")}
                      </span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </>
        )}
      </aside>
      <div className="map" ref={mapEl} aria-label="Map of Nairobi places" role="region" />
    </div>
  );
}
