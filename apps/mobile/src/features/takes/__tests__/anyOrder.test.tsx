// Both tabs of Takes in 72 random orders: pages slow, failed and late, the tab changed and the screen left and shown
// again in between. Made-up Takes only.
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Gate, anyOrder, type ListScreen } from "@/src/shell/__tests__/anyOrder";
import { b17Harness } from "../../me/__tests__/harness";
import { ME, take } from "../../me/__tests__/b17Fake";
import { TakesFeed } from "../Feed";

const onFocus = vi.hoisted(() => new Set<() => void>());
vi.mock("expo-router", async () => {
  const React = await import("react");
  const { router } = await import("@/src/shell/__tests__/setup");
  return {
    router,
    useRouter: () => router,
    useLocalSearchParams: () => ({}),
    useFocusEffect: (fn: () => void) => React.useEffect(() => {
      fn();
      onFocus.add(fn);
      return () => void onFocus.delete(fn);
    }, [fn]),
    usePathname: () => "/",
  };
});

beforeEach(() => onFocus.clear());
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const SEGS = { friends: "Friends", yours: "Yours" } as const;
type Seg = keyof typeof SEGS;
const id = (seg: Seg, page: number, i: number) => `aaaaaaaa-0000-4000-8000-00000000${seg === "friends" ? 1 : 2}${page}0${i}`;
const PAGES = [0, 1, 2, 3, 4];
const pagesOf = (seg: Seg) => PAGES.map((p) => [0, 1].map((i) => id(seg, p, i)));
const mark = (page: number) => `2026-01-0${9 - page}T00:00:00.000Z`;

async function start(): Promise<{ s: ListScreen; gate: Gate }> {
  const gate = new Gate();
  const h = await b17Harness();
  const next = globalThis.fetch;
  const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
  const down = () => json(500, { error: { code: "internal", message: "down" } });
  vi.stubGlobal("fetch", (async (url: string, init?: RequestInit) => {
    const u = new URL(url, "http://api.test");
    if (u.pathname.endsWith("/me/seen")) {
      const page = Number(u.searchParams.get("page") ?? 0);
      if (!(await gate.hold("friends", page))) return down();
      const items = pagesOf("friends")[page]!.map((x) => ({ kind: "take", id: x, at: mark(page), take: take({ id: x }), name: "Saffron Yard", category: "food", why: null }));
      return json(200, { items, coldStart: false, nextPage: page + 1 < PAGES.length ? page + 1 : null });
    }
    if (u.pathname.endsWith("/me/takes")) {
      const before = u.searchParams.get("before");
      const page = before ? PAGES.findIndex((p) => mark(p) === before) : 0;
      if (!(await gate.hold("yours", page))) return down();
      const takes = pagesOf("yours")[page]!.map((x) => take({ id: x, mine: true, author: { id: ME, handle: null, firstName: "Asha", photoPath: null } }));
      return json(200, { takes, nextBefore: page + 1 < PAGES.length ? mark(page + 1) : null });
    }
    return next(url, init);
  }) as typeof fetch);
  let seg: Seg = "friends";
  render(h.wrap(<TakesFeed />));
  const button = () => screen.queryByText("More Takes");
  return {
    gate,
    s: {
      pages: { friends: pagesOf("friends"), yours: pagesOf("yours") },
      open: () => seg,
      look: () => {
        const rows = screen.queryAllByTestId(/^takes-card-/).map((el) => el.getAttribute("data-testid")!.slice("takes-card-".length));
        const failed = !!screen.queryByText("That didn't work on our side. Try again in a moment.");
        if (rows.length) return { rows, count: null, more: !!button(), failed };
        expect(failed).toBe(false);
        return null;
      },
      readOn: () => void (button() && fireEvent.click(button()!)),
      change: () => {
        seg = seg === "friends" ? "yours" : "friends";
        fireEvent.click(screen.getByText(SEGS[seg]));
      },
      again: () => [...onFocus].forEach((f) => f()),
    },
  };
}

describe("Takes in any order", () => {
  it.each([0, 1, 2, 3])("the open tab is true after every step of 18 orders (%i)", async (part) => {
    let late = 0;
    for (let n = 0; n < 18; n++) {
      const { s, gate } = await start();
      late += (await anyOrder(2000 + part * 18 + n, s, gate, 20)).late;
      cleanup();
      vi.unstubAllGlobals();
      onFocus.clear();
    }
    expect(late).toBeGreaterThan(5);
  }, 120_000);
});
