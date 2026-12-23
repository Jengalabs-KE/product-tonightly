"use client";
// A photo with its size known before it arrives, so nothing under it moves, and a short fade as it lands
// (design/MOTION.md: "Fade content in over state"). Only a photo still on its way is hidden: without script,
// or when it is already here, it is simply shown.
import { useEffect, useRef, type ImgHTMLAttributes } from "react";
import "./motion.css";

export type PhotoProps = Omit<ImgHTMLAttributes<HTMLImageElement>, "width" | "height" | "src" | "alt"> & { src: string; alt: string; width: number; height: number };

export function Photo({ className, alt, ...img }: PhotoProps) {
  const ref = useRef<HTMLImageElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el || el.complete) return;
    const show = () => el.removeAttribute("data-waiting");
    el.setAttribute("data-waiting", "");
    // A photo that cannot load shows its words, so an error lifts the veil too.
    el.addEventListener("load", show);
    el.addEventListener("error", show);
    return () => {
      el.removeEventListener("load", show);
      el.removeEventListener("error", show);
      show();
    };
  }, [img.src]);
  return <img {...img} ref={ref} alt={alt} className={className ? `c-photo ${className}` : "c-photo"} />;
}
