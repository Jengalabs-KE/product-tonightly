// The box where one writes to Tilly (open rows pui05 round 1): one table of texts, and what is reported for each.
// A "paste" is one change that brings more than one letter; "typing" is one change per letter.
import { act, useEffect, useState } from "react";
import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { TillySheet, type TillySheetProps } from "../src/v2";
import { findWebLink, TILLY_MAX_LETTERS } from "../src/v2/tilly";

const A = "https://lanternhouse.example/menu";
const B = "https://rooftop.example/jazz";
const BAND = "https://wiki.example/wiki/Jazz_(band)";
const noop = () => undefined;
const C = "https://jazz.example/a";
const D = "https://dance.example/b";
const HOST = "https://lanternhouse.example";

const field = () => screen.getByRole("textbox", { name: "Ask Tilly" }) as HTMLInputElement;
/** One change: what a paste (or an edit of the whole field) looks like. */
const set = (value: string) => fireEvent.change(field(), { target: { value } });
/** Changes handled before the screen is drawn again: the box's handler runs for each, on the same drawn text. */
const together = (...values: string[]) => {
  const node = field() as HTMLInputElement & Record<string, unknown>;
  const props = node[Object.keys(node).find((k) => k.startsWith("__reactProps"))!] as { onChange: (e: unknown) => void };
  act(() => {
    for (const value of values) {
      node.value = value;
      props.onChange({ target: node, nativeEvent: {} });
    }
  });
};
/** One change per letter, at the end of what is there. */
const type = (more: string) => {
  for (const letter of more) set(field().value + letter);
};
/** One change per letter taken away, from position `at` backwards. */
const erase = (at: number, count: number) => {
  for (let i = 0; i < count; i++) set(field().value.slice(0, at - i - 1) + field().value.slice(at - i));
};
/** One change per letter put in at position `at`. */
const insert = (at: number, more: string) => {
  [...more].forEach((letter, i) => set(field().value.slice(0, at + i) + letter + field().value.slice(at + i)));
};
const send = () => fireEvent.click(screen.getByRole("button", { name: "Send" }));

/** A handle the screen fills, so a test can empty the field the way an app does. */
type App = { current: () => void };
/** A screen that owns the text, as the phone app does. `clearRef` is the app emptying the field itself. */
function Owner({ clearRef, ...props }: Partial<TillySheetProps> & { clearRef?: App }) {
  const [text, setText] = useState("");
  const [open, setOpen] = useState(true);
  useEffect(() => {
    if (clearRef) clearRef.current = () => setText("");
  }, [clearRef]);
  return (
    <>
      <button type="button" onClick={() => setOpen((o) => !o)}>toggle</button>
      <TillySheet inline onClose={noop} {...props} open={open} value={text} onChangeText={setText} />
    </>
  );
}
const toggle = () => fireEvent.click(screen.getByRole("button", { name: "toggle" }));

/** The place just after the first "menu" in the field. */
const afterMenu = () => field().value.indexOf("menu") + "menu".length;

type Row = [name: string, steps: (app: App) => void, reported: string[]];

const TABLE: Row[] = [
  ["one address, pasted", () => set(A), [A]],
  ["two addresses, pasted in one sentence", () => set(`Which is better, ${A} or ${B}?`), [A, B]],
  ["a second address pasted after the first", () => { set(A); type(" or "); set(`${A} or ${B}`); }, [A, B]],
  ["in round brackets", () => set(`(see ${A})`), [A]],
  ["in round brackets, with brackets of its own", () => set(`(see ${BAND})`), [BAND]],
  ["in square brackets", () => set(`[${A}]`), [A]],
  ["in angle brackets", () => set(`<${A}>`), [A]],
  ["in curly brackets", () => set(`{${A}}`), [A]],
  ["in straight quotes", () => set(`"${A}"`), [A]],
  ["in curly quotes", () => set(`“${A}”`), [A]],
  ["in single curly quotes", () => set(`‘${A}’`), [A]],
  ["with a full stop after it", () => set(`Try ${A}.`), [A]],
  ["with three dots after it", () => set(`Try ${A}…`), [A]],
  ["a path that ends in 's keeps it", () => set(`Is ${A}'s list new?`), [`${A}'s`]],
  ["a path that ends in a curly ’s, and a full stop", () => set(`I like ${A}’s.`), [`${A}’s`]],
  ["'s straight after the host is the sentence's", () => set(`Is ${HOST}'s list new?`), [HOST]],
  ["a curly ’s and a full stop straight after the host", () => set(`I like ${HOST}’s.`), [HOST]],
  ["'s after the host and a slash is the address's", () => set(`${HOST}/'s`), [`${HOST}/'s`]],
  ["a scheme with no host", () => { set("https://- and https://@ "); type("x"); }, []],
  ["typed letter by letter, then a space", () => type(`${A} `), [A]],
  ["two typed letter by letter", () => type(`${A} or ${B} `), [A, B]],
  ["typed letter by letter into the middle of a sentence: nothing per key", () => { set("see  now"); insert(4, A); }, []],
  ["typed into the middle of a sentence, then words typed elsewhere", () => { set("see  now"); insert(4, A); type("?"); }, [A]],
  ["pasted into the middle of a sentence", () => { set("see  now"); set(`see ${A} now`); }, [A]],
  ["typed, nothing after it, then send", () => { type(A); send(); }, [A]],
  ["typed with a full stop, then a space", () => type(`${A}. `), [A]],
  ["a keyboard suggestion in the middle of typing", () => { type("https://www.lantern"); set("https://www.lanternhouse"); }, []],
  ["a keyboard suggestion, then typed on", () => { type("https://www.lantern"); set("https://www.lanternhouse"); type(".example "); }, ["https://www.lanternhouse.example"]],
  ["the scheme typed, the rest pasted: it waits", () => { type("https://"); set(A); }, []],
  ["the scheme typed, the rest pasted, then a space", () => { type("https://"); set(A); type(" "); }, [A]],
  ["the scheme typed, the rest pasted, then send", () => { type("https://"); set(A); send(); }, [A]],
  ["a word picked straight after the scheme", () => { type("https://"); set("https://lanternhouse"); }, []],
  ["\".com\" picked while the address is typed", () => { type("https://lanternhouse"); set("https://lanternhouse.com"); }, []],
  ["\".com\" picked, the path typed, then a space", () => { type("https://lanternhouse"); set("https://lanternhouse.com"); type("/menu "); }, ["https://lanternhouse.com/menu"]],
  ["two changes before one redraw, one of them a stop", () => { type("https://lanternhouse"); together("https://lanternhouse.", "https://lanternhouse.c"); }, []],
  ["two changes before one redraw, straight after the scheme", () => { type("https:/"); together("https://", "https://a.b"); }, []],
  ["two changes before one redraw, then a space", () => { type("https://lanternhouse"); together("https://lanternhouse.", "https://lanternhouse.c"); type("om "); }, ["https://lanternhouse.com"]],
  ["a whole address pasted over words that start the same", () => { set("here we go"); set(A); }, [A]],
  ["Chinese straight after it, pasted", () => set(`看看${A}这家好吗`), [A]],
  ["Japanese straight after it", () => set(`${A}はいい？`), [A]],
  ["Thai straight after the host", () => set(`${HOST}ดีไหม`), [HOST]],
  ["Chinese typed straight after it", () => { type(A); set(`${A}这`); }, [A]],
  ["closing marks of other scripts", () => set(`「${A}」很好`), [A]],
  ["in wide brackets with a comma after", () => set(`（${A}），好`), [A]],
  ["an Arabic question mark after it", () => set(`${A}؟`), [A]],
  ["an Arabic comma after it", () => set(`${A}، نعم`), [A]],
  ["a Hindi stop after it", () => set(`${A}। ठीक`), [A]],
  ["a Chinese stop after it", () => set(`${A}。`), [A]],
  ["a host written in Chinese is kept", () => set("https://例子.中国/a "), ["https://例子.中国/a"]],
  ["two addresses with only a Chinese word between", () => set(`${A}和${B}`), [A, B]],
  ["a text over 200 letters with no link: nothing to report", () => set("table ".repeat(60)), []],
  ["a long address alone, over 200 letters", () => set(`${A}?${"q".repeat(300)}`), [`${A}?${"q".repeat(300)}`]],
  ["many links: the first three", () => set(`${A} ${B} ${C} ${D}`), [A, B, C]],
  ["many links, the same one twice", () => set(`${A} ${A} ${B} ${C} ${D}`), [A, B, C]],
  ["many links, then send: still three", () => { set(`${A} ${B} ${C} ${D}`); send(); }, [A, B, C]],
  ["many closing brackets", () => set(`(${BAND}${")".repeat(50)}`), [BAND]],
  ["links and no words", () => set(`${A}   ${B}`), [A, B]],
  ["pasted over one of the same length", () => { set("https://abc.example"); set("https://xyz.example"); }, ["https://abc.example", "https://xyz.example"]],
  ["pasted over, then the first put back", () => { set(A); set(B); set(A); }, [A, B, A]],
  ["pasted over by a longer one", () => { set(A); set(`${A}/lunch`); }, [A, `${A}/lunch`]],
  ["edited in the middle with words after it: nothing per key", () => { set(`${A} now`); const at = afterMenu(); erase(at, 2); insert(at - 2, "p"); }, [A]],
  ["edited in the middle, then words typed: the edited one once", () => { set(`${A} now`); erase(afterMenu(), 4); insert(field().value.indexOf(" now"), "map"); type(" ok"); }, [A, A.replace("menu", "map")]],
  ["edited in the middle, then send: the edited one once", () => { set(`${A} now`); erase(afterMenu(), 4); insert(field().value.indexOf(" now"), "map"); send(); }, [A, A.replace("menu", "map")]],
  ["edited and put right again before the edit stops", () => { set(`${A} now`); const at = afterMenu(); erase(at, 2); insert(at - 2, "nu"); type("?"); send(); }, [A]],
  ["taken out by hand and put back", () => { set(A); set(""); set(A); }, [A, A]],
  ["rubbed out letter by letter and pasted again", () => { set(A); erase(A.length, A.length); set(A); }, [A, A]],
  ["one of two taken out and put back", () => { set(`${A} or ${B}`); set(`${A} or `); set(`${A} or ${B}`); }, [A, B, B]],
  ["taken out by the app and pasted again", (app) => { set(A); act(() => app.current()); set(A); }, [A, A]],
  ["a keyboard suggestion that ends with a space", () => { type("https://www.lantern"); set("https://www.lanternhouse "); }, ["https://www.lanternhouse"]],
  ["sent, the app empties the field, pasted again", (app) => { set(A); send(); act(() => app.current()); set(A); }, [A, A]],
  ["the sheet closed and opened, the text kept", () => { set(A); toggle(); toggle(); type(" x "); send(); }, [A]],
];

describe("links and texts: what is reported for each", () => {
  it.each(TABLE)("%s", (_name, steps, reported) => {
    const got: string[] = [];
    const app: App = { current: noop };
    render(<Owner clearRef={app} onPasteLink={(url) => { got.push(url); }} />);
    steps(app);
    expect(got).toEqual(reported);
  });

  it("findWebLink takes no closing mark with it", () => {
    for (const text of [`${A}]`, `${A}>`, `${A}”`, `${A}…`, `${HOST}'s`, `(${A}).`, `${A}’`, `${A}»`]) expect(findWebLink(text), text).toBe(text.includes(HOST + "'") ? HOST : A);
    expect(findWebLink(`(see ${BAND})`)).toBe(BAND);
    expect(findWebLink("http://[::1]")).toBe("http://[::1]");
    expect(findWebLink("https://- https://@")).toBeNull();
  });

  it("an address the app did not take is not held as reported: it is offered again at send", () => {
    let takes = false;
    const onPasteLink = vi.fn(() => takes);
    render(<Owner onPasteLink={onPasteLink} />);
    set(A);
    expect(onPasteLink).toHaveBeenCalledTimes(1);
    takes = true;
    send();
    expect(onPasteLink).toHaveBeenCalledTimes(2);
    send();
    expect(onPasteLink).toHaveBeenCalledTimes(2);
  });
});

describe("the same text is not sent twice", () => {
  const keep = (onSend: TillySheetProps["onSend"]) => render(<Owner onSend={onSend} />);
  const enter = () => fireEvent.keyDown(field(), { key: "Enter" });

  it("two taps and the keyboard's send key send once while the app keeps the text", () => {
    const onSend = vi.fn();
    keep(onSend);
    set("Table for six?");
    send();
    send();
    enter();
    expect(onSend).toHaveBeenCalledTimes(1);
  });

  it("also with a space more or less, and after the sheet was closed and opened", () => {
    const onSend = vi.fn();
    keep(onSend);
    set("Table for six?");
    send();
    toggle();
    toggle();
    send();
    expect(onSend).toHaveBeenCalledTimes(1);
  });

  it("once the text has changed it can be sent, the same words too", () => {
    const onSend = vi.fn();
    keep(onSend);
    set("Table for six?");
    send();
    set("Table for six");
    set("Table for six?");
    send();
    expect(onSend).toHaveBeenCalledTimes(2);
  });

  it("an app that did not take it says so, and the next tap sends again", () => {
    const onSend = vi.fn(() => false);
    keep(onSend);
    set("Table for six?");
    send();
    send();
    expect(onSend).toHaveBeenCalledTimes(2);
    expect(field().value).toBe("Table for six?");
  });

  it("with the field's own text, a text the app did not take stays in the field", () => {
    render(<TillySheet inline open onClose={noop} onSend={() => false} />);
    set("Table for six?");
    send();
    expect(field().value).toBe("Table for six?");
  });
});

describe("the mic", () => {
  it("is at least 36 by 36 points and fits inside the field", () => {
    render(<TillySheet inline open onClose={noop} voice="available" />);
    const mic = screen.getByTestId("tilly-mic");
    const pill = mic.parentElement!;
    const inner = parseFloat(pill.style.minHeight) - 2 * parseFloat(pill.style.borderTopWidth);
    for (const side of [mic.style.width, mic.style.height]) {
      expect(parseFloat(side)).toBeGreaterThanOrEqual(36);
      expect(parseFloat(side)).toBeLessThanOrEqual(inner);
    }
  });
});

describe("thousands of closing brackets", () => {
  it("cost no more than a short address", () => {
    const text = `${A}${")".repeat(40000)}`;
    const started = performance.now();
    expect(findWebLink(text)).toBe(A);
    expect(performance.now() - started).toBeLessThan(500);
  });
});

describe("the field's limit, the same as the Ask screen's", () => {
  const long = "a".repeat(TILLY_MAX_LETTERS);
  const note = () => screen.getByTestId("tilly-limit").textContent;

  it("says so when it is full, and takes no more", () => {
    render(<Owner />);
    set(long.slice(1));
    expect(note()).toBe("");
    set(long);
    expect(note()).toBe("200 letters at most.");
    set(`${long}b`);
    expect(field().value).toBe(long);
    expect(note()).toBe("Not added: 200 letters at most.");
    set(long.slice(1));
    expect(note()).toBe("");
  });

  it("a longer paste is not cut: none of it goes in, and no half of an address is reported", () => {
    const onPasteLink = vi.fn();
    render(<Owner onPasteLink={onPasteLink} />);
    set("Where?");
    set(`Where? ${long} ${A}`);
    expect(field().value).toBe("Where?");
    expect(note()).toBe("Not added: 200 letters at most.");
    expect(onPasteLink).not.toHaveBeenCalled();
  });

  it("an address that moves into its card does not count", () => {
    const got: string[] = [];
    render(<Owner onPasteLink={(u) => { got.push(u); }} />);
    const url = `${A}?${"q".repeat(300)}`;
    set(url);
    expect(field().value).toBe(url);
    expect(got).toEqual([url]);
    expect(note()).toBe("");
  });

  it("the field and its row have a lowest height, not a fixed one, so large text is not cut", () => {
    render(<TillySheet inline open onClose={noop} />);
    for (const el of [field(), field().parentElement!]) {
      expect(el.style.height).toBe("");
      expect(parseFloat(el.style.minHeight)).toBeGreaterThanOrEqual(38);
    }
  });
});
