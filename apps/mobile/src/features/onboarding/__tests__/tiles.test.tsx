/**
 * pxbookwords: no word of a picture tile breaks inside itself ("Rooftop / s" at large text). The words' widths
 * were measured in the app's label font (Plus Jakarta Sans 600, 15 points) on 26 Dec 2026.
 */
import { cleanup, render, screen } from "@testing-library/react";
import { Dimensions } from "react-native";
import { afterEach, describe, expect, it } from "vitest";
import { tileColumns } from "@/src/ui";
import { ALLERGENS, TASTES } from "../model";
import { AllergenTile } from "../parts";
import { TasteTile } from "../v3";
import { ThemeProvider as KitThemeProvider } from "@tonightly/ui-native";
import { ThemeProvider } from "@tonightly/ui-native/v2";

const AT_15: Record<string, number> = {
  Choma: 52.7, Brunch: 51.3, Gardens: 62, Live: 29.1, music: 43, Rooftops: 68.5, Late: 31.7, nights: 44.8,
  Peanuts: 58.5, Tree: 30.9, nuts: 31.3, Gluten: 48.6, Dairy: 37.4, Shellfish: 60.7, Eggs: 36.3, Soy: 27.9, Sesame: 58.2, Fish: 28.9,
};
/** A narrow phone: 360 wide, 16 at each side of the page, 8 between tiles, 12 of border and padding in a tile. */
const ROW = 360 - 32;
const wordRoom = (columns: number) => (ROW - 8 * (columns - 1)) / columns - 12;

const win = Dimensions.get("window");
const was = { ...win };
afterEach(() => {
  cleanup();
  Object.assign(win, was);
});

const SETS = [["taste", TASTES.map((t) => t.label)], ["allergen", ALLERGENS.map((a) => a.label)]] as const;

describe.each(SETS)("the %s tiles on a narrow phone", (_name, labels) => {
  it.each([1, 1.5, 2])("hold their longest word whole at %s times text", (scale) => {
    const columns = tileColumns(labels, ROW, scale, 12);
    for (const word of labels.flatMap((l) => l.split(" "))) expect(AT_15[word]! * scale).toBeLessThanOrEqual(wordRoom(columns));
  });

  it("stay three to a row at normal text", () => {
    expect(tileColumns(labels, ROW, 1, 12)).toBe(3);
  });
});

describe("the tiles on screen", () => {
  const draw = (scale: number, width = 360) => {
    Object.assign(win, { width, fontScale: scale });
    render(
      <KitThemeProvider theme="light" fonts="system">
        <ThemeProvider theme="light">
          <TasteTile label="Rooftops" icon="buildings" selected={false} onPress={() => undefined} testID="taste" />
          <AllergenTile label="Shellfish" selected={false} onPress={() => undefined} />
        </ThemeProvider>
      </KitThemeProvider>,
    );
    const basis = ["taste", "allergen-Shellfish"].map((id) => screen.getByTestId(id).style.flexBasis);
    cleanup();
    return basis;
  };

  it("take half a row each when a third is too narrow", () => {
    expect(draw(1)).toEqual(["30%", "30%"]);
    expect(draw(1.5)).toEqual(["45%", "45%"]);
    expect(draw(2)).toEqual(["45%", "45%"]);
  });

  it("take the whole row each on a phone 320 wide at 2 times text", () => {
    expect(draw(2, 320)).toEqual(["100%", "100%"]);
  });
});

it("counts a tenth over the letters, and the tile's border and padding", () => {
  // "mmmm" is 53 points at 15 points, 58 with the tenth. Three tiles in 217 are 67 wide, 55 inside the chrome.
  expect(tileColumns(["mmmm"], 217, 1, 12)).toBe(2);
});
