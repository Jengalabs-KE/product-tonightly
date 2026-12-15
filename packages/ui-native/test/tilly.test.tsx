// Tilly anywhere, kit parts (UI plan row pui05): the nav bar button and the sheet.
// Each describe block is one "Done when" line of the brief. Colours are read from the rendered styles.
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { ThemeProvider, TillyButton, TillySheet, themeColors, type ThemeName, type TillySheetProps } from "../src/v2";
import { StoryFrame, stories } from "../src/v2/stories";
import { TILLY_MAX_PROMPTS, findWebLink } from "../src/v2/tilly";
import { AA, composite, contrast } from "../src/a11y/contrast";

const THEMES: readonly ThemeName[] = ["light", "dark"];
const PROMPTS = ["Is it good for a group of 6?", "What's near it for after?", "Book for Friday 20:00"];
const CONTEXT = { label: "About Lantern House" };
const OPEN_STATES = ["context", "tray", "typing", "listening", "no-voice"];
const LINK = "https://lanternhouse.example/menu";
const noop = () => undefined;

const story = (id: string) => {
  const found = stories.find((s) => s.id === id);
  if (!found) throw new Error(`no story ${id}`);
  return found;
};

/** A rendered CSS colour ("rgb(…)", "rgba(…)" or hex) as the kit writes it: #RRGGBB or #RRGGBBAA. Null when nothing is painted. */
function hex(css: string | null | undefined): string | null {
  const v = css?.trim();
  if (!v) return null;
  if (v.startsWith("#")) return v.toUpperCase();
  const m = /^rgba?\(([^)]+)\)$/.exec(v);
  if (!m) return null;
  const [r, g, b, a] = m[1]!.split(/[\s,/]+/).filter(Boolean).map(Number);
  const alpha = a ?? 1;
  if (alpha === 0) return null;
  const h = (n: number) => Math.round(n).toString(16).padStart(2, "0");
  return `#${h(r!)}${h(g!)}${h(b!)}${alpha < 1 ? h(alpha * 255) : ""}`.toUpperCase();
}

const styleOf = (el: Element) => (el as HTMLElement).style;

/** Every colour drawn under `root`, without alpha: text, backgrounds, borders and icons. */
function paints(root: Element): Set<string> {
  const out = new Set<string>();
  for (const el of [root, ...root.querySelectorAll("*")]) {
    const s = styleOf(el);
    for (const v of [s?.color, s?.backgroundColor, s?.borderTopColor, s?.borderColor, el.getAttribute("color"), el.getAttribute("fill"), el.getAttribute("stroke")]) {
      const colour = hex(v);
      if (colour) out.add(colour.slice(0, 7));
    }
  }
  return out;
}

/** The solid colour behind an element: the backgrounds from `from` upwards, laid over each other. */
function backdrop(from: Element | null): string {
  const layers: string[] = [];
  for (let p = from; p; p = p.parentElement) {
    const bg = hex(styleOf(p)?.backgroundColor);
    if (!bg) continue;
    layers.push(bg);
    if (bg.length === 7) break;
  }
  let base = "#FFFFFF";
  for (const layer of layers.reverse()) base = layer.length === 7 ? layer : composite(layer, base);
  return base;
}

const sheet = (props: Partial<TillySheetProps> = {}, theme: ThemeName = "light") =>
  render(<ThemeProvider theme={theme}><TillySheet inline open onClose={noop} {...props} /></ThemeProvider>);

/** A screen that owns the text, as an app would: it clears the field after a send. */
function Owner(props: Partial<TillySheetProps>) {
  const [text, setText] = useState(props.value ?? "");
  return (
    <TillySheet inline open onClose={noop} {...props} value={text}
      onChangeText={(t) => { setText(t); props.onChangeText?.(t); }}
      onSend={(t) => { props.onSend?.(t); setText(""); }} />
  );
}

const field = () => screen.getByRole("textbox", { name: "Ask Tilly" }) as HTMLInputElement;
const type = (text: string) => fireEvent.change(field(), { target: { value: text } });
/** One change per letter, as a keyboard does. */
const typeLetters = (text: string, from = "") => {
  for (let i = 1; i <= text.length; i++) type(from + text.slice(0, i));
};

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("button", () => {
  it("is a button named Ask Tilly, at least 44 by 44 points, and a press calls onPress", () => {
    const onPress = vi.fn();
    render(<TillyButton onPress={onPress} />);
    const btn = screen.getByRole("button", { name: "Ask Tilly" });
    expect(parseFloat(btn.style.width)).toBeGreaterThanOrEqual(44);
    expect(parseFloat(btn.style.height)).toBeGreaterThanOrEqual(44);
    fireEvent.click(btn);
    expect(onPress).toHaveBeenCalledTimes(1);
  });
});

describe("accent only on the mark", () => {
  for (const theme of THEMES) {
    const c = themeColors[theme];
    const accents = [c.accent, c["accent-soft"], c["accent-text"]].map((x) => x.toUpperCase());

    it(`${theme}: the button's mark is the sparkle in the accent role, on plain glass`, () => {
      const { container } = render(<ThemeProvider theme={theme}><TillyButton /></ThemeProvider>);
      const btn = screen.getByRole("button", { name: "Ask Tilly" });
      const mark = btn.querySelector("svg")!;
      expect(mark.getAttribute("data-testid")).toBe("phosphor-react-native-sparkle-fill");
      expect(hex(mark.getAttribute("color"))).toBe(c.accent.toUpperCase());
      expect(hex(btn.style.backgroundColor)).toBe(c.glass.toUpperCase());
      expect(accents).not.toContain(hex(btn.style.backgroundColor)!.slice(0, 7));
      // The reader used below does see the accent when it is drawn.
      expect(paints(container).has(c.accent.toUpperCase())).toBe(true);
    });

    it(`${theme}: no part of the sheet (chip, tray, composer, send) uses an accent role`, () => {
      const everything = <ThemeProvider theme={theme}><TillySheet inline open onClose={noop} context={CONTEXT} prompts={PROMPTS} value="Is there parking?" voice="listening" /></ThemeProvider>;
      const renders = [...OPEN_STATES.map((state) => <StoryFrame story={story(`TillySheet-${state}`)} theme={theme} />), everything];
      for (const ui of renders) {
        const { container, unmount } = render(ui);
        const used = paints(container);
        // The neutral and Cobalt roles are there, so the styles were read.
        expect(used.has(c.text.toUpperCase())).toBe(true);
        expect(used.has(c.sheet.toUpperCase())).toBe(true);
        for (const accent of accents) expect(used.has(accent), `accent ${accent} drawn in the sheet`).toBe(false);
        unmount();
      }
      // Send and the listening mic are Cobalt.
      render(everything);
      expect(hex(screen.getByRole("button", { name: "Send" }).style.backgroundColor)).toBe(c.primary.toUpperCase());
      expect(hex(screen.getByRole("button", { name: "Stop listening" }).style.backgroundColor)).toBe(c["primary-soft"].toUpperCase());
    });
  }
});

describe("sheet", () => {
  it("is a dialog named Tilly at the medium detent, and its close button calls onClose", () => {
    const onClose = vi.fn();
    sheet({ onClose });
    const dialog = screen.getByRole("dialog", { name: "Tilly" });
    expect(within(dialog).getByRole("heading", { name: "Tilly" })).toBeTruthy();
    expect(dialog.style.maxHeight).toBe("55%");
    fireEvent.click(within(dialog).getByRole("button", { name: "Close" }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("closed draws nothing", () => {
    const { container } = render(<TillySheet inline open={false} onClose={noop} context={CONTEXT} prompts={PROMPTS} voice="available" />);
    expect(container.innerHTML).toBe("");
    render(<StoryFrame story={story("TillySheet-closed")} theme="light" />);
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(screen.queryByRole("textbox")).toBeNull();
  });

  it("every button in the sheet has a name for screen readers", () => {
    sheet({ context: CONTEXT, prompts: PROMPTS, value: "Hello", voice: "available" });
    const buttons = within(screen.getByRole("dialog")).getAllByRole("button");
    expect(buttons.length).toBe(1 + 1 + 3 + 1 + 1 + 1); // close, chip ×, 3 prompts, photo, mic, send
    for (const b of buttons) expect(b.getAttribute("aria-label")?.trim()).toBeTruthy();
  });

  it("draws the answers a later row passes in as children", () => {
    sheet({ children: <span>Two good fits for six.</span> });
    expect(within(screen.getByRole("dialog")).getByText("Two good fits for six.")).toBeTruthy();
  });
});

describe("context chip", () => {
  it("shows the label, and the × calls onClearContext", () => {
    const onClearContext = vi.fn();
    sheet({ context: CONTEXT, onClearContext });
    expect(within(screen.getByTestId("tilly-context")).getByText("About Lantern House")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Ask about anything instead" }));
    expect(onClearContext).toHaveBeenCalledTimes(1);
  });

  it("with no context no chip is drawn", () => {
    for (const context of [undefined, null, { label: "  " }]) {
      const { unmount } = sheet({ context, onClearContext: noop });
      expect(screen.queryByTestId("tilly-context")).toBeNull();
      expect(screen.queryByRole("button", { name: "Ask about anything instead" })).toBeNull();
      unmount();
    }
  });
});

describe("tray", () => {
  const promptNames = () => within(screen.getByTestId("tilly-tray")).getAllByRole("button").map((b) => b.getAttribute("aria-label"));

  it("with 0 prompts no tray is drawn", () => {
    for (const prompts of [undefined, [], ["", "  "]]) {
      const { unmount } = sheet({ prompts });
      expect(screen.queryByTestId("tilly-tray")).toBeNull();
      expect(screen.queryByRole("group", { name: "Suggestions" })).toBeNull();
      unmount();
    }
  });

  it("with 3 prompts shows all 3, and a tap calls onPrompt with that prompt's text", () => {
    const onPrompt = vi.fn();
    sheet({ prompts: PROMPTS, onPrompt });
    expect(promptNames()).toEqual(PROMPTS);
    fireEvent.click(screen.getByRole("button", { name: "What's near it for after?" }));
    expect(onPrompt).toHaveBeenCalledTimes(1);
    expect(onPrompt).toHaveBeenCalledWith("What's near it for after?");
  });

  it("with 5 prompts shows only the first 3", () => {
    expect(TILLY_MAX_PROMPTS).toBe(3);
    sheet({ prompts: [...PROMPTS, "Is it loud?", "Parking?"] });
    expect(promptNames()).toEqual(PROMPTS);
    expect(screen.queryByText("Is it loud?")).toBeNull();
  });
});

describe("composer", () => {
  it("has the field with its placeholder", () => {
    sheet();
    expect(field().getAttribute("placeholder")).toBe("Ask Tilly…");
  });

  it("typing shows the send button; send calls onSend with the trimmed text", () => {
    const onSend = vi.fn();
    const onChangeText = vi.fn();
    render(<Owner onSend={onSend} onChangeText={onChangeText} />);
    expect(screen.queryByRole("button", { name: "Send" })).toBeNull();
    type("  Table for six at eight?  ");
    expect(onChangeText).toHaveBeenLastCalledWith("  Table for six at eight?  ");
    fireEvent.click(screen.getByRole("button", { name: "Send" }));
    expect(onSend).toHaveBeenCalledTimes(1);
    expect(onSend).toHaveBeenCalledWith("Table for six at eight?");
    // The owner cleared the field, so the send button has gone again.
    expect(field().value).toBe("");
    expect(screen.queryByRole("button", { name: "Send" })).toBeNull();
  });

  it("empty or blank text shows no send button and sends nothing, also from the keyboard", () => {
    const onSend = vi.fn();
    render(<Owner onSend={onSend} />);
    fireEvent.keyDown(field(), { key: "Enter" });
    type("   ");
    expect(screen.queryByRole("button", { name: "Send" })).toBeNull();
    fireEvent.keyDown(field(), { key: "Enter" });
    expect(onSend).not.toHaveBeenCalled();
  });

  it("the keyboard's send key sends the trimmed text", () => {
    const onSend = vi.fn();
    render(<Owner onSend={onSend} />);
    type("Book for Friday ");
    fireEvent.keyDown(field(), { key: "Enter" });
    expect(onSend).toHaveBeenCalledWith("Book for Friday");
  });

  it("with no value prop the field keeps its own text and clears after a send", () => {
    const onSend = vi.fn();
    sheet({ onSend });
    type("Somewhere quiet");
    expect(field().value).toBe("Somewhere quiet");
    fireEvent.click(screen.getByRole("button", { name: "Send" }));
    expect(onSend).toHaveBeenCalledWith("Somewhere quiet");
    expect(field().value).toBe("");
  });
});

describe("link", () => {
  const net = () => {
    const fetchSpy = vi.fn();
    vi.stubGlobal("fetch", fetchSpy);
    const xhrSpy = vi.spyOn(XMLHttpRequest.prototype, "open");
    return () => {
      expect(fetchSpy).not.toHaveBeenCalled();
      expect(xhrSpy).not.toHaveBeenCalled();
    };
  };

  it("a pasted web address calls onPasteLink with it, once, and the kit makes no network call", () => {
    const noNetwork = net();
    const onPasteLink = vi.fn();
    render(<Owner onPasteLink={onPasteLink} />);
    type(LINK);
    expect(onPasteLink).toHaveBeenCalledTimes(1);
    expect(onPasteLink).toHaveBeenCalledWith(LINK);
    // Typing on after the link does not report it again.
    typeLetters(" is this any good", LINK);
    expect(onPasteLink).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole("button", { name: "Send" }));
    expect(onPasteLink).toHaveBeenCalledTimes(1);
    noNetwork();
  });

  it("a link pasted into a sentence is reported without the sentence around it", () => {
    const onPasteLink = vi.fn();
    render(<Owner onPasteLink={onPasteLink} />);
    typeLetters("Is this on? ");
    type(`Is this on? ${LINK}.`);
    expect(onPasteLink).toHaveBeenCalledTimes(1);
    expect(onPasteLink).toHaveBeenCalledWith(LINK);
  });

  it("a typed web address is reported once it is finished: at the space after it", () => {
    const noNetwork = net();
    const onPasteLink = vi.fn();
    render(<Owner onPasteLink={onPasteLink} />);
    typeLetters(LINK);
    expect(onPasteLink).not.toHaveBeenCalled();
    type(`${LINK} `);
    expect(onPasteLink).toHaveBeenCalledTimes(1);
    expect(onPasteLink).toHaveBeenCalledWith(LINK);
    noNetwork();
  });

  it("a typed web address is reported at send, before the text is sent", () => {
    const noNetwork = net();
    const calls: string[] = [];
    render(<Owner onPasteLink={(url) => calls.push(`link ${url}`)} onSend={(t) => calls.push(`send ${t}`)} />);
    typeLetters("http://lanternhouse.example");
    expect(calls).toEqual([]);
    fireEvent.click(screen.getByRole("button", { name: "Send" }));
    expect(calls).toEqual(["link http://lanternhouse.example", "send http://lanternhouse.example"]);
    noNetwork();
  });

  it("the same link pasted again after a send is reported again", () => {
    const onPasteLink = vi.fn();
    render(<Owner onPasteLink={onPasteLink} />);
    type(LINK);
    fireEvent.click(screen.getByRole("button", { name: "Send" }));
    type(LINK);
    expect(onPasteLink).toHaveBeenCalledTimes(2);
  });

  it("plain text does not call onPasteLink", () => {
    const noNetwork = net();
    const onPasteLink = vi.fn();
    render(<Owner onPasteLink={onPasteLink} />);
    for (const text of ["Table for six at 8", "is http the same as https", "https://", "lanternhouse.example/menu", "ftp://files.example/a"]) {
      type(text);
      type(`${text} `);
      fireEvent.click(screen.getByRole("button", { name: "Send" }));
    }
    expect(onPasteLink).not.toHaveBeenCalled();
    noNetwork();
  });

  it("findWebLink reads the first http or https address and nothing else", () => {
    expect(findWebLink(LINK)).toBe(LINK);
    expect(findWebLink(`see ${LINK}, it looks good`)).toBe(LINK);
    expect(findWebLink("HTTPS://Lanternhouse.example")).toBe("HTTPS://Lanternhouse.example");
    expect(findWebLink("https://en.wikipedia.example/wiki/Jazz_(band)")).toBe("https://en.wikipedia.example/wiki/Jazz_(band)");
    expect(findWebLink("(https://lanternhouse.example)")).toBe("https://lanternhouse.example");
    for (const none of ["", "dinner at 8", "https://", "http:// later", "www.lanternhouse.example", "mailto:hi@lanternhouse.example"]) expect(findWebLink(none)).toBeNull();
  });
});

describe("listening", () => {
  it("available shows the mic named Ask by voice, and a tap calls onMic", () => {
    const onMic = vi.fn();
    sheet({ voice: "available", onMic });
    expect(screen.queryByText("Listening… tap to stop")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Ask by voice" }));
    expect(onMic).toHaveBeenCalledTimes(1);
  });

  for (const theme of THEMES) {
    it(`${theme}: shows "Listening… tap to stop" with the mic in the Cobalt selected look, and a tap on the mic calls onMic`, () => {
      const c = themeColors[theme];
      const onMic = vi.fn();
      sheet({ voice: "listening", onMic }, theme);
      const status = screen.getByTestId("tilly-voice-status");
      expect(within(status).getByText("Listening… tap to stop")).toBeTruthy();
      expect(status.getAttribute("aria-live")).toBe("polite");
      const mic = screen.getByTestId("tilly-mic");
      expect(mic).toBe(screen.getByRole("button", { name: "Stop listening" }));
      expect(hex(mic.style.backgroundColor)).toBe(c["primary-soft"].toUpperCase());
      expect(hex(mic.querySelector("svg")!.getAttribute("color"))).toBe(c["primary-text"].toUpperCase());
      for (const bar of screen.getByTestId("tilly-wave").children) expect(hex(styleOf(bar).backgroundColor)).toBe(c.primary.toUpperCase());
      fireEvent.click(mic);
      expect(onMic).toHaveBeenCalledTimes(1);
    });
  }
});

describe("no-voice", () => {
  it("with voice unavailable there is no mic button at all, in the tree or for screen readers", () => {
    for (const props of [{ voice: "unavailable" as const }, {}]) {
      const onMic = vi.fn();
      const { container, unmount } = sheet({ ...props, onMic, context: CONTEXT, prompts: PROMPTS, value: "Hi" });
      expect(screen.queryByTestId("tilly-mic")).toBeNull();
      expect(screen.queryByRole("button", { name: /voice|listen|mic|speak/i })).toBeNull();
      expect(container.querySelector('[data-testid^="phosphor-react-native-microphone"]')).toBeNull();
      expect(container.querySelector('[aria-label*="voice" i], [aria-disabled], [disabled]')).toBeNull();
      expect(screen.queryByText(/listening/i)).toBeNull();
      // The rest of the composer is still there.
      expect(field()).toBeTruthy();
      expect(screen.getByRole("button", { name: "Send a photo or screenshot" })).toBeTruthy();
      unmount();
    }
    render(<StoryFrame story={story("TillySheet-no-voice")} theme="dark" />);
    expect(screen.queryByTestId("tilly-mic")).toBeNull();
  });
});

describe("photo", () => {
  it("the photo button is named for screen readers and calls onPhoto", () => {
    const onPhoto = vi.fn();
    sheet({ onPhoto });
    fireEvent.click(screen.getByRole("button", { name: "Send a photo or screenshot" }));
    expect(onPhoto).toHaveBeenCalledTimes(1);
  });
});

describe("stories", () => {
  it("exist for the button and the six sheet states", () => {
    expect(stories.some((s) => s.id === "TillyButton-default")).toBe(true);
    expect(stories.filter((s) => s.component === "TillySheet").map((s) => s.state)).toEqual(["closed", ...OPEN_STATES]);
  });

  for (const theme of THEMES) {
    it(`each renders in ${theme} with its state`, () => {
      const open = (state: string) => render(<StoryFrame story={story(`TillySheet-${state}`)} theme={theme} />);
      for (const state of OPEN_STATES) {
        const { unmount } = open(state);
        expect(screen.getByRole("dialog", { name: "Tilly" })).toBeTruthy();
        expect(!!screen.queryByTestId("tilly-context")).toBe(state !== "tray");
        expect(!!screen.queryByTestId("tilly-tray")).toBe(state !== "context");
        expect(!!screen.queryByRole("button", { name: "Send" })).toBe(state === "typing");
        expect(!!screen.queryByText("Listening… tap to stop")).toBe(state === "listening");
        expect(!!screen.queryByTestId("tilly-mic")).toBe(state !== "no-voice");
        unmount();
      }
      render(<StoryFrame story={story("TillyButton-default")} theme={theme} />);
      expect(screen.getByRole("button", { name: "Ask Tilly" })).toBeTruthy();
    });
  }
});

describe("contrast", () => {
  for (const theme of THEMES) {
    const c = themeColors[theme];

    it(`${theme}: every text the stories draw is at least 4.5:1 and every icon at least 3:1, on what is behind it`, () => {
      let texts = 0;
      let icons = 0;
      for (const id of ["TillyButton-default", ...OPEN_STATES.map((s) => `TillySheet-${s}`)]) {
        const { container, unmount } = render(<StoryFrame story={story(id)} theme={theme} />);
        for (const el of container.querySelectorAll('[dir="auto"], input')) {
          const fg = hex(styleOf(el).color);
          expect(fg, `${id}: text with no colour`).toBeTruthy();
          const ratio = contrast(fg!, backdrop(el));
          expect(ratio, `${id}: "${el.textContent || (el as HTMLInputElement).value}" ${fg} on ${backdrop(el)} is ${ratio.toFixed(2)}`).toBeGreaterThanOrEqual(AA.text);
          texts++;
        }
        for (const svg of container.querySelectorAll("svg[color]")) {
          const fg = hex(svg.getAttribute("color"))!;
          const ratio = contrast(fg, backdrop(svg.parentElement));
          expect(ratio, `${id}: icon ${svg.getAttribute("data-testid")} ${fg} on ${backdrop(svg.parentElement)} is ${ratio.toFixed(2)}`).toBeGreaterThanOrEqual(AA.ui);
          icons++;
        }
        unmount();
      }
      expect(texts).toBeGreaterThanOrEqual(25);
      expect(icons).toBeGreaterThanOrEqual(15);
    });

    it(`${theme}: the placeholder, the focus ring, the send button and the waveform pass on the sheet`, () => {
      render(<ThemeProvider theme={theme}><TillySheet inline open onClose={noop} value="Hi" voice="listening" /></ThemeProvider>);
      const pill = field().parentElement!;
      const behind = backdrop(pill.parentElement);
      expect(behind).toBe(c.sheet.toUpperCase());
      // Placeholder: text-2 on the field's fill (muted falls under 4.5:1 on the v3 light sheet).
      expect(hex(pill.style.backgroundColor)).toBe(c.fill.toUpperCase());
      expect(contrast(c["text-2"], c.fill, c.sheet)).toBeGreaterThanOrEqual(AA.text);
      // Focus: the field's edge turns Cobalt.
      fireEvent.focus(field());
      expect(hex(pill.style.borderColor)).toBe(c.primary.toUpperCase());
      expect(contrast(c.primary, behind)).toBeGreaterThanOrEqual(AA.ui);
      // Send: a Cobalt circle that stands out from the sheet, with its arrow readable on it.
      const send = screen.getByRole("button", { name: "Send" });
      expect(contrast(hex(send.style.backgroundColor)!, behind)).toBeGreaterThanOrEqual(AA.ui);
      expect(contrast(c["on-primary"], c.primary)).toBeGreaterThanOrEqual(AA.text);
      // Waveform bars.
      for (const bar of screen.getByTestId("tilly-wave").children) expect(contrast(hex(styleOf(bar).backgroundColor)!, behind)).toBeGreaterThanOrEqual(AA.ui);
    });

    it(`${theme}: Tilly's mark passes on the glass button over the page and over a white or dark surface`, () => {
      for (const under of [c.bg, c.surface, c.sheet]) expect(contrast(c.accent, c.glass, under)).toBeGreaterThanOrEqual(AA.ui);
    });
  }
});

describe("kit tokens only", () => {
  it("tilly.tsx types no hex colour, raw palette token, font size or radius number", () => {
    const src = readFileSync(resolve(import.meta.dirname, "../src/v2/tilly.tsx"), "utf8");
    expect(src).not.toMatch(/#[0-9A-Fa-f]{3,8}\b/);
    expect(src).not.toMatch(/tokens\.color\b|rgba?\(/);
    expect(src).not.toMatch(/fontSize|lineHeight|\bpx\b|[0-9]px/);
    expect(src).not.toMatch(/[rR]adius\w*:\s*[0-9]/);
  });
});
