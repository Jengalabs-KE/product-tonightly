"use client";
// Loads the map component (and MapLibre) on demand, in the browser only.
import dynamic from "next/dynamic";
import type { Pin } from "./ExploreMap";

const ExploreMap = dynamic(() => import("./ExploreMap").then((m) => m.ExploreMap), {
  ssr: false,
  loading: () => <div className="c-map" aria-busy="true" aria-label="Loading the map" />,
});

export function ExploreMapLoader(props: { pins: Pin[]; centre: { lat: number; lng: number } }) {
  return <ExploreMap {...props} />;
}
