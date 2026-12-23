// Tilly sheet, pui05 review #7: the same text is not sent twice.
import { describe, expect, it, vi } from "vitest";
import { fireEvent, render } from "@testing-library/react";
import { TillySheet, type TillySheetProps } from "../src/v2";
import { A, field, pressSend, type } from "./tillyHelpers";

/** An app that waits for the answer before it clears the field: here, never. */
const slow = (props: Partial<TillySheetProps>) => <TillySheet inline open onClose={() => undefined} {...props} />;
const enter = () => fireEvent.keyDown(field(), { key: "Enter" });

describe("#7 the same text twice", () => {
  it("two taps and the keyboard key send once", () => {
    const onSend = vi.fn();
    render(slow({ value: "Is there parking?", onSend }));
    pressSend();
    pressSend();
    enter();
    expect(onSend).toHaveBeenCalledTimes(1);
  });

  it("changed text can be sent, also when it is changed back", () => {
    const onSend = vi.fn();
    const { rerender } = render(slow({ value: "Parking?", onSend }));
    pressSend();
    rerender(slow({ value: "Parking", onSend }));
    pressSend();
    rerender(slow({ value: "Parking?", onSend }));
    pressSend();
    expect(onSend.mock.calls).toEqual([["Parking?"], ["Parking"], ["Parking?"]]);
  });

  it("a field that keeps its own text can send the same words again after it cleared", () => {
    const onSend = vi.fn();
    render(slow({ onSend }));
    type("Parking?");
    pressSend();
    type("Parking?");
    pressSend();
    expect(onSend).toHaveBeenCalledTimes(2);
  });

  it("onSend answering false means not sent: the text stays and can be sent again", () => {
    const onSend = vi.fn(() => false);
    render(slow({ onSend }));
    type("Parking?");
    pressSend();
    expect(field().value).toBe("Parking?");
    pressSend();
    expect(onSend).toHaveBeenCalledTimes(2);
  });

  it("onPasteLink answering false means not taken: the address is reported again at send", () => {
    const onPasteLink = vi.fn(() => false);
    render(slow({ onPasteLink }));
    type(A);
    pressSend();
    expect(onPasteLink).toHaveBeenCalledTimes(2);
  });
});
