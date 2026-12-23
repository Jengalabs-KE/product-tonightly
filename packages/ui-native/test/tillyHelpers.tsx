// Shared by the Tilly message box tests: a screen that owns the text as the app does, and what a person does to it.
import { useState } from "react";
import { fireEvent, screen } from "@testing-library/react";
import { TillySheet, type TillySheetProps } from "../src/v2";

export const A = "https://lanternhouse.example/menu";
export const B = "https://zanzibar.example/wine";
export const C = "https://pergola.example/book";

/** Owns the text and clears it after a send. `open` can be left to it: the sheet's Close closes, "reopen" opens. */
export function Owner({ onSend, onChangeText, value, ...props }: Partial<TillySheetProps>) {
  const [text, setText] = useState(value ?? "");
  const [open, setOpen] = useState(true);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)}>reopen</button>
      <TillySheet inline {...props} open={open} onClose={() => setOpen(false)} value={text}
        onChangeText={(t) => { setText(t); onChangeText?.(t); }}
        onSend={(t) => { const taken = onSend?.(t); if (taken !== false) setText(""); return taken; }} />
    </>
  );
}

export const field = () => screen.getByRole("textbox", { name: "Ask Tilly" }) as HTMLInputElement;
/** One change: a paste, a keyboard suggestion, or one key. */
export const type = (text: string) => fireEvent.change(field(), { target: { value: text } });
/** One change per letter, as a keyboard does, between what is before and after the cursor. */
export const typeLetters = (text: string, before = "", after = "") => {
  for (let i = 1; i <= text.length; i++) type(before + text.slice(0, i) + after);
};
export const pressSend = () => fireEvent.click(screen.getByRole("button", { name: "Send" }));
/** The header's Close (the dimmed area behind has the same name). */
export const closeSheet = () => fireEvent.click(screen.getAllByRole("button", { name: "Close" }).at(-1)!);
export const reopen = () => fireEvent.click(screen.getByText("reopen"));
