// Large text: a chip or a button grows with its words and shows all of them.
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { TintedButton } from "@/src/shell/standIns";
import { Badge, Button as MeButton, Chip as MeChip } from "@/src/features/me/kit";
import { Button, Chip, ChipRow } from "..";

const LONG = "Somewhere quiet for six of us on Friday, not too far from town";

/** No fixed height, a lowest one, and words that may wrap inside it. */
function grows(box: HTMLElement, lowest: number, words: HTMLElement) {
  expect(box.style.height).toBe("");
  expect(box.style.minHeight).toBe(`${lowest}px`);
  expect(words.style.flexShrink).toBe("1");
  expect(words.style.textOverflow).not.toBe("ellipsis");
}

const chips = [
  ["the app's chip", () => <Chip>{LONG}</Chip>],
  ["the app's Tilly chip", () => <Chip tilly icon="sparkle">{LONG}</Chip>],
  ["the second chip", () => <MeChip>{LONG}</MeChip>],
  ["the second chip with an icon", () => <MeChip icon="sparkle">{LONG}</MeChip>],
] as const;

describe.each(chips)("%s", (_name, chip) => {
  const draw = () => {
    render(<ChipRow label="Try">{chip()}</ChipRow>);
    const words = screen.getByText(LONG);
    return { words, pill: words.parentElement!, press: screen.getByRole("button") };
  };

  it("grows with its words", () => {
    const { words, pill } = draw();
    grows(pill, 36, words);
  });

  it("is never wider than its row", () => {
    expect(draw().press.style.maxWidth).toBe("100%");
  });

  it("has a corner of 18, so tall chips keep their words in the colour", () => {
    expect(draw().pill.style.borderTopLeftRadius).toBe("18px");
  });
});

describe("buttons grow with their words", () => {
  it.each([["md", 50, 25], ["sm", 44, 22]] as const)("the app's button (%s)", (size, lowest, corner) => {
    render(<Button size={size}>{LONG}</Button>);
    const box = screen.getByRole("button");
    grows(box, lowest, screen.getByText(LONG));
    expect(box.style.borderTopLeftRadius).toBe(`${corner}px`);
  });

  it.each([["lg", 50, 25], ["sm", 44, 22]] as const)("the second button (%s)", (size, lowest, corner) => {
    render(<MeButton size={size}>{LONG}</MeButton>);
    const box = screen.getByRole("button");
    grows(box, lowest, screen.getByText(LONG));
    expect(box.style.borderTopLeftRadius).toBe(`${corner}px`);
  });

  it("the question card's button", () => {
    render(<TintedButton onPress={() => undefined}>{LONG}</TintedButton>);
    const box = screen.getByRole("button");
    expect(box.style.height).toBe("");
    expect(box.style.minHeight).toBe("44px");
    expect(box.style.borderTopLeftRadius).toBe("22px");
    // Yes and No sit side by side: both fill the row's height.
    expect(box.style.flexGrow).toBe("1");
  });

  it("the small status word", () => {
    render(<Badge>{LONG}</Badge>);
    const words = screen.getByText(LONG);
    grows(words.parentElement!, 24, words);
  });
});
