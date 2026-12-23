"use client";
// A tapped card grows into its page (design/MOTION.md: "Card opens into its page"). The card and the page's
// heading share one view-transition-name. Only the card that was tapped gets it, because two of the same name
// on one page stop the whole transition. The heading's side of the name, and the time it takes, are in motion.css.
import { useEffect } from "react";
import "./motion.css";

export const GROW = "plansy-card";
const CARD = ".tn-card, .c-rowlink, .ac";
/** The pages that have something marked c-grow-to for the card to grow into. */
const OPENS = [/^\/(places|events)\/[^/]+(\/[^/]+)?$/, /^\/(u1\/(places|events)|activities|trending)\/[^/]+$/];

const setName = (el: HTMLElement, value: string) => {
  el.style.setProperty("view-transition-name", value);
  el.setAttribute("data-grown", "");
};

export function markTapped(e: MouseEvent) {
  for (const el of document.querySelectorAll<HTMLElement>("[data-grown]")) {
    el.style.removeProperty("view-transition-name");
    el.removeAttribute("data-grown");
  }
  if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  // Links, and the buttons that are cards on the newer Explore screens.
  const hit = (e.target as Element).closest<HTMLElement>("a[href], button.ac");
  if (!hit) return;
  if (hit instanceof HTMLAnchorElement && (hit.target === "_blank" || hit.origin !== location.origin || !OPENS.some((r) => r.test(hit.pathname)))) return;
  const card = hit.closest<HTMLElement>(CARD);
  if (!card) return;
  // A page with its own marked heading must give the name up to the card being tapped on it.
  for (const heading of document.querySelectorAll<HTMLElement>(".c-grow-to")) setName(heading, "none");
  setName(card, GROW);
}

/** Put on any page with cards. Adding the same listener twice does nothing, so it is never taken off. */
export function CardGrow() {
  useEffect(() => { document.addEventListener("click", markTapped, true); }, []);
  return null;
}
