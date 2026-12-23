// The task's "done when": type, paste, edit and send several addresses, each reported once and nothing sent twice.
import { describe, expect, it } from "vitest";
import { fireEvent, render } from "@testing-library/react";
import { A, B, C, Owner, closeSheet, field, pressSend, reopen, type, typeLetters } from "./tillyHelpers";

const enter = () => fireEvent.keyDown(field(), { key: "Enter" });

describe("done when", () => {
  it("several addresses typed, pasted, edited and sent", () => {
    const calls: string[] = [];
    render(<Owner onPasteLink={(url) => { calls.push(`link ${url}`); }} onSend={(text) => { calls.push(`send ${text}`); }} />);

    // Type one, with a word after it.
    typeLetters(`${A} or `);
    // Paste a second inside the sentence, with a full stop after it.
    type(`${A} or ${B}.`);
    // Close and reopen: the draft and what was reported are kept.
    closeSheet();
    reopen();
    // Edit the first: delete its end and type a new one. Nothing is reported while editing.
    for (const tail of ["men", "me", "me-", "me-t", "me-to"]) type(`https://lanternhouse.example/${tail} or ${B}.`);
    const edited = "https://lanternhouse.example/me-to";
    pressSend();
    enter();
    // A second message: a third address typed, sent from the keyboard.
    typeLetters(C);
    enter();
    enter();

    expect(calls).toEqual([
      `link ${A}`,
      `link ${B}`,
      `link ${edited}`,
      `send ${edited} or ${B}.`,
      `link ${C}`,
      `send ${C}`,
    ]);
  });
});
