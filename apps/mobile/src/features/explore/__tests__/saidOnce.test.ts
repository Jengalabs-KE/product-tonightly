// F7: a card's reason says only what its other lines do not. Prices are written with a space that does not break.
import { expect, it } from "vitest";
import { newInReason } from "../hub/cards";

const NB = "\u00a0";
it("drops the area, the time and the price a card already shows, whatever the space between them", () => {
  expect(newInReason("CBD · starts 6:30pm · from KSh 1,300", ["Tonight · 6:30pm – 11:30pm", "Market · CBD", `From KSh${NB}1,300`])).toBeNull();
  expect(newInReason(`about KSh${NB}11,350 a head`, ["Cafe · Kileleshwa · KSh 11,350 a head"])).toBeNull();
});
it("keeps what is new, and never a price that is not the card's", () => {
  expect(newInReason("Westlands · open until 11pm", ["Bar · Westlands"])).toBe("open until 11pm");
  expect(newInReason("under KSh 2,000", ["Bar · KSh 1,800 a head"])).toBe("under KSh 2,000");
});
