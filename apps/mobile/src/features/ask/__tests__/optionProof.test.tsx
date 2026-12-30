/** U43: a small card in Tilly's chat says where its facts are from and when, as the big card does. */
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { AppTheme } from "@/src/shell/AppTheme";
import { OptionRow } from "../components/OptionCard";
import type { AskOption } from "../model/contract";

const option = {
  refId: "p1", kind: "place", title: "Saffron Yard", area: "Westlands", trust: "found", origin: "database",
  freshness: { label: "checked 2 Dec", checkedAt: "2027-12-02T09:00:00.000Z" }, sources: [{ url: "/places/p1", label: "OpenStreetMap", seenAt: "2027-12-02T09:00:00.000Z" }],
  actions: [], cautions: [], warnings: [], why: "Has a terrace",
} as unknown as AskOption;
const handlers = { onOpen: () => undefined } as never;

describe("the small option card", () => {
  it("shows the source and the check date", () => {
    render(<AppTheme><OptionRow o={option} now={Date.parse("2027-12-03T09:00:00.000Z")} h={handlers} compact /></AppTheme>);
    expect(screen.getByText(/OpenStreetMap/)).toBeTruthy();
    expect(screen.getByText(/2 Dec/)).toBeTruthy();
  });
});
