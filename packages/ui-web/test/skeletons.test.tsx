// Page, card and row skeletons in both web kits: shaped like the content, still, and announced once.
import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import * as v1 from "../src/index";
import * as v2 from "../src/v2";

describe.each([["first kit", v1, ".tn-skel"], ["newer kit", v2, ".skel"]] as const)("%s skeletons", (_name, kit, block) => {
  it("a page is one loading status with a title, a card and rows in it", () => {
    const { container } = render(<kit.PageSkeleton label="Loading your plans" rows={2} />);
    const s = screen.getByRole("progressbar", { name: "Loading your plans" });
    expect(s.getAttribute("aria-busy")).toBe("true");
    expect(screen.getAllByRole("progressbar")).toHaveLength(1);
    expect(container.querySelectorAll(block).length).toBeGreaterThanOrEqual(1 + 3 + 2 * 3);
    expect(container.textContent).toBe("");
  });
  it("blocks are hidden from screen readers and have a size, so nothing jumps", () => {
    const { container } = render(<><kit.CardSkeleton /><kit.RowSkeleton /></>);
    for (const b of container.querySelectorAll<HTMLElement>(block)) {
      expect(b.closest("[aria-hidden]")).toBeTruthy();
      expect(b.style.height).not.toBe("");
    }
  });
});
