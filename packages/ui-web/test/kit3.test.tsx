// Kit v3 parts (prototype v3, plan/19 P4 step 1): behaviour, accessibility, contrast in light and dark, and parity
// with the phone kit. jsdom does no layout, so sizes are read from the kit stylesheet's rules.
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import {
  ART_NAMES, ART_SVG, ART_USE, Art, ArtCard, ArtEmptyState, Check, Dock, ICON_TILE, IconTile, ListGroup, ListRow, MatchScore, NavBar, Radio, Reason,
  Avatar, ThemeProvider, initials, kitV3, passesAA, tokens,
} from "../src/v2";
import { contrast } from "../src/a11y/contrast";
import { allRules, decl, native, pkg, px, read } from "./pui04Helpers";

const THEMES = ["light", "dark"] as const;
const noop = () => {};
const inKit = (ui: React.ReactNode, theme: "light" | "dark" = "light") => render(<ThemeProvider theme={theme}>{ui}</ThemeProvider>);

describe("art set", () => {
  it("has the 13 files of prototype v3, each with a use", () => {
    expect(ART_NAMES).toHaveLength(13);
    for (const n of ART_NAMES) expect(ART_USE[n], n).toBeTruthy();
  });

  it("is the same set in both kits", () => {
    expect(read(pkg, "src/v2/art.ts")).toBe(read(native, "src/v2/art.ts"));
    expect(read(pkg, "src/v2/kitV3.ts")).toBe(read(native, "src/v2/kitV3.ts"));
  });

  it("art standing in for a photo says so; decorative art is hidden", () => {
    const { container } = inKit(<><Art name="rooftop" height={148} /><Art name="cover-jacaranda" height={100} label={null} /></>);
    expect(screen.getByRole("img", { name: "Stand-in art" })).toBeTruthy();
    const imgs = container.querySelectorAll("img");
    expect(imgs).toHaveLength(2);
    expect(imgs[1]!.getAttribute("aria-hidden")).toBe("true");
    expect(imgs[0]!.getAttribute("src")!.startsWith("data:image/svg+xml")).toBe(true);
    expect(decodeURIComponent(imgs[0]!.getAttribute("src")!.split(",")[1]!)).toBe(ART_SVG.rooftop);
  });
});

describe("match score and reason", () => {
  it("rounds and clamps the score and speaks it", () => {
    inKit(<><MatchScore value={91.6} /><MatchScore value={140} flat /></>);
    expect(screen.getByLabelText("92% match").textContent).toBe("92%");
    expect(screen.getByLabelText("100% match").className).toBe("match flat");
  });

  it("the reason shows its strong part first", () => {
    const { container } = inKit(<Reason lead="4 friends saved it" rest="in Westlands" />);
    expect(container.querySelector(".reason b")!.textContent).toBe("4 friends saved it");
    expect(container.querySelector(".reason")!.textContent).toBe("4 friends saved it · in Westlands");
  });

  it("an art card is one button with its art, name, meta and reason", () => {
    const onClick = vi.fn();
    inKit(<ArtCard title="Mlima Rooftop" meta="Rooftop bar · Westlands" art="rooftop" match={92} reason={{ lead: "Open till 1am" }} onClick={onClick} />);
    const btn = screen.getByRole("button");
    expect(btn.textContent).toContain("Mlima Rooftop");
    expect(btn.textContent).toContain("92%");
    fireEvent.click(btn);
    expect(onClick).toHaveBeenCalledOnce();
  });

  it("a text tag on an art card is drawn as a glass tag, readable on the art", () => {
    const { container } = inKit(<ArtCard title="Mlima Rooftop" art="rooftop" tag="Rooftop" />);
    expect(container.querySelector(".tl .tag.glass")?.textContent).toBe("Rooftop");
  });
});

describe("inset grouped list", () => {
  it("draws a header, rows as list items and a footer", () => {
    inKit(
      <ListGroup header="Settings" footer="System follows the phone." lead>
        <ListRow title="Appearance" value="System" accessory="chevron" lead={<IconTile icon="moon-stars" />} onClick={noop} />
        <ListRow title="Low data" subtitle="No photos until you tap" toggle={{ checked: false, onChange: noop }} />
      </ListGroup>,
    );
    expect(screen.getByText("Settings")).toBeTruthy();
    expect(screen.getByText("System follows the phone.")).toBeTruthy();
    expect(screen.getAllByRole("listitem")).toHaveLength(2);
    expect(screen.getByRole("button", { name: /Appearance/ }).textContent).toContain("System");
  });

  it("a toggle row is one switch named by its title, described by its subtitle", () => {
    const onChange = vi.fn();
    inKit(<ListRow title="Low data" subtitle="No photos until you tap" toggle={{ checked: false, onChange }} lead={<IconTile icon="wifi-slash" />} />);
    const sw = screen.getByRole("switch", { name: "Low data" });
    expect(sw.getAttribute("aria-checked")).toBe("false");
    expect(document.getElementById(sw.getAttribute("aria-describedby")!)!.textContent).toBe("No photos until you tap");
    fireEvent.click(sw);
    expect(onChange).toHaveBeenCalledWith(true);
    expect(screen.getAllByText("Low data")).toHaveLength(1);
  });

  it("a ticked row says it is chosen; a danger row is red", () => {
    const { container } = inKit(<><ListRow title="Dark" accessory="tick" /><ListRow title="Delete" danger onClick={noop} /></>);
    expect(container.textContent).toContain(", chosen");
    expect(container.querySelector(".li3.danger")).toBeTruthy();
  });

  it("radio and check speak their state", () => {
    inKit(<><Radio on /><Radio on={false} /><Check on /><Check on={false} /></>);
    for (const n of ["Selected", "Not selected", "Ticked", "Not ticked"]) expect(screen.getByRole("img", { name: n })).toBeTruthy();
  });

  it("rows are at least 48 px and tab-bar tabs at least 44 px", () => {
    expect(px(decl(".li3", allRules)["min-height"])).toBeGreaterThanOrEqual(48);
    expect(px(decl(".tab", allRules).height)).toBeGreaterThanOrEqual(44);
  });
});

describe("nav bar, dock, empty state", () => {
  it("the back button is named and works", () => {
    const onBack = vi.fn();
    inKit(<NavBar title="Appearance" onBack={onBack} />);
    fireEvent.click(screen.getByRole("button", { name: "Back" }));
    expect(onBack).toHaveBeenCalledOnce();
    expect(screen.getByRole("heading", { name: "Appearance" })).toBeTruthy();
  });

  it("a close bar says Close", () => {
    inKit(<NavBar onBack={noop} close />);
    expect(screen.getByRole("button", { name: "Close" })).toBeTruthy();
  });

  it("the dock holds the action and a note", () => {
    inKit(<Dock note="Nothing is booked yet.">x</Dock>);
    expect(screen.getByText("Nothing is booked yet.")).toBeTruthy();
  });

  it("the empty state draws its art, title, line and one button", () => {
    const onAction = vi.fn();
    const { container } = inKit(<ArtEmptyState art="empty-plans" title="No plans yet" body="Start one for tonight." action="Make a plan" onAction={onAction} />);
    expect(container.querySelector("img.eart")!.getAttribute("aria-hidden")).toBe("true");
    fireEvent.click(screen.getByRole("button", { name: "Make a plan" }));
    expect(onAction).toHaveBeenCalledOnce();
  });
});

describe("avatars are initials (no portraits)", () => {
  it("two letters from 32 px up, one below so a stack never covers the second", () => {
    const { container } = inKit(<><Avatar person={{ name: "Amani K" }} size={44} /><Avatar person={{ name: "Amani K" }} size={28} /></>);
    expect([...container.querySelectorAll(".av")].map((a) => a.textContent)).toEqual(["AK", "A"]);
  });

  it("takes up to two initials", () => {
    expect(initials("Amani K")).toBe("AK");
    expect(initials("Plano (demo)")).toBe("P"); // the label is not a surname
    expect(initials("Zawadi")).toBe("Z");
    expect(initials("  wanjiku  mwangi  njeri ")).toBe("WM");
    expect(initials("")).toBe("?");
    expect(initials("Amani K", 1)).toBe("A");
  });
});

describe("contrast (AA) on the v3 roles", () => {
  const pal = (v: string) => {
    const [group, name] = v.replace("--color-", "").split(/-(.+)/) as [keyof typeof tokens.color, string];
    return (tokens.color[group] as Record<string, string>)[name]!;
  };
  for (const theme of THEMES) {
    const t = tokens.theme[theme];
    const k = kitV3.theme[theme];
    it(`${theme}: text, second and muted text on cards, the page and the sheet`, () => {
      for (const bg of [k.card, k["card-raised"], t.bg, k.sheet]) {
        expect(passesAA(t.text, bg, "text")).toBe(true);
        expect(passesAA(t["text-2"], bg, "text")).toBe(true);
        expect(passesAA(t["text-muted"], bg, "text")).toBe(true);
        expect(passesAA(t["primary-text"], bg, "text")).toBe(true);
      }
    });
    it(`${theme}: the tab bar's labels on its glass`, () => {
      expect(contrast(t["text-muted"], k.glass, t.bg)).toBeGreaterThanOrEqual(4.5);
      expect(contrast(t["primary-text"], k.glass, t.bg)).toBeGreaterThanOrEqual(4.5);
    });
    it(`${theme}: chevrons and radio edges on a card`, () => {
      expect(passesAA(k["control-edge"], k.card, "ui")).toBe(true);
    });
    it(`${theme}: the white glyph on every icon tile`, () => {
      for (const v of Object.values(ICON_TILE)) expect(contrast(t["on-primary-fill"] ?? "#FFFFFF", pal(v)), v).toBeGreaterThanOrEqual(3);
    });
    it(`${theme}: the match score on art and on a row`, () => {
      expect(contrast(tokens.color.neutral.ink, "#FFFFFFE6", kitV3.art.night)).toBeGreaterThanOrEqual(4.5);
      expect(contrast(t.text, k.fill, k.card)).toBeGreaterThanOrEqual(4.5);
    });
  }
});

describe("parity with the phone kit", () => {
  it("the same parts, with onPress on the phone where the web takes onClick", () => {
    const names = (src: string) => [...src.matchAll(/^export (?:function|const) (\w+)/gm)].map((m) => m[1]).sort();
    expect(names(read(pkg, "src/v2/kit3.tsx")).filter((n) => n !== "artUri")).toEqual(names(read(native, "src/v2/kit3.tsx")));
  });
});
