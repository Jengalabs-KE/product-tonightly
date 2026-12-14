"use client";
// A photo in a list or card (T50). Lazy, small, and never heavy or broken: with low data on, or if the
// photo is missing, over its size or fails to load, the art stand-in shows instead. The size is held
// at the photo route (`?size=card`, 40 KB); a photo over it answers 404 and lands here as the stand-in.
import { useState, type ReactNode } from "react";
import { showListPhoto } from "../lib/lowData";
import { useLowData } from "./LowDataSwitch";

export function ListPhoto({ src, alt, width, height, art }: { src: string | null; alt: string; width: number; height: number; art: ReactNode }) {
  const low = useLowData();
  const [failed, setFailed] = useState(false);
  if (!showListPhoto(src, low, failed)) return <>{art}</>;
  return <img src={src ?? undefined} alt={alt} width={width} height={height} loading="lazy" decoding="async" onError={() => setFailed(true)} style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }} />;
}
