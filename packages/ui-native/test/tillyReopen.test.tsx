// Tilly sheet, pui05 review #5: closing the sheet does not forget what was reported.
import { describe, expect, it, vi } from "vitest";
import { render } from "@testing-library/react";
import { A, Owner, closeSheet, pressSend, reopen, type, typeLetters } from "./tillyHelpers";

describe("#5 close and reopen, the app keeps the text", () => {
  it("a reported address is not reported again", () => {
    const onPasteLink = vi.fn();
    render(<Owner onPasteLink={onPasteLink} />);
    type(A);
    closeSheet();
    reopen();
    type(`${A} `);
    pressSend();
    expect(onPasteLink.mock.calls).toEqual([[A]]);
  });

  it("an address already in the text when the sheet is first drawn counts as reported", () => {
    const onPasteLink = vi.fn();
    render(<Owner value={A} onPasteLink={onPasteLink} />);
    pressSend();
    expect(onPasteLink).not.toHaveBeenCalled();
  });

  it("an address still being typed at close is reported at send", () => {
    const onPasteLink = vi.fn();
    render(<Owner onPasteLink={onPasteLink} />);
    typeLetters(A);
    closeSheet();
    reopen();
    pressSend();
    expect(onPasteLink.mock.calls).toEqual([[A]]);
  });
});
