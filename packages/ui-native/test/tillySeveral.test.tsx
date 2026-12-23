// Tilly sheet, pui05 review #2: every address is reported, not only the first.
import { describe, expect, it, vi } from "vitest";
import { render } from "@testing-library/react";
import { A, B, C, Owner, pressSend, type, typeLetters } from "./tillyHelpers";

const urls = (fn: ReturnType<typeof vi.fn>) => fn.mock.calls.map((c) => c[0]);

describe("#2 several addresses", () => {
  it("two pasted at once are both reported, in order, once each", () => {
    const onPasteLink = vi.fn();
    render(<Owner onPasteLink={onPasteLink} />);
    type(`which is better, ${A} or ${B}?`);
    expect(urls(onPasteLink)).toEqual([A, B]);
    pressSend();
    expect(urls(onPasteLink)).toEqual([A, B]);
  });

  it("a second address pasted or typed after the first is reported", () => {
    const onPasteLink = vi.fn();
    render(<Owner onPasteLink={onPasteLink} />);
    type(A);
    type(`${A} or ${B}`);
    typeLetters(` or ${C}`, `${A} or ${B}`);
    expect(urls(onPasteLink)).toEqual([A, B]);
    pressSend();
    expect(urls(onPasteLink)).toEqual([A, B, C]);
  });

  it("the same address twice in one message is reported once", () => {
    const onPasteLink = vi.fn();
    render(<Owner onPasteLink={onPasteLink} />);
    type(`${A} and again ${A}`);
    pressSend();
    expect(urls(onPasteLink)).toEqual([A]);
  });
});
