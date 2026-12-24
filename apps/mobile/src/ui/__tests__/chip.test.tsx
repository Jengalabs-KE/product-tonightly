// Large text: a chip grows with its words and shows all of them.
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Chip, ChipRow } from "..";

const LONG = "Somewhere quiet for six of us on Friday, not too far from town";

describe("Chip", () => {
  it.each([false, true])("has no fixed height and no line limit (tilly: %s)", (tilly) => {
    render(<ChipRow label="Try"><Chip tilly={tilly}>{LONG}</Chip></ChipRow>);
    const words = screen.getByText(LONG);
    const pill = words.parentElement!;
    expect(pill.style.height).toBe("");
    expect(pill.style.minHeight).toBe("36px");
    expect(words.style.flexShrink).toBe("1");
    expect(words.style.textOverflow).not.toBe("ellipsis");
  });
});
