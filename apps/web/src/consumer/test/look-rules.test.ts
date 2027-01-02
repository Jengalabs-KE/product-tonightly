// F20, F21, F22: the rules every page of the website shares, held on its two style sheets.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import MapLoading from "@/app/(consumer)/map/loading";
import SearchLoading from "@/app/(consumer)/search/loading";
import { loadErrorWords, pageName } from "../lib/loadError";

const bare = (css: string) => css.replace(/\/\*[\s\S]*?\*\//g, "");
const site = bare(readFileSync(join(import.meta.dirname, "../consumer.css"), "utf8"));
const kit = bare(readFileSync(join(import.meta.dirname, "../../../../../packages/ui-web/src/styles/kit.css"), "utf8"));

describe("letters (F21, F22)", () => {
  it("no small capitals and no letter spacing", () => {
    // A code to read out or type in is set apart digit by digit: it is not a style of text.
    for (const css of [site.replace(/\.c-keycode \{[^}]*\}/, ""), kit]) {
      expect(css).not.toMatch(/text-transform:\s*uppercase/);
      expect(css.match(/letter-spacing:\s*(?!0\b|normal|inherit)[^;}]+/g) ?? []).toEqual([]);
    }
  });

  it("nothing is smaller than 12", () => {
    const sizes = [site, kit].flatMap((css) => [...css.matchAll(/font(?:-size)?:[^;}]*?(\d*\.?\d+)(rem|px)/g)].map((m) => Number(m[1]) * (m[2] === "rem" ? 16 : 1)));
    expect(sizes.length).toBeGreaterThan(40);
    expect(Math.min(...sizes)).toBeGreaterThanOrEqual(12);
  });
});

describe("the loading shape is the page's own (F20)", () => {
  it("search and the map have their rows, and the map its box, with no bare word on the page", () => {
    const [search, map] = [SearchLoading, MapLoading].map((L) => renderToStaticMarkup(createElement(L)));
    for (const html of [search!, map!]) {
      for (const part of ["c-find-row", "c-pickrow", 'aria-busy="true"', 'role="status" class="tn-sr"']) expect(html).toContain(part);
    }
    expect(map).toContain('class="c-map"');
    expect(search).not.toContain('class="c-map"');
  });
});

describe("an error (F19)", () => {
  it("names what did not load and says what is safe", () => {
    expect(loadErrorWords("Today")).toEqual({ title: "We couldn't load Today", body: "Your plans and saved places are safe." });
    expect(["/", "/places/x", "/events/x", "/events", "/explore", "/search", "/map", "/me"].map(pageName)).toEqual(["Today", "this place", "this event", "the events", "Explore", "your search", "the map", "this page"]);
  });
});
