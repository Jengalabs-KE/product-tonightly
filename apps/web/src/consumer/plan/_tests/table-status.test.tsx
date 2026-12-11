// A pitch says what the API knows about a table, and nothing when the API says nothing.
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { TABLE_STATUS_TEXT } from "@tonightly/contracts";
import { PlanTheme } from "../kit";
import { PlanHome } from "../PlanHome";
import { makeData, PLAN } from "./world";
import "./views";

describe("table status on pitches", () => {
  const draw = (data: ReturnType<typeof makeData>) => renderToStaticMarkup(<PlanTheme><PlanHome planId={PLAN} initial={{ data }} /></PlanTheme>);
  const count = (html: string, line: string) => html.split(line).length - 1;

  it("draws the status only for the pitch that carries one", () => {
    const pitches = makeData().pitches.map((p, i) => (i === 1 ? { ...p, tableStatus: "asked_venue" as const } : p));
    const html = draw(makeData({ pitches }));
    expect(count(html, TABLE_STATUS_TEXT.asked_venue)).toBe(1);
    expect(count(html, TABLE_STATUS_TEXT.typical_hours)).toBe(0);
    expect(count(html, TABLE_STATUS_TEXT.unknown)).toBe(0);
  });

  it("draws nothing when an older API sends no status", () => {
    const html = draw(makeData());
    for (const line of Object.values(TABLE_STATUS_TEXT)) expect(count(html, line)).toBe(0);
  });
});
