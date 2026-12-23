// Tilly sheet, pui05 review #9: the mic is big enough to press. A touch margin cannot reach past the parent box,
// so the box around the mic has to be a full target too.
import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { TillySheet } from "../src/v2";

describe("#9 the mic's size", () => {
  for (const voice of ["available", "listening"] as const) {
    it(`${voice}: at least 36 points each way, in a field at least 44 high`, () => {
      render(<TillySheet inline open onClose={() => undefined} voice={voice} />);
      const mic = screen.getByTestId("tilly-mic");
      expect(parseFloat(mic.style.width)).toBeGreaterThanOrEqual(36);
      expect(parseFloat(mic.style.height)).toBeGreaterThanOrEqual(36);
      expect(parseFloat(mic.parentElement!.style.height)).toBeGreaterThanOrEqual(44);
    });
  }
});
