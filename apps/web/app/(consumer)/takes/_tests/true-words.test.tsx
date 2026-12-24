// @vitest-environment jsdom
// The Takes pages say only what happened, and say it where the person is looking (walk, pwfix3).
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { renderToStaticMarkup } from "react-dom/server";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { EMPTY, photoFor } from "../_lib/compose";
import { loadTargetName, type Take } from "../_lib/takes";

const api = vi.hoisted(() => ({ call: vi.fn() }));
const calls = vi.hoisted(() => ({ get: vi.fn(), seen: vi.fn(async () => undefined) }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: () => undefined, replace: () => undefined, back: () => undefined }), useSearchParams: () => new URLSearchParams() }));
vi.mock("@/src/consumer/session/SessionProvider", () => ({ useSession: () => ({ state: { status: "signed-in" }, api }), deviceId: () => "d" }));
vi.mock("../_lib/takes", async (real) => ({ ...(await real<typeof import("../_lib/takes")>()), didYouGoCalls: () => calls }));

const { DidYouGo } = await import("../_components/DidYouGo");
const { TakesFeedView } = await import("../_components/TakesFeed");
const { TakeArticle } = await import("../_components/TakeArticle");
const { ComposerView } = await import("../_components/Composer");

const PLACE = "22222222-2222-4222-8222-222222222222";
const take = (id: string): Take => ({
  id, target: { kind: "place", placeId: PLACE }, author: { id: "a1", handle: null, firstName: "Juma", photoPath: null }, formerUser: false, mine: false,
  overall: 4, criteria: {}, text: "Good.", tags: [], customTags: [], photos: [], verification: { level: "v0", badge: null }, status: "live",
  reactions: { counts: {}, mine: [] }, reply: null, createdAt: "2026-12-14T18:00:00Z", editedAt: null,
});

let root: Root | null = null;
afterEach(() => { act(() => root?.unmount()); root = null; document.body.innerHTML = ""; });
const mount = async (el: React.ReactElement) => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  const host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
  await act(async () => root!.render(el));
  return host;
};

describe("Did you go?", () => {
  it.each(["Yes, I went", "No, I didn't go"])("when nothing was saved, %s says so and nothing else", async (label) => {
    calls.get.mockResolvedValue({ ask: { planId: "p", title: "Friday dinner", occasion: "dinner", startedAt: "2026-12-01T19:00:00Z", target: { kind: "place", id: PLACE, name: "Saffron Yard" } } });
    api.call.mockImplementation(async (name: string) => { if (name === "nightWent") throw new Error("offline"); return {}; });
    const host = await mount(<DidYouGo />);
    await act(async () => [...host.querySelectorAll("button")].find((b) => b.textContent === label)!.click());
    expect(host.textContent).toContain("We couldn't save that. Check your connection and try again.");
    expect(host.textContent).not.toContain("Glad you went");
    expect(host.textContent).not.toContain("Thanks for telling us");
  });
});

describe("a reaction that did not go through", () => {
  it("says so on that Take", async () => {
    const base = { seg: "friends" as const, vibe: null, loading: false, failed: false, onSeg: () => undefined, onVibe: () => undefined, onReact: () => undefined };
    const host = await mount(<TakesFeedView {...base} rows={[{ take: take("t1") }, { take: take("t2") }]} unreacted="t1" />);
    expect(host.querySelector('[data-testid="takes-card-t1"]')!.textContent).toContain("That reaction didn't go through.");
    expect(host.querySelector('[data-testid="takes-card-t2"]')!.textContent).not.toContain("go through");
  });
});

describe("the star buttons", () => {
  const view = (d = EMPTY) => {
    const on = new Proxy({}, { get: () => () => undefined }) as never;
    return renderToStaticMarkup(<ComposerView view={{ name: "Saffron Yard", from: "Place", d, quick: [], tagLabel: new Map(), groups: [], tagsFailed: false, crit: null, critFailed: false, showDetails: false, showTags: false, customTag: "", dish: "", popular: [], posting: false, error: null, why: null, discardAsk: false, photosFull: false }} on={on} />);
  };
  it("can show a focus ring: clear, not see-through", () => {
    const stars = view().match(/<button[^>]*data-testid="star-[0-9.]+"[^>]*>/g)!;
    expect(stars).toHaveLength(10);
    for (const s of stars) {
      expect(s).toContain('class="c-star"');
      expect(s).not.toMatch(/opacity:\s*0/);
    }
    expect(readFileSync(resolve(__dirname, "../../../../src/consumer/consumer.css"), "utf8")).toMatch(/\.c-star:focus-visible\s*\{[^}]*outline:/);
  });

  it("a file that is not a photo says so", () => {
    const p = photoFor({ type: "text/plain" }, "a", "blob:a");
    expect(p.state).toBe("failed");
    const h = view({ ...EMPTY, photos: [p] });
    expect(h).toContain("That file isn&#x27;t a photo.");
    expect(h).not.toContain("Some photos didn");
  });

  it("a photo that would not upload keeps its own words", () => {
    expect(view({ ...EMPTY, photos: [{ ...photoFor({ type: "image/png" }, "a", "blob:a"), state: "failed" }] })).toContain("Some photos didn&#x27;t upload.");
  });
});

describe("the Take page", () => {
  it("names its place, with a link to it", () => {
    const h = renderToStaticMarkup(<TakeArticle take={take("t1")} name="Saffron Yard" photo={() => null} />);
    expect(h).toMatch(new RegExp(`<a[^>]*href="/places/${PLACE}"[^>]*>Saffron Yard</a>`));
  });

  it("reads the name from the public route, and says nothing when it cannot", async () => {
    const f = vi.fn(async (url: string) => new Response(JSON.stringify(url.includes("/places/") ? { place: { name: "Saffron Yard" } } : { event: { title: "Jazz Night" } }), { status: 200 }));
    expect(await loadTargetName({ kind: "place", placeId: PLACE }, "http://api.test", f as never)).toBe("Saffron Yard");
    expect(await loadTargetName({ kind: "event", eventId: PLACE }, "http://api.test", f as never)).toBe("Jazz Night");
    expect(f).toHaveBeenLastCalledWith(`http://api.test/events/${PLACE}`, expect.anything());
    expect(await loadTargetName({ kind: "place", placeId: PLACE }, "http://api.test", (async () => { throw new Error("down"); }) as never)).toBeNull();
  });
});
