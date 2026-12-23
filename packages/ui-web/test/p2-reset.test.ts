// @vitest-environment jsdom
// /me and /me/privacy draw the older kit's buttons inside the .p2 root. The v2 button reset must leave them
// alone, or a switch that is off shows as a lone dot and buttons read as plain text.
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const css = readFileSync(resolve(import.meta.dirname, "../src/v2/v2.css"), "utf8");
const reset = /^(\.p2 button[^{]*)\{ font: inherit;/m.exec(css)?.[1]?.trim() ?? "";
const button = (className: string) => {
  document.body.innerHTML = `<div class="p2"><button class="${className}"></button></div>`;
  return document.querySelector("button")!;
};

describe("the .p2 button reset", () => {
  it.each(["tn-btn", "tn-btn tn-btn-danger tn-btn-sm", "tn-toggle", "tn-seg-opt", "tn-chip", "tn-chip tn-chip-soft"])("leaves the older kit's %s alone", (name) => {
    expect(reset).not.toBe("");
    expect(button(name).matches(reset)).toBe(false);
  });

  it.each(["", "btn", "btn plain", "sw-row", "tn-hud-opt", "tn-round"])("still resets a button with class '%s'", (name) => {
    expect(button(name).matches(reset)).toBe(true);
  });
});
