/** A change not yet answered: it is not lost on leaving, and the pages around it hold still. Made-up names only. */
import * as React from "react";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ItsOn } from "../_components/guest/GuestApp";
import { HostFormSkeleton } from "../_components/Skeleton";
import { guestClient } from "../_lib/guest/client";
import type { GuestCard } from "../_lib/guest/contract";

(globalThis as { React?: typeof React }).React = React;
afterEach(() => vi.unstubAllGlobals());

describe("leaving the page", () => {
  it("changes are sent with keepalive, reads are not", async () => {
    const fetch = vi.fn(async (_url: string, _init: RequestInit) => new Response("{}", { status: 503 }));
    vi.stubGlobal("fetch", fetch);
    await expect(guestClient.vote("CODE", "a", "in")).rejects.toThrow();
    await expect(guestClient.answer("CODE", "out")).rejects.toThrow();
    await expect(guestClient.join("CODE")).rejects.toThrow();
    await expect(guestClient.card("CODE")).rejects.toThrow();
    expect(fetch.mock.calls.map(([, init]) => init.keepalive)).toEqual([true, true, true, false]);
  });
});

describe("the pages around a save", () => {
  it("the locked plan page needs no `saving` from its caller", () => {
    const card = { status: "locked", shape: "pick_place", organiser: "Nia", winner: null, you: null, names: null, window: null, date: null, area: "Westlands", inCount: 2, seats: undefined, options: [] } as unknown as GuestCard;
    const nothing = () => undefined;
    const out = renderToStaticMarkup(createElement(ItsOn, { code: "CODE", card, busy: null, error: null, name: "", setName: nothing, onAnswer: nothing, onSaveName: nothing }));
    expect(out).toContain("I&#x27;m coming");
    expect(out).not.toContain("pg-btn--done");
  });

  it("the host form's loading line is not held back from a screen reader", () => {
    const out = renderToStaticMarkup(createElement(HostFormSkeleton));
    expect(out.indexOf("Loading…")).toBeLessThan(out.indexOf('aria-busy="true"'));
  });

  it("the earlier page fetches the plan home as the join starts", () => {
    const src = readFileSync(new URL("../_components/plan/PlanApp.tsx", import.meta.url), "utf8");
    expect(src).toMatch(/busy\.current = true;\s*void loadHome\(\)[\s\S]*call\("joinPlan"/);
  });
});
