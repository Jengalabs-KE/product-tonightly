import { afterEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { BuzzLine, BuzzPill, BuzzSheet, ThemeProvider, goodForBuzzStories, type BuzzSheetLike, type BuzzTextLike } from "../src/v2";
import { StoryFrame, type Story } from "../src/v2/stories";
import { BUZZ_STATES } from "../src/buzz/states";
import { composite, contrast } from "../src/a11y/contrast";
import { THEMES, allRules, blockRules, decl, pkg, px, read, role, roleOf } from "./pui04Helpers";

const typed: Story[] = goodForBuzzStories;
const buzzStories = typed.filter((s) => s.component.startsWith("Buzz"));
const state = (id: string) => BUZZ_STATES.find((s) => s.id === id)!;
const STATE_IDS = ["none", "held", "hot", "rising", "selling-fast", "saved"];
const WITH_LABEL = ["hot", "rising", "selling-fast", "saved"];

/** What a screen reader gets from an element: its text without the parts hidden from it. */
function heard(el: Element): string {
  const copy = el.cloneNode(true) as Element;
  for (const hidden of copy.querySelectorAll('[aria-hidden="true"]')) hidden.remove();
  return copy.textContent ?? "";
}

/** The stylesheet rules whose last part names only classes this element has (so the rule can style it). */
function rulesFor(el: Element) {
  const own = new Set(el.classList);
  return allRules.filter((r) => r.selectors.some((s) => {
    const last = s.split(/[\s>+~]+/).pop()!.replace(/\[[^\]]*\]/g, "").replace(/::?[a-z-]+(\([^)]*\))?/g, "");
    const classes = (last.match(/\.[\w-]+/g) ?? []).map((cls) => cls.slice(1));
    return classes.length > 0 && classes.every((cls) => own.has(cls));
  }));
}

afterEach(() => vi.unstubAllGlobals());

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
      for (const el of container.querySelectorAll("button, a[href], [role=dialog], [role=group]")) {
        const name = (el.getAttribute("aria-label") ?? el.textContent ?? "").trim();
        expect(name, `${story.id}: ${el.outerHTML.slice(0, 80)}`).not.toBe("");
      }
      for (const svg of container.querySelectorAll("svg")) expect(svg.closest('[aria-hidden="true"]')).toBeTruthy();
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
      expect(container.firstElementChild!.innerHTML).toBe("");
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
  const tagRule = decl(".tag.new", allRules);

  for (const theme of THEMES) {
    it(`the pill's fill and text are primary-soft and primary-text (${theme})`, () => {
      for (const id of WITH_LABEL) {
        const { unmount } = render(<ThemeProvider theme={theme}><BuzzPill text={state(id).text} testID="pill" /></ThemeProvider>);
        const tag = screen.getByTestId("pill").querySelector(".tag")!;
        // The kit's tag in its pri tone (the look of Tag "new" and "live").
        expect(tag.className).toBe("tag new");
        unmount();
      }
      expect(tagRule.background).toBe("var(--primary-soft)");
      expect(tagRule.color).toBe("var(--primary-text)");
      expect(role(theme, "primary-soft")).toBe(theme === "light" ? "#DFE8FF" : "#1D2747");
      expect(role(theme, "primary-text")).toBe(theme === "light" ? "#1B46D1" : "#93B2FF");
    });

    it(`no buzz part uses an accent, error or warning role (${theme})`, () => {
      for (const story of buzzStories) {
        const { container, unmount } = render(<StoryFrame story={story} theme={theme} />);
        // Every element a buzz part draws (inside the theme root): no rule that styles it reaches for those roles.
        for (const el of container.querySelectorAll(".p2 [class]")) {
          expect([...el.classList].filter((cls) => /^(tilly|accent|er|wn|error|warning)$/.test(cls)), story.id).toEqual([]);
          for (const r of rulesFor(el)) {
            expect(JSON.stringify(r.decl), `${story.id} ${r.selectors.join(", ")}`).not.toMatch(/--(accent|on-accent|error|warning|color-status|color-brand-(jacaranda|flare))/);
          }
        }
        expect(container.querySelector("[style*=accent], [style*=error], [style*=warning], [style*=status]")).toBeNull();
        unmount();
      }
    });
  }

  it("the new buzz rules and the part file name no accent or status role", () => {
    for (const r of blockRules.filter((x) => x.selectors.some((s) => s.includes(".bz-")))) {
      expect(JSON.stringify(r.decl)).not.toMatch(/accent|error|warning|success|status|jacaranda/);
    }
    const code = read(pkg, "src/v2/buzz.tsx").replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
    expect(code).not.toMatch(/accent|tilly|error|warning|jacaranda/i);
  });

  it("on a photo it is the kit's glass tag", () => {
    render(<BuzzPill text={state("hot").text} onPhoto testID="pill" />);
    expect(screen.getByTestId("pill").querySelector(".tag")!.className).toBe("tag glass");
    const story = buzzStories.find((s) => s.id === "BuzzPill-on-photo")!;
    const { container } = render(<>{story.render()}</>);
    expect(container.querySelector(".tag")!.className).toBe("tag glass");
  });
});

describe("spoken", () => {
  it("the pill's accessible name is text.spoken", () => {
    for (const id of WITH_LABEL) {
      const text = state(id).text!;
      for (const onPhoto of [false, true]) {
        const { unmount } = render(<BuzzPill text={text} onPhoto={onPhoto} testID="pill" />);
        const pill = screen.getByTestId("pill");
        expect(heard(pill)).toBe(text.spoken);
        // The short words are what the eye sees.
        expect(pill.querySelector('[aria-hidden="true"]')!.textContent).toBe(text.pill);
        expect(pill.getAttribute("data-buzz")).toBe(text.icon);
        unmount();
      }
    }
  });

  it("the line is a button named with the spoken sentence and where it leads", () => {
    for (const id of WITH_LABEL) {
      const text = state(id).text!;
      const { unmount } = render(<BuzzLine text={text} onOpen={() => undefined} />);
      const line = screen.getByRole("button", { name: `${text.spoken} Where this buzz comes from` });
      expect(line.tagName).toBe("BUTTON");
      expect(line.textContent).toBe(text.line);
      expect(line.getAttribute("aria-haspopup")).toBe("dialog");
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
      expect(heard(dialog.querySelector(".bz-pill")!)).toBe(sheet.text.spoken);
      // One line per family.
      expect([...dialog.querySelectorAll(".bz-fam > p")].map((p) => p.textContent)).toEqual(sheet.families.map((f) => f.text));
      // Each link, under its family, with its source and time.
      const links = within(dialog).queryAllByRole("link", { name: /^Open source/ });
      expect(links).toHaveLength(sheet.links.length);
      sheet.links.forEach((l, i) => {
        const row = links[i]!.closest(".bz-src")!;
        expect(row.firstElementChild!.textContent).toBe(`${l.source} · ${l.when}`);
        expect(row.closest(".bz-fam")!.getAttribute("data-family")).toBe(l.family);
        expect(links[i]!.getAttribute("href")).toBe(l.url);
        expect(links[i]!.getAttribute("target")).toBe("_blank");
        expect(links[i]!.getAttribute("rel")).toContain("noopener");
        expect(links[i]!.textContent).toBe(`Open source: ${l.source}, ${l.when} (opens in a new tab)`);
      });
      expect(within(dialog).getByText(sheet.footer)).toBeTruthy();
      // The ticket line and its button only for Selling fast.
      const tickets = within(dialog).queryByRole("link", { name: /^Get tickets/ });
      if (sheet.ticketLine) {
        expect(within(dialog).getByText(sheet.ticketLine)).toBeTruthy();
        expect(tickets!.getAttribute("href")).toBe(st.ticketHref);
        expect(tickets!.getAttribute("target")).toBe("_blank");
      } else {
        expect(tickets).toBeNull();
      }
      fireEvent.click(within(dialog).getByRole("button", { name: "Done" }));
      expect(onClose).toHaveBeenCalledTimes(1);
    });
  }

  it("Get tickets shows only with a ticket line and a ticketHref", () => {
    const tickets = () => screen.queryByRole("link", { name: /^Get tickets/ });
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
    expect(screen.getByRole("dialog").classList.contains("large")).toBe(true);
    r.unmount();
    render(<BuzzSheet sheet={{ ...sheet, families: [], links: [] }} open inline onClose={() => undefined} />);
    expect(screen.getByRole("dialog").classList.contains("medium")).toBe(true);
  });

  it("two links from one source are told apart: by their time, and by a number when the time is the same too", () => {
    const link = (url: string, when: string) => ({ family: "press", source: "City guide", url, when });
    const sheet: BuzzSheetLike = { ...state("hot").sheet!, links: [link("https://g.example/a", "3 hours ago"), link("https://g.example/b", "today"), link("https://g.example/c", "today"), link("javascript:alert(1)", "3 hours ago")] };
    const { container } = render(<BuzzSheet sheet={sheet} open inline onClose={() => undefined} />);
    expect([...container.querySelectorAll("a.bz-link")].map((a) => a.textContent)).toEqual([
      "Open source: City guide, 3 hours ago (opens in a new tab)",
      "Open source: City guide, today, link 1 (opens in a new tab)",
      "Open source: City guide, today, link 2 (opens in a new tab)",
    ]);
  });

  it("the close button and Esc close it too; a link whose family has no line is still shown", () => {
    const onClose = vi.fn();
    const sheet: BuzzSheetLike = { ...state("saved").sheet!, links: [{ family: "press", source: "City guide (test)", url: "https://cityguide.example/best", when: "3 hours ago" }] };
    render(<BuzzSheet sheet={sheet} open onClose={onClose} />);
    expect(screen.getByRole("link", { name: /^Open source: City guide \(test\)/ })).toBeTruthy();
    fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Close" }));
    fireEvent.keyDown(document, { key: "Escape" });
    expect(onClose).toHaveBeenCalledTimes(2);
  });
});

describe("safe links", () => {
  const BAD = ["javascript:alert(1)", " JaVaScRiPt:alert(1)", "java\tscript:alert(1)", "data:text/html,<script>alert(1)</script>", "tel:+254700000000", "mailto:a@example.test",
    "//evil.example/x", "/best", "cityguide.example/best", "https://", "https://city guide.example", "ftp://files.example/x", "", "intent://scan/#Intent;scheme=zxing;end"];

  it("only http and https links are drawn; anything else draws no link and opens nothing; nothing is fetched", () => {
    const fetchSpy = vi.fn();
    const openSpy = vi.fn();
    vi.stubGlobal("fetch", fetchSpy);
    vi.stubGlobal("open", openSpy);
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
    const hrefs = [...container.querySelectorAll("a")].map((a) => a.getAttribute("href"));
    expect(hrefs).toEqual(["http://cityguide.example/a", "https://cityguide.example/b"]);
    // The source is still credited by name, with no link.
    for (let i = 0; i < BAD.length; i++) expect(screen.getByText(`Bad ${i} · today`)).toBeTruthy();
    expect(container.querySelectorAll(".bz-src")).toHaveLength(BAD.length + 2);
    expect(container.innerHTML).not.toMatch(/javascript:|data:text|tel:/i);
    expect(fetchSpy).not.toHaveBeenCalled();
    expect(openSpy).not.toHaveBeenCalled();
  });

  it("a hidden character anywhere inside makes it no link; a capital HTTPS is still one", () => {
    const hidden = [0x01, 0x7f, 0x80, 0x85, 0x9f, 0xad, 0x200b, 0x200e, 0x202e, 0x2060, 0x2066];
    const sheet = state("selling-fast").sheet!;
    for (const code of hidden) {
      const ch = String.fromCharCode(code);
      for (const url of [`https://${ch}x.example`, `https://x.example/a${ch}b`, `${ch}https://x.example`]) {
        const { container, unmount } = render(<BuzzSheet sheet={sheet} open inline onClose={() => undefined} ticketHref={url} />);
        expect(container.querySelector("a.bz-ticket"), `U+${code.toString(16)} in ${JSON.stringify(url)}`).toBeNull();
        unmount();
      }
    }
    const { container } = render(<BuzzSheet sheet={sheet} open inline onClose={() => undefined} ticketHref="HTTPS://tickets.example.test/e/1" />);
    expect(container.querySelector("a.bz-ticket")).toBeTruthy();
  });

  it("a ticket link that is not a web link draws no Get tickets", () => {
    for (const href of BAD) {
      const { container, unmount } = render(<BuzzSheet sheet={state("selling-fast").sheet} open inline onClose={() => undefined} ticketHref={href} />);
      expect(container.querySelector("a"), href).toBeNull();
      unmount();
    }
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
    expect(read(pkg, "src/v2/buzz.tsx")).not.toMatch(/\bfetch\(|XMLHttpRequest|sendBeacon|<img|import\(/);
  });
});

describe("tap size", () => {
  it("the buzz line and every link are at least 44 by 44", () => {
    for (const cls of [".bz-line", ".bz-link"]) {
      expect(px(decl(cls)["min-width"]), `${cls} width`).toBeGreaterThanOrEqual(44);
      expect(px(decl(cls)["min-height"]), `${cls} height`).toBeGreaterThanOrEqual(44);
    }
    const st = state("selling-fast");
    const hot = render(<><BuzzLine text={state("hot").text} onOpen={() => undefined} /><BuzzSheet sheet={state("hot").sheet} open inline onClose={() => undefined} /></>);
    expect(screen.getByRole("button", { name: /Where this buzz comes from$/ }).classList.contains("bz-line")).toBe(true);
    for (const a of screen.getAllByRole("link")) expect(a.classList.contains("bz-link")).toBe(true);
    // Done is the kit's button, never under 44 high.
    expect(screen.getByRole("button", { name: "Done" }).className).toBe("btn tinted full");
    hot.unmount();
    // Get tickets is drawn as the kit's small button, whose tap height stays 44.
    render(<BuzzSheet sheet={st.sheet} open inline onClose={() => undefined} ticketHref={st.ticketHref} />);
    expect(screen.getByRole("link", { name: /^Get tickets/ }).className).toBe("btn sm bz-ticket");
    expect(px(decl(".btn", allRules)["min-height"])).toBeGreaterThanOrEqual(44);
    expect(decl(".btn.sm", allRules)["min-height"]).toBeUndefined();
  });
});

describe("contrast", () => {
  for (const theme of THEMES) {
    it(`every text pair the buzz parts use is at least 4.5:1 (${theme})`, () => {
      const c = (fg: string, bg: string, base?: string) => contrast(role(theme, fg), role(theme, bg), base ? role(theme, base) : undefined);
      const pairs: [string, number][] = [
        ["pill: primary-text on primary-soft", c("primary-text", "primary-soft")],
        ["line on the page", c(roleOf(decl(".bz-line").color), "bg")],
        ["line on a card", c(roleOf(decl(".bz-line").color), "surface")],
        ["sheet: detail line", c("text-2", "grouped-sheet")],
        ["sheet: ticket line", c("text", "grouped-sheet")],
        ["sheet: family line", c("text", "sheet-row")],
        ["sheet: source and time", c("text-muted", "sheet-row")],
        ["sheet: Open source", c(roleOf(decl(".bz-link").color), "sheet-row")],
        ["sheet: footer", c("text-muted", "grouped-sheet")],
        ["sheet: Done", c("on-secondary", "secondary")],
        ["sheet: Get tickets", c("on-primary", "primary")],
        // On a photo: white on the kit's glass, over a dark picture (the story's stand-in).
        ["pill on a photo", contrast(role(theme, "on-photo"), role(theme, "photo-glass"), "#2A2C32")],
      ];
      for (const [name, ratio] of pairs) expect(ratio, name).toBeGreaterThanOrEqual(4.5);
    });

    it(`the pill's words read on the lightest photo, pure white (${theme})`, () => {
      render(<ThemeProvider theme={theme}><BuzzPill text={state("hot").text} onPhoto testID="pill" /></ThemeProvider>);
      const pill = screen.getByTestId("pill");
      // Two layers of the kit's glass: the backing the pill draws, then the glass tag on it.
      expect(pill.querySelector(".bz-vis")!.getAttribute("style")).toContain("background: var(--photo-glass)");
      expect(decl(".tag.glass", allRules).background).toBe("var(--photo-glass)");
      const glass = role(theme, "photo-glass");
      expect(contrast(role(theme, "on-photo"), glass, composite(glass, "#FFFFFF"))).toBeGreaterThanOrEqual(4.5);
    });
  }

  it("the pill off a photo draws no backing", () => {
    render(<BuzzPill text={state("hot").text} testID="pill" />);
    expect(screen.getByTestId("pill").querySelector(".bz-vis")!.getAttribute("style")).toBeNull();
  });
});
