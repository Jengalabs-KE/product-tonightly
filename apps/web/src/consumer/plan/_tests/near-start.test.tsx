// DECISIONS #58: voting that closes near the start decides the plan straight away, and the organiser is
// told so beforehand instead of "it locks on its own after the voting time ends".
import { DECIDES_AT_CLOSE_LINE } from "@tonightly/contracts";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { PlanTheme } from "../kit";
import { PlanHome } from "../PlanHome";
import { makeData, PLAN } from "./world";
import { noted } from "./views";

const at = (min: number) => new Date(Date.now() + min * 60_000).toISOString();
const draw = (cutoff: string, lockAt: string, as?: "member") => {
  const data = makeData({ ...(as ? { as } : {}), planOver: { deadline: cutoff, loop: { ...noted(null).loop, mode: "open", cutoff, lockAt } } });
  return renderToStaticMarkup(<PlanTheme><PlanHome planId={PLAN} initial={{ data }} /></PlanTheme>).replace(/&#x27;/g, "'");
};
const AFTER = "it locks on its own after the voting time ends";

describe("the organiser's lock card", () => {
  it("near the start: decided straight away, and they won't be asked", () => {
    const html = draw(at(45), at(45));
    expect(html).toContain(DECIDES_AT_CLOSE_LINE);
    expect(html).not.toContain(AFTER);
  });
  it("with time to spare: as before", () => {
    const html = draw(at(45), at(60));
    expect(html).toContain(AFTER);
    expect(html).not.toContain(DECIDES_AT_CLOSE_LINE);
  });
  it("is not promised once voting has closed with no decision", () => {
    expect(draw(at(-1), at(-1))).not.toContain(DECIDES_AT_CLOSE_LINE);
  });
  it("is not shown to a friend", () => {
    expect(draw(at(45), at(45), "member")).not.toContain(DECIDES_AT_CLOSE_LINE);
  });
});
