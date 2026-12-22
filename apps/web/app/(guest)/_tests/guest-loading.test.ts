/** Loading states have the shape of the page, carry words for screen readers, and no ring or shimmer. */
import * as React from "react";
import { createElement, type ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import GuestPlanLoading from "../p/[code]/loading";
import PartyLoading from "../party/[code]/loading";
import { HostFormSkeleton, PlanCardSkeleton, RsvpCardSkeleton } from "../_components/Skeleton";

(globalThis as { React?: typeof React }).React = React;
const html = (el: ReactElement) => renderToStaticMarkup(el);

describe("loading", () => {
  it.each([
    ["plan page", createElement(GuestPlanLoading), "Opening your plan…", "pg-skel"],
    ["party page", createElement(PartyLoading), "Opening the invite…", "g-skel"],
    ["plan card", createElement(PlanCardSkeleton, { label: "Opening the plan…" }), "Opening the plan…", "g-skel"],
    ["party answer", createElement(RsvpCardSkeleton, { label: "Opening the invite…" }), "Opening the invite…", "g-skel"],
    ["host form", createElement(HostFormSkeleton), "Loading…", "g-skel"],
  ])("%s: a shape, a spoken line, no ring", (_name, el, words, block) => {
    const out = html(el);
    expect(out).toContain(block);
    expect(out).toMatch(new RegExp(`class="tn-sr"[^>]*>${words}<`));
    expect(out).not.toContain("tn-spinner");
  });

  it("the skeletons stand still", () => {
    for (const name of ["guest.css", "guest-v2.css"]) {
      const css = readFileSync(new URL(`../_styles/${name}`, import.meta.url), "utf8");
      for (const rule of css.match(/\.(g|pg)-skel[^{}]*\{[^}]*\}/g) ?? []) expect(rule).not.toMatch(/animation|transition/);
    }
  });
});
