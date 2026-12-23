// Tilly sheet, pui05 review #3: a paste is told from what changed, not from how much longer the text got.
import { describe, expect, it, vi } from "vitest";
import { render } from "@testing-library/react";
import { A, B, Owner, type, typeLetters } from "./tillyHelpers";

describe("#3 paste or keyboard", () => {
  it("an address pasted over a longer one, at the end of the text, is reported at once", () => {
    const onPasteLink = vi.fn();
    render(<Owner onPasteLink={onPasteLink} />);
    type(`see ${A}`);
    type(`see ${B}`);
    expect(onPasteLink.mock.calls).toEqual([[A], [B]]);
  });

  it("and with words after it", () => {
    const onPasteLink = vi.fn();
    render(<Owner onPasteLink={onPasteLink} />);
    type(`see ${A} now`);
    type(`see ${B} now`);
    expect(onPasteLink.mock.calls).toEqual([[A], [B]]);
  });

  it("a keyboard suggestion inside a typed address reports nothing until the address is finished", () => {
    const onPasteLink = vi.fn();
    render(<Owner onPasteLink={onPasteLink} />);
    typeLetters("https://www.lantern");
    type("https://www.lanternhouse");
    expect(onPasteLink).not.toHaveBeenCalled();
    type("https://www.lanternhouse ");
    expect(onPasteLink.mock.calls).toEqual([["https://www.lanternhouse"]]);
  });

  it("a suggestion right after the scheme is not a paste either", () => {
    const onPasteLink = vi.fn();
    render(<Owner onPasteLink={onPasteLink} />);
    typeLetters("https://");
    type("https://lantern");
    expect(onPasteLink).not.toHaveBeenCalled();
  });
});
