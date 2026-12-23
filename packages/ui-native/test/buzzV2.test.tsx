import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { Linking } from "react-native";
import { BuzzLine, BuzzPill, BuzzSheet, ThemeProvider, goodForBuzzStories, tokens, type BuzzSheetLike, type BuzzTextLike } from "../src/v2";
import { StoryFrame, type Story } from "../src/v2/stories";
import { BUZZ_STATES } from "../src/buzz/states";
import { composite, contrast } from "../src/a11y/contrast";
import { THEMES, colors, forms, pkg, px, read, sameColour } from "./pui04Helpers";

const typed: Story[] = goodForBuzzStories;
const buzzStories = typed.filter((s) => s.component.startsWith("Buzz"));
const state = (id: string) => BUZZ_STATES.find((s) => s.id === id)!;
const STATE_IDS = ["none", "held", "hot", "rising", "selling-fast", "saved"];
const WITH_LABEL = ["hot", "rising", "selling-fast", "saved"];

const tagOf = (pill: HTMLElement) => pill.firstElementChild as HTMLElement;
const tagText = (pill: HTMLElement) => tagOf(pill).lastElementChild as HTMLElement;

let openURL: ReturnType<typeof vi.spyOn>;
beforeEach(() => {
  openURL = vi.spyOn(Linking, "openURL").mockResolvedValue(undefined);
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("stories", () => {
  it("there is a story for every buzz state of each of the three parts, and the pill on a photo", () => {
    expect(BUZZ_STATES.map((s) => s.id)).toEqual(STATE_IDS);
    expect(typed.map((s) => s.id)).toEqual([
      ...STATE_IDS.map((id) => `BuzzPill-${id}`),
      "BuzzPill-on-photo",
      ...STATE_IDS.map((id) => `BuzzLine-${id}`),
      ...STATE_IDS.map((id) => `BuzzSheet-${id}`),
      "GoodFor-none", "GoodFor-one", "GoodFor-several", "GoodFor-groups-sheet", "GoodFor-groups-on", "GoodFor-min", "GoodFor-max",
    ]);
    expect(new Set(typed.map((s) => s.id)).size).toBe(typed.length);
  });

  for (const story of buzzStories) {
    for (const theme of THEMES) {
      it(`${story.id} (${theme})`, () => {
        const { container } = render(<StoryFrame story={story} theme={theme} />);
        expect(container.innerHTML).toMatchSnapshot();
      });
    }
  }

  it("every control in every story has a name", () => {
    for (const story of typed) {
      const { container, unmount } = render(<StoryFrame story={story} theme="light" />);
      for (const el of container.querySelectorAll("[role=button], [role=link], [role=dialog], [role=group]")) {
        expect((el.getAttribute("aria-label") ?? "").trim(), `${story.id}: ${el.outerHTML.slice(0, 80)}`).not.toBe("");
      }
      unmount();
    }
  });
});

describe("nothing without a label", () => {
  it("null and undefined draw an empty tree", () => {
    for (const nothing of [null, undefined]) {
      const { container, unmount } = render(
        <ThemeProvider theme="light">
          <BuzzPill text={nothing} />
          <BuzzPill text={nothing} onPhoto testID="pill" />
          <BuzzLine text={nothing} onOpen={() => undefined} />
          <BuzzSheet sheet={nothing} open inline onClose={() => undefined} ticketHref="https://tickets.example.test/e/1" />
        </ThemeProvider>,
      );
      expect(container.innerHTML).toBe("");
      unmount();
    }
  });

  it("the none and held stories draw no pill, line or dialog", () => {
    for (const id of ["none", "held"]) {
      for (const part of ["BuzzPill", "BuzzLine", "BuzzSheet"]) {
        const story = buzzStories.find((s) => s.id === `${part}-${id}`)!;
        const { container, unmount } = render(<>{story.render()}</>);
        expect(container.innerHTML, story.id).toBe("");
        unmount();
      }
    }
  });

  it("a label with no words draws nothing either (never an empty pill or row)", () => {
    const blank: BuzzTextLike = { icon: "flame", pill: "", line: "", spoken: "" };
    const { container } = render(<><BuzzPill text={blank} /><BuzzLine text={blank} onOpen={() => undefined} /></>);
    expect(container.innerHTML).toBe("");
  });

  it("a closed sheet draws nothing", () => {
    const { container } = render(<BuzzSheet sheet={state("hot").sheet} open={false} onClose={() => undefined} />);
    expect(container.innerHTML).toBe("");
  });
});

describe("pri tone, never Jacaranda", () => {
  for (const theme of THEMES) {
    const c = colors[theme];

    it(`the pill's fill and text are primary-soft and primary-text (${theme})`, () => {
      expect(c["primary-soft"]).toBe(theme === "light" ? "#DFE8FF" : "#1D2747");
      expect(c["primary-text"]).toBe(theme === "light" ? "#1B46D1" : "#93B2FF");
      for (const id of WITH_LABEL) {
        const { unmount } = render(<ThemeProvider theme={theme}><BuzzPill text={state(id).text} testID="pill" /></ThemeProvider>);
        const pill = screen.getByTestId("pill");
        expect(sameColour(tagOf(pill).style.backgroundColor, c["primary-soft"])).toBe(true);
        expect(sameColour(tagText(pill).style.color, c["primary-text"])).toBe(true);
        // The icon is drawn in the same colour.
        expect(forms(c["primary-text"]).some((f) => tagOf(pill).innerHTML.toLowerCase().includes(f))).toBe(true);
        unmount();
      }
    });

    it(`no buzz part uses an accent, error or warning role (${theme})`, () => {
      const all: string[] = [c.accent, c["accent-soft"], c["accent-text"], c.error, c.warning, ...Object.values(tokens.color.status),
        tokens.color.brand.jacaranda, tokens.color.brand["jacaranda-700"], tokens.color.brand["jacaranda-100"], tokens.color.brand["jacaranda-300"]];
      // Success green is a status colour too, but the list above must not ban a colour the theme also uses for a neutral role.
      const neutral: string[] = [c.text, c.bg, c.surface, c.primary, c["primary-soft"], c["primary-text"]];
      const never = all.filter((hex) => !neutral.includes(hex));
      for (const story of buzzStories) {
        const { container, unmount } = render(<StoryFrame story={story} theme={theme} />);
        const html = container.innerHTML.toLowerCase();
        for (const hex of never) for (const f of forms(hex)) expect(html.includes(f), `${story.id} draws ${hex}`).toBe(false);
        unmount();
      }
    });

    it(`on a photo it is the kit's glass tag (${theme})`, () => {
      render(<ThemeProvider theme={theme}><BuzzPill text={state("hot").text} onPhoto testID="pill" /></ThemeProvider>);
      const pill = screen.getByTestId("pill");
      expect(sameColour(tagOf(pill).style.backgroundColor, c["photo-glass"])).toBe(true);
      expect(sameColour(tagText(pill).style.color, c["on-photo"])).toBe(true);
    });
  }

  it("the part file names no accent or status role", () => {
    const code = read(pkg, "src/v2/buzz.tsx").replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
    expect(code).not.toMatch(/accent|tilly|error|warning|success|jacaranda/i);
  });
});

describe("spoken", () => {
  it("the pill's accessible name is text.spoken", () => {
    for (const id of WITH_LABEL) {
      const text = state(id).text!;
      for (const onPhoto of [false, true]) {
        const { unmount } = render(<BuzzPill text={text} onPhoto={onPhoto} testID="pill" />);
        const pill = screen.getByTestId("pill");
        expect(pill.getAttribute("aria-label")).toBe(text.spoken);
        // The short words are what the eye sees.
        expect(pill.textContent).toBe(text.pill);
        unmount();
      }
    }
  });

  it("the line is a button named with the spoken sentence and where it leads", () => {
    for (const id of WITH_LABEL) {
      const text = state(id).text!;
      const { unmount } = render(<BuzzLine text={text} onOpen={() => undefined} />);
      const line = screen.getByRole("button", { name: `${text.spoken} Where this buzz comes from` });
      expect(line.textContent).toBe(text.line);
      unmount();
    }
  });
});

describe("line opens", () => {
  it("a tap on the line calls onOpen once", () => {
    const onOpen = vi.fn();
    render(<BuzzLine text={state("rising").text} onOpen={onOpen} />);
    fireEvent.click(screen.getByRole("button", { name: /up from last week\. Where this buzz comes from$/ }));
    expect(onOpen).toHaveBeenCalledTimes(1);
  });
});

describe("sheet", () => {
  for (const id of ["hot", "selling-fast", "saved"]) {
    it(`${id}: the detail line, one line per family, each link with its source and time, the footer, and Done`, () => {
      const st = state(id);
      const sheet = st.sheet!;
      const onClose = vi.fn();
      render(<BuzzSheet sheet={sheet} open inline onClose={onClose} ticketHref={st.ticketHref} />);
      const dialog = screen.getByRole("dialog", { name: "Where this buzz comes from" });
      expect(within(dialog).getByText(sheet.text.line)).toBeTruthy();
      expect(within(dialog).getByLabelText(sheet.text.spoken).textContent).toBe(sheet.text.pill);
      // One line per family.
      const rows = within(dialog).queryAllByRole("listitem");
      expect(rows).toHaveLength(sheet.families.length);
      sheet.families.forEach((f, i) => expect(within(rows[i]!).getByText(f.text)).toBeTruthy());
      // Each link, under its family, with its source and time; a tap opens it in the browser.
      const links = within(dialog).queryAllByRole("link");
      expect(links).toHaveLength(sheet.links.length);
      sheet.links.forEach((l, i) => {
        const row = rows[sheet.families.findIndex((f) => f.family === l.family)]!;
        expect(row.contains(links[i]!)).toBe(true);
        expect(within(row).getByText(`${l.source} · ${l.when}`)).toBeTruthy();
        expect(links[i]!.getAttribute("aria-label")).toBe(`Open source: ${l.source}, ${l.when}`);
        expect(links[i]!.textContent).toBe("Open source");
        fireEvent.click(links[i]!);
        expect(openURL).toHaveBeenLastCalledWith(l.url);
      });
      expect(openURL).toHaveBeenCalledTimes(sheet.links.length);
      expect(within(dialog).getByText(sheet.footer)).toBeTruthy();
      // The ticket line and its button only for Selling fast.
      const tickets = within(dialog).queryByRole("button", { name: "Get tickets" });
      if (sheet.ticketLine) {
        expect(within(dialog).getByText(sheet.ticketLine)).toBeTruthy();
        fireEvent.click(tickets!);
        expect(openURL).toHaveBeenLastCalledWith(st.ticketHref);
      } else {
        expect(tickets).toBeNull();
      }
      fireEvent.click(within(dialog).getByRole("button", { name: "Done" }));
      expect(onClose).toHaveBeenCalledTimes(1);
    });
  }

  it("Get tickets shows only with a ticket line and a ticketHref", () => {
    const tickets = () => screen.queryByRole("button", { name: "Get tickets" });
    // A ticket line but no link.
    let r = render(<BuzzSheet sheet={state("selling-fast").sheet} open inline onClose={() => undefined} />);
    expect(screen.getByText(state("selling-fast").sheet!.ticketLine!)).toBeTruthy();
    expect(tickets()).toBeNull();
    r.unmount();
    // A link but no ticket line.
    r = render(<BuzzSheet sheet={state("hot").sheet} open inline onClose={() => undefined} ticketHref="https://tickets.example.test/e/1" />);
    expect(tickets()).toBeNull();
    r.unmount();
    render(<BuzzSheet sheet={state("selling-fast").sheet} open inline onClose={() => undefined} ticketHref="https://tickets.example.test/e/1" />);
    expect(tickets()).toBeTruthy();
  });

  it("with source rows it opens tall, so Done and the footer are not below the fold; with none it stays half height", () => {
    const sheet = state("hot").sheet!;
    const r = render(<BuzzSheet sheet={sheet} open inline onClose={() => undefined} />);
    expect(screen.getByRole("dialog").style.maxHeight).toBe("94%");
    r.unmount();
    render(<BuzzSheet sheet={{ ...sheet, families: [], links: [] }} open inline onClose={() => undefined} />);
    expect(screen.getByRole("dialog").style.maxHeight).toBe("55%");
  });

  it("two links from one source are told apart: by their time, and by a number when the time is the same too", () => {
    const link = (url: string, when: string) => ({ family: "press", source: "City guide", url, when });
    const sheet: BuzzSheetLike = { ...state("hot").sheet!, links: [link("https://g.example/a", "3 hours ago"), link("https://g.example/b", "today"), link("https://g.example/c", "today"), link("javascript:alert(1)", "3 hours ago")] };
    render(<BuzzSheet sheet={sheet} open inline onClose={() => undefined} />);
    expect(screen.getAllByRole("link").map((l) => l.getAttribute("aria-label"))).toEqual([
      "Open source: City guide, 3 hours ago",
      "Open source: City guide, today, link 1",
      "Open source: City guide, today, link 2",
    ]);
  });

  it("the close button closes it too; a link whose family has no line is still shown", () => {
    const onClose = vi.fn();
    const sheet: BuzzSheetLike = { ...state("saved").sheet!, links: [{ family: "press", source: "City guide (test)", url: "https://cityguide.example/best", when: "3 hours ago" }] };
    render(<BuzzSheet sheet={sheet} open inline onClose={onClose} />);
    expect(screen.getByRole("link", { name: "Open source: City guide (test), 3 hours ago" })).toBeTruthy();
    fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Close" }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("a link that fails to open never breaks the tap", async () => {
    openURL.mockRejectedValue(new Error("no browser"));
    render(<BuzzSheet sheet={state("hot").sheet} open inline onClose={() => undefined} />);
    expect(() => fireEvent.click(screen.getByRole("link"))).not.toThrow();
    await Promise.resolve();
  });
});

describe("safe links", () => {
  const BAD = ["javascript:alert(1)", " JaVaScRiPt:alert(1)", "java\tscript:alert(1)", "data:text/html,<script>alert(1)</script>", "tel:+254700000000", "mailto:a@example.test",
    "//evil.example/x", "/best", "cityguide.example/best", "https://", "https://city guide.example", "ftp://files.example/x", "", "intent://scan/#Intent;scheme=zxing;end"];

  it("only http and https links are drawn; anything else draws no link and opens nothing; nothing is fetched", () => {
    const fetchSpy = vi.fn();
    vi.stubGlobal("fetch", fetchSpy);
    const base = state("hot").sheet!;
    const sheet: BuzzSheetLike = {
      ...base,
      links: [
        ...BAD.map((url, i) => ({ family: "press", source: `Bad ${i}`, url, when: "today" })),
        { family: "press", source: "Good http", url: "http://cityguide.example/a", when: "today" },
        { family: "plansy", source: "Good https", url: "https://cityguide.example/b", when: "today" },
      ],
    };
    const { container } = render(<BuzzSheet sheet={sheet} open inline onClose={() => undefined} ticketHref="javascript:alert(1)" />);
    expect(screen.getAllByRole("link").map((l) => l.getAttribute("aria-label"))).toEqual(["Open source: Good http, today", "Open source: Good https, today"]);
    // The source is still credited by name, with no link.
    for (let i = 0; i < BAD.length; i++) expect(screen.getByText(`Bad ${i} · today`)).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Get tickets" })).toBeNull();
    expect(container.innerHTML).not.toMatch(/javascript:|data:text|tel:/i);
    expect(openURL).not.toHaveBeenCalled();
    for (const link of screen.getAllByRole("link")) fireEvent.click(link);
    expect(openURL.mock.calls.map((call: unknown[]) => call[0])).toEqual(["http://cityguide.example/a", "https://cityguide.example/b"]);
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("a hidden character anywhere inside makes it no link; a capital HTTPS is still one", () => {
    const hidden = [0x01, 0x7f, 0x80, 0x85, 0x9f, 0xad, 0x200b, 0x200e, 0x202e, 0x2060, 0x2066];
    const sheet = state("selling-fast").sheet!;
    for (const code of hidden) {
      const ch = String.fromCharCode(code);
      for (const url of [`https://${ch}x.example`, `https://x.example/a${ch}b`, `${ch}https://x.example`]) {
        const { unmount } = render(<BuzzSheet sheet={sheet} open inline onClose={() => undefined} ticketHref={url} />);
        expect(screen.queryByRole("button", { name: "Get tickets" }), `U+${code.toString(16)} in ${JSON.stringify(url)}`).toBeNull();
        unmount();
      }
    }
    render(<BuzzSheet sheet={sheet} open inline onClose={() => undefined} ticketHref="HTTPS://tickets.example.test/e/1" />);
    expect(screen.getByRole("button", { name: "Get tickets" })).toBeTruthy();
  });

  it("a ticket link that is not a web link draws no Get tickets", () => {
    for (const href of BAD) {
      const { unmount } = render(<BuzzSheet sheet={state("selling-fast").sheet} open inline onClose={() => undefined} ticketHref={href} />);
      expect(screen.queryByRole("button", { name: "Get tickets" }), href).toBeNull();
      expect(screen.queryByRole("link"), href).toBeNull();
      unmount();
    }
    expect(openURL).not.toHaveBeenCalled();
  });

  it("the kit makes no network call and draws no post text or image, in any story", () => {
    const fetchSpy = vi.fn();
    vi.stubGlobal("fetch", fetchSpy);
    for (const story of buzzStories) {
      const { container, unmount } = render(<StoryFrame story={story} theme="light" />);
      expect(container.querySelector("img, picture, video, iframe, [style*='url(']"), story.id).toBeNull();
      unmount();
    }
    expect(fetchSpy).not.toHaveBeenCalled();
    expect(openURL).not.toHaveBeenCalled();
    expect(read(pkg, "src/v2/buzz.tsx")).not.toMatch(/\bfetch\(|XMLHttpRequest|sendBeacon|<Image|import\(/);
  });
});

describe("tap size", () => {
  it("the buzz line and every link are at least 44 by 44", () => {
    const st = state("selling-fast");
    const hot = render(<><BuzzLine text={state("hot").text} onOpen={() => undefined} /><BuzzSheet sheet={state("hot").sheet} open inline onClose={() => undefined} /></>);
    const line = screen.getByRole("button", { name: /Where this buzz comes from$/ });
    expect(px(line.style.minHeight)).toBeGreaterThanOrEqual(44);
    expect(px(line.style.minWidth)).toBeGreaterThanOrEqual(44);
    const links = screen.getAllByRole("link");
    expect(links.length).toBeGreaterThan(0);
    for (const link of links) {
      expect(px(link.style.minHeight)).toBeGreaterThanOrEqual(44);
      expect(px(link.style.minWidth)).toBeGreaterThanOrEqual(44);
    }
    expect(px(screen.getByRole("button", { name: "Done" }).style.minHeight)).toBeGreaterThanOrEqual(44);
    hot.unmount();
    render(<BuzzSheet sheet={st.sheet} open inline onClose={() => undefined} ticketHref={st.ticketHref} />);
    expect(px(screen.getByRole("button", { name: "Get tickets" }).style.minHeight)).toBeGreaterThanOrEqual(44);
  });
});

describe("contrast", () => {
  for (const theme of THEMES) {
    it(`every text pair the buzz parts use is at least 4.5:1 (${theme})`, () => {
      const c = colors[theme];
      // A grouped sheet: the page colour in light, the sheet grey in dark (structure.tsx).
      const sheetBg = theme === "light" ? c.bg : c.sheet;
      const pairs: [string, number][] = [
        ["pill: primary-text on primary-soft", contrast(c["primary-text"], c["primary-soft"])],
        ["line on the page", contrast(c["text-muted"], c.bg)],
        ["line on a card", contrast(c["text-muted"], c.surface)],
        ["sheet: detail line", contrast(c["text-2"], sheetBg)],
        ["sheet: ticket line", contrast(c.text, sheetBg)],
        ["sheet: family line", contrast(c.text, c["sheet-row"])],
        ["sheet: source and time", contrast(c["text-muted"], c["sheet-row"])],
        ["sheet: Open source", contrast(c["primary-text"], c["sheet-row"])],
        ["sheet: footer", contrast(c["text-muted"], sheetBg)],
        ["sheet: Done", contrast(c["on-secondary"], c.secondary)],
        ["sheet: Get tickets", contrast(c["on-primary"], c.primary)],
        // On a photo: white on the kit's glass, over a dark picture (the story's stand-in).
        ["pill on a photo", contrast(c["on-photo"], c["photo-glass"], tokens.color.neutral["grey-800"])],
      ];
      for (const [name, ratio] of pairs) expect(ratio, name).toBeGreaterThanOrEqual(4.5);
    });

    it(`the pill's words read on the lightest photo, pure white (${theme})`, () => {
      const c = colors[theme];
      render(<ThemeProvider theme={theme}><BuzzPill text={state("hot").text} onPhoto testID="pill" /></ThemeProvider>);
      const pill = screen.getByTestId("pill");
      // Two layers of the kit's glass: the backing the pill draws, then the glass tag on it.
      expect(sameColour(pill.style.backgroundColor, c["photo-glass"])).toBe(true);
      expect(sameColour(tagOf(pill).style.backgroundColor, c["photo-glass"])).toBe(true);
      expect(contrast(c["on-photo"], c["photo-glass"], composite(c["photo-glass"], "#FFFFFF"))).toBeGreaterThanOrEqual(4.5);
    });

    it(`the pill off a photo draws no backing (${theme})`, () => {
      render(<ThemeProvider theme={theme}><BuzzPill text={state("hot").text} testID="pill" /></ThemeProvider>);
      expect(screen.getByTestId("pill").style.backgroundColor).toBe("");
    });

    it(`the sheet draws with those colours (${theme})`, () => {
      const c = colors[theme];
      render(<ThemeProvider theme={theme}><BuzzLine text={state("hot").text} onOpen={() => undefined} /><BuzzSheet sheet={state("hot").sheet} open inline onClose={() => undefined} /></ThemeProvider>);
      const dialog = screen.getByRole("dialog");
      expect(sameColour(dialog.style.backgroundColor, theme === "light" ? c.bg : c.sheet)).toBe(true);
      expect(sameColour((screen.getByRole("list") as HTMLElement).style.backgroundColor, c["sheet-row"])).toBe(true);
      const colourOf = (text: string) => (within(dialog).getByText(text) as HTMLElement).style.color;
      const sheet = state("hot").sheet!;
      expect(sameColour(colourOf(sheet.text.line), c["text-2"])).toBe(true);
      expect(sameColour(colourOf(sheet.families[0]!.text), c.text)).toBe(true);
      expect(sameColour(colourOf(`${sheet.links[0]!.source} · ${sheet.links[0]!.when}`), c["text-muted"])).toBe(true);
      expect(sameColour(colourOf("Open source"), c["primary-text"])).toBe(true);
      expect(sameColour(colourOf(sheet.footer), c["text-muted"])).toBe(true);
      const line = screen.getByRole("button", { name: /Where this buzz comes from$/ });
      expect(sameColour((within(line).getByText(state("hot").text!.line) as HTMLElement).style.color, c["text-muted"])).toBe(true);
    });
  }
});
