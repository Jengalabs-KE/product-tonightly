/**
 * PARTIES off, the default: every typed /party address is the ordinary "We can't find that page", with no
 * title, link card or picture that speaks of a party, and the API is not even asked.
 */
import * as React from "react";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative, resolve, sep } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import GuestPartyPage, { generateMetadata as codeMetadata } from "../[code]/page";
import PartyPicture from "../[code]/opengraph-image";
import PartyLayout, { dynamic } from "../layout";
import NewPartyPage, { generateMetadata as newMetadata } from "../new/page";

(globalThis as { React?: typeof React }).React = React;

const NOT_FOUND = "NEXT_HTTP_ERROR_FALLBACK;404";
const at = (code: string) => ({ params: Promise.resolve({ code }) });
const asked = vi.fn();

beforeEach(() => {
  asked.mockReset();
  vi.stubGlobal("fetch", asked);
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe.each([undefined, "", "off", "true", "ON"])("PARTIES=%s", (value) => {
  beforeEach(() => void vi.stubEnv("PARTIES", value));

  it("the layout above every party page answers 404, on each request", () => {
    expect(() => PartyLayout({ children: null })).toThrow(NOT_FOUND);
    expect(dynamic).toBe("force-dynamic");
  });

  it("/party/new", () => {
    expect(() => NewPartyPage()).toThrow(NOT_FOUND);
    expect(() => newMetadata()).toThrow(NOT_FOUND);
  });

  it.each(["PARTY7AB", "x"])("/party/%s: the page, its link card and its picture", async (code) => {
    await expect(GuestPartyPage(at(code))).rejects.toThrow(NOT_FOUND);
    await expect(codeMetadata(at(code))).rejects.toThrow(NOT_FOUND);
    await expect(PartyPicture(at(code))).rejects.toThrow(NOT_FOUND);
    expect(asked).not.toHaveBeenCalled();
  });
});

it("with parties on, the layout shows its page", () => {
  vi.stubEnv("PARTIES", "on");
  expect(PartyLayout({ children: "page" })).toBe("page");
  expect(newMetadata().title).toBe("Host a party");
});

it("no page outside the party pages links to a party", () => {
  const web = resolve(__dirname, "../../../..");
  const files = (dir: string): string[] => readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    if (statSync(p).isDirectory()) return /^(_?_?tests?_?_?|_e2e|e2e|__snapshots__|node_modules)$/.test(n) ? [] : files(p);
    return /\.tsx?$/.test(n) && !/\.test\./.test(n) ? [p] : [];
  });
  const linking = [...files(join(web, "app")), ...files(join(web, "src"))]
    .filter((f) => /["'`]\/part(y|ies)\b/.test(readFileSync(f, "utf8")))
    .map((f) => relative(web, f).split(sep).join("/"));
  // The party pages themselves, and the calls they make: all behind the layout.
  expect(linking.filter((f) => !f.startsWith("app/(guest)/party/"))).toEqual(["app/(guest)/_lib/party-client.ts"]);
});
