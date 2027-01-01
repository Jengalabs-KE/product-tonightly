// "Your votes and plans are safe." is said only to somebody it is so for: signed in, with an account that stays. Every
// part that draws the shared error is here. Made-up people only.
import { cleanup, render, screen } from "@testing-library/react";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it } from "vitest";
import { ErrorState as OlderErrorState } from "@tonightly/ui-native";
import { ErrorState } from "@tonightly/ui-native/v2";
import { LoadError } from "../../features/explore/components/Parts";
import { LoadError as MeLoadError } from "../../features/me/ui";
import { PageError } from "../../features/plan/ui/parts";
import { AppTheme } from "../AppTheme";
import { ErrorScreen } from "../ErrorBoundary";
import { As, type Who } from "./as";

afterEach(cleanup);
const no = () => undefined;
const show = (who: Who | null, ui: ReactNode) => render(<AppTheme theme="light" fonts="system">{who ? <As who={who}>{ui}</As> : ui}</AppTheme>);
const said = () => /(votes and plans|plans and votes) are safe/i.test(document.body.textContent ?? "");

const PARTS: Array<[string, ReactNode]> = [
  ["Today, Explore, search, places and events", <LoadError key="a" error={new Error("down")} onRetry={no} />],
  ["My account, settings, Takes and friends, with a reason", <MeLoadError key="b" message="That didn't work on our side." onRetry={no} />],
  ["the same, with a page that names itself", <MeLoadError key="c" message="We couldn't load this list." onRetry={no} />],
  ["plans, the night, square up and parties", <PageError key="d" onRetry={no} />],
  ["a page that broke while it was drawn", <ErrorScreen key="e" onTryAgain={no} onToday={no} />],
];

describe.each(PARTS)("the shared error: %s", (_name, ui) => {
  it("says what is safe to somebody signed in", () => {
    show("signed in", ui);
    expect(said()).toBe(true);
    expect(screen.getByRole("button", { name: "Try again" })).toBeTruthy();
  });
  it.each(["signed out", "leaving", null] as const)("does not say it to somebody else: %s", (who) => {
    show(who, ui);
    expect(said()).toBe(false);
    expect(screen.getByRole("button", { name: "Try again" })).toBeTruthy();
  });
});

it("a page may leave the line out, whoever is there", () => {
  show("signed in", <MeLoadError safe={false} message="We couldn't load this list." onRetry={no} />);
  expect(said()).toBe(false);
  expect(screen.getByText("Try again in a moment.")).toBeTruthy();
});

it("the kit never says it by itself", () => {
  show("signed in", <><ErrorState kind="broke" /><ErrorState /><OlderErrorState kind="broke" /></>);
  expect(said()).toBe(false);
});

it("no other file of the app has the sentence, or draws the kit's error, past these parts", () => {
  const src = join(__dirname, "..", "..");
  const files = (dir: string): string[] => readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    return n === "__tests__" ? [] : statSync(p).isDirectory() ? files(p) : /\.tsx?$/.test(n) ? [p] : [];
  });
  const having = (re: RegExp) => files(src).filter((p) => re.test(readFileSync(p, "utf8"))).map((p) => relative(src, p)).sort();
  expect(having(/"Your (votes and plans|plans and votes) are safe/)).toEqual(["shell/ErrorBoundary.tsx", "shell/Shell.tsx"]);
  expect(having(/<(Kit)?ErrorState\b/)).toEqual(["features/explore/components/Parts.tsx", "features/me/ui.tsx", "features/plan/ui/parts.tsx", "shell/ErrorBoundary.tsx"]);
});
