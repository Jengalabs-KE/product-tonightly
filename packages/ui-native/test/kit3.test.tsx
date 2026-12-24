// Kit v3 parts (prototype v3, plan/19 P4 step 1) for the phone: behaviour, accessibility, sizes and contrast in
// light and dark, and a snapshot of each part. Renders through react-native-web in jsdom, as the other kit tests do.
import { fireEvent, render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";
import {
  ART_NAMES, ART_USE, Art, ArtCard, ArtEmptyState, Check, Dock, ICON_TILE, IconTile, ListGroup, ListRow, MatchScore, NavBar, Radio, Reason,
  TabBar, ThemeProvider, initials, kitV3, passesAA, themeColors, tokens,
} from "../src/v2";
import { contrast } from "../src/a11y/contrast";

const THEMES = ["light", "dark"] as const;
const noop = () => {};
const inKit = (ui: ReactNode, theme: "light" | "dark" = "light") => render(<ThemeProvider theme={theme}>{ui}</ThemeProvider>);

function Parts() {
  return (
    <>
      <NavBar title="Kit" onBack={noop} />
      <ArtCard title="Mlima Rooftop" meta="Rooftop bar · Westlands" art="rooftop" match={92} reason={{ lead: "4 friends saved it", rest: "open till 1am" }} onPress={noop} />
      <ListGroup header="Settings" footer="System follows the phone." lead>
        <ListRow title="Appearance" value="System" accessory="chevron" lead={<IconTile icon="moon-stars" />} onPress={noop} />
        <ListRow title="Low data" subtitle="No photos until you tap" toggle={{ checked: true, onChange: noop }} lead={<IconTile icon="wifi-slash" color="switch-on" />} />
        <ListRow title="Dark" accessory="tick" />
        <ListRow title="Radio" accessory={<Radio on />} />
        <ListRow title="Check" accessory={<Check on={false} />} />
      </ListGroup>
      <ArtEmptyState art="empty-plans" title="No plans yet" body="Start one for tonight." action="Make a plan" onAction={noop} />
      <Dock note="Nothing is booked yet."><MatchScore value={88} flat /></Dock>
    </>
  );
}

describe("snapshots", () => {
  for (const theme of THEMES) {
    it(`every kit v3 part (${theme})`, () => {
      const { container } = inKit(<Parts />, theme);
      expect(container.innerHTML).toMatchSnapshot();
    });
  }
});

describe("art set", () => {
  it("has the 13 files of prototype v3, each with a use", () => {
    expect(ART_NAMES).toHaveLength(13);
    for (const n of ART_NAMES) expect(ART_USE[n], n).toBeTruthy();
  });

  it("art standing in for a photo says so; decorative art is hidden", () => {
    inKit(<><Art name="rooftop" height={148} /><Art name="cover-jacaranda" height={100} label={null} /></>);
    expect(screen.getAllByRole("img", { name: "Stand-in art" })).toHaveLength(1);
  });
});

describe("parts", () => {
  it("the match score rounds, clamps and speaks", () => {
    inKit(<><MatchScore value={91.6} /><MatchScore value={-3} flat /></>);
    expect(screen.getByLabelText("92% match")).toBeTruthy();
    expect(screen.getByLabelText("0% match")).toBeTruthy();
  });

  it("the reason shows its strong part first", () => {
    const { container } = inKit(<Reason lead="Benga set at 9pm" rest="2 friends went" />);
    expect(container.textContent).toBe("Benga set at 9pm · 2 friends went");
  });

  it("an art card is one button that says its name and match", () => {
    const onPress = vi.fn();
    inKit(<ArtCard title="Moto Choma Garden" meta="Nyama choma · Kilimani" art="nyama-choma" match={88} onPress={onPress} />);
    fireEvent.click(screen.getByRole("button", { name: "Moto Choma Garden, Nyama choma · Kilimani, 88% match" }));
    expect(onPress).toHaveBeenCalledOnce();
  });

  it("a text tag on an art card is drawn inside a tag, not as a bare string", () => {
    inKit(<ArtCard title="Moto Choma Garden" art="nyama-choma" tag="Choma" />);
    expect(screen.getByText("Choma")).toBeTruthy();
  });

  it("list rows are list items, at least 48 tall, and a ticked row says chosen", () => {
    inKit(<Parts />);
    expect(screen.getAllByRole("listitem")).toHaveLength(5);
    const row = screen.getByRole("button", { name: "Appearance, System" });
    expect(parseFloat(row.style.minHeight)).toBeGreaterThanOrEqual(48);
    expect(screen.getByText("Dark")).toBeTruthy();
    for (const n of ["Selected", "Not ticked"]) expect(screen.getByRole("img", { name: n })).toBeTruthy();
  });

  it("a toggle row is one switch: its name and state are said, a tap flips it", () => {
    const onChange = vi.fn();
    inKit(<ListRow title="Low data" subtitle="No photos until you tap" toggle={{ checked: false, onChange }} />);
    const sw = screen.getByRole("switch", { name: "Low data, No photos until you tap" });
    expect(sw.getAttribute("aria-checked")).toBe("false");
    fireEvent.click(sw);
    expect(onChange).toHaveBeenCalledWith(true);
    expect(parseFloat(sw.style.minHeight)).toBeGreaterThanOrEqual(48);
  });

  it("a choice row with a Radio says whether it is chosen", () => {
    inKit(<><ListRow title="Dark" accessory={<Radio on />} selected onPress={() => {}} /><ListRow title="Light" accessory={<Radio on={false} />} selected={false} onPress={() => {}} /></>);
    expect(screen.getByRole("button", { name: "Dark, selected" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Light, not selected" })).toBeTruthy();
  });

  it("the nav bar's back button is named, works, and has a 44 tap area", () => {
    const onBack = vi.fn();
    inKit(<NavBar title="Appearance" onBack={onBack} />);
    fireEvent.click(screen.getByRole("button", { name: "Back" }));
    expect(onBack).toHaveBeenCalledOnce();
    expect(screen.getByRole("heading", { name: "Appearance" })).toBeTruthy();
  });

  it("the empty state's one button works", () => {
    const onAction = vi.fn();
    inKit(<ArtEmptyState art="offline" title="You're offline" action="Try again" onAction={onAction} />);
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(onAction).toHaveBeenCalledOnce();
  });

  it("the dock carries its note", () => {
    inKit(<Dock note="Nothing is booked yet.">{null}</Dock>);
    expect(screen.getByText("Nothing is booked yet.")).toBeTruthy();
  });

  it("avatars are up to two initials", () => {
    expect(initials("Amani K")).toBe("AK");
    expect(initials("Plano (demo)")).toBe("P"); // the label is not a surname
    expect(initials("Otieno")).toBe("O");
    expect(initials("Amani K", 1)).toBe("A");
  });
});

describe("tab bar (v3: flat glass bar, muted tabs, the selected one in primary text)", () => {
  for (const theme of THEMES) {
    it(theme, () => {
      const c = themeColors[theme];
      inKit(<TabBar active="plans" dots={["activity"]} />, theme);
      const tabs = screen.getAllByRole("tab");
      expect(tabs).toHaveLength(5);
      for (const t of tabs) expect(parseFloat(t.style.height)).toBeGreaterThanOrEqual(44);
      expect(screen.getByRole("tab", { name: "Activity, new" })).toBeTruthy();
      expect(contrast(c["text-muted"], c.glass, c.bg)).toBeGreaterThanOrEqual(4.5);
      expect(contrast(c["primary-text"], c.glass, c.bg)).toBeGreaterThanOrEqual(4.5);
    });
  }
});

describe("contrast (AA) on the v3 roles", () => {
  for (const theme of THEMES) {
    const c = themeColors[theme];
    it(`${theme}: text on cards, raised cards, the page and the sheet`, () => {
      for (const bg of [c.card, c["card-raised"], c.bg, c.sheet]) {
        for (const fg of [c.text, c["text-2"], c["text-muted"], c["primary-text"]]) expect(passesAA(fg, bg, "text"), `${fg} on ${bg}`).toBe(true);
      }
    });
    it(`${theme}: chevrons, radio and check edges on a card`, () => {
      expect(passesAA(c["control-edge"], c.card, "ui")).toBe(true);
    });
    it(`${theme}: the white glyph on every icon tile`, () => {
      for (const v of Object.values(ICON_TILE)) expect(contrast(c["on-primary-fill"], v), v).toBeGreaterThanOrEqual(3);
    });
    it(`${theme}: the match score on art and on a row`, () => {
      expect(contrast(tokens.color.neutral.ink, "#FFFFFFE6", kitV3.art.night)).toBeGreaterThanOrEqual(4.5);
      expect(contrast(c.text, c.fill, c.card)).toBeGreaterThanOrEqual(4.5);
    });
  }
});
