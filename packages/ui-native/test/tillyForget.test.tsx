// Tilly sheet, pui05 review #1: an address the field no longer holds is forgotten, however it left.
import { useState } from "react";
import { describe, expect, it, vi } from "vitest";
import { render } from "@testing-library/react";
import { TillySheet } from "../src/v2";
import { A, type } from "./tillyHelpers";

/** The app gives the link its card and takes it out of the field, as the app's sheet does. */
function TakesLinkOut({ onPasteLink }: { onPasteLink: (url: string) => void }) {
  const [text, setText] = useState("");
  return <TillySheet inline open onClose={() => undefined} value={text} onChangeText={setText} onPasteLink={(url) => { onPasteLink(url); setText(""); }} />;
}

describe("#1 the app takes the address out of the field", () => {
  it("the same address pasted again is reported again", () => {
    const onPasteLink = vi.fn();
    render(<TakesLinkOut onPasteLink={onPasteLink} />);
    type(A);
    type(A);
    expect(onPasteLink).toHaveBeenCalledTimes(2);
  });
});
