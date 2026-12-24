/** The place page's Takes, ratings and dishes keep no old answer, so a deleted or removed one is not shown. */
import { afterEach, describe, expect, it, vi } from "vitest";
import { placeDishes, placeRatings, placeTakes } from "../app/(consumer)/_lib/takes";

describe("the place page's Takes, ratings and dishes", () => {
  afterEach(() => vi.unstubAllGlobals());

  it.each([
    ["Takes", placeTakes],
    ["ratings", placeRatings],
    ["dishes", placeDishes],
  ] as const)("%s are read fresh on each visit", async (_name, read) => {
    const fetch = vi.fn(async (_url: string, _init?: RequestInit & { next?: { revalidate?: number } }) => new Response("{}", { status: 200 }));
    vi.stubGlobal("fetch", fetch);
    await read("made-up-place");
    expect(fetch.mock.calls.map((c) => c[1]?.next?.revalidate)).toEqual([0]);
  });
});
