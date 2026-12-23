// Tilly sheet, pui05 review #4: an address being edited is reported when the edit stops, not at every key.
import { describe, expect, it, vi } from "vitest";
import { render } from "@testing-library/react";
import { A, Owner, pressSend, type, typeLetters } from "./tillyHelpers";

const BASE = "https://lanternhouse.example/";
/** The end of the address is deleted and retyped, one key at a time, with words after it. */
const editTail = () => { for (const tail of ["men", "me", "m", "ma", "map"]) type(`see ${BASE}${tail} tonight`); };

describe("#4 editing an address with words after it", () => {
  it("no report while editing; one at the space typed after it", () => {
    const onPasteLink = vi.fn();
    render(<Owner onPasteLink={onPasteLink} />);
    type(`see ${A} tonight`);
    editTail();
    expect(onPasteLink.mock.calls).toEqual([[A]]);
    type(`see ${BASE}map  tonight`);
    expect(onPasteLink.mock.calls).toEqual([[A], [`${BASE}map`]]);
  });

  it("or one at send", () => {
    const onPasteLink = vi.fn();
    render(<Owner onPasteLink={onPasteLink} />);
    type(`see ${A} tonight`);
    editTail();
    pressSend();
    expect(onPasteLink.mock.calls).toEqual([[A], [`${BASE}map`]]);
  });

  it("an edit that ends where it started reports nothing new", () => {
    const onPasteLink = vi.fn();
    render(<Owner onPasteLink={onPasteLink} />);
    type(`see ${A} tonight`);
    type(`see ${A.slice(0, -1)} tonight`);
    type(`see ${A} tonight`);
    pressSend();
    expect(onPasteLink.mock.calls).toEqual([[A]]);
  });

  it("an address typed in front of other words waits for its space", () => {
    const onPasteLink = vi.fn();
    render(<Owner onPasteLink={onPasteLink} />);
    type("see tonight");
    typeLetters(A, "see ", " tonight");
    expect(onPasteLink).not.toHaveBeenCalled();
    type(`see ${A}  tonight`);
    expect(onPasteLink.mock.calls).toEqual([[A]]);
  });
});
