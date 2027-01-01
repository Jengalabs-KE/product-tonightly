/** The Takes feed's older pages: coming back to the screen, and a reaction given while more load. Made-up Takes only. */
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { wired } from "@/src/shell/__tests__/wired";
import { b17Harness } from "../../me/__tests__/harness";
import { MY_TAKE } from "../../me/__tests__/b17Fake";
import { STALE, TakesFeed } from "../Feed";

// The screen's "come back into view" runs, kept so a test can show the screen again.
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

vi.setConfig({ testTimeout: 30_000 });
beforeEach(() => onFocus.clear());
afterEach(() => {
  watching?.disconnect();
  cleanup();
  vi.unstubAllGlobals();
});

const T = (n: number) => `aaaaaaaa-0000-4000-8000-00000000000${n}`;
const card = (n: number) => screen.queryByTestId(`takes-card-${T(n)}`);
const more = () => fireEvent.click(screen.getByText("More Takes"));
/** Lets answers land and the screen settle. */
const calm = () => act(async () => void (await new Promise((r) => setTimeout(r, 100))));
const comeBack = () => act(async () => {
  for (const f of [...onFocus]) f();
  await new Promise((r) => setTimeout(r, 100));
});

/** Watches these cards from now on: the ones that left the screen, even if only for a moment. */
const watchCards = (...ns: number[]) => {
  const left = new Set<number>();
  const look = () => ns.forEach((n) => void (card(n) || left.add(n)));
  look();
  watching = new MutationObserver(look);
  watching.observe(document.body, { childList: true, subtree: true });
  return left;
};
let watching: MutationObserver | undefined;

/** Taps what a wait has found, once it can take the tap. */
const tap = async (found: Promise<HTMLElement>) => {
  const el = await found;
  wired();
  fireEvent.click(el);
};
/** Your own Take's menu, by its whole name: the card is drawn before the place's name is read. */
const openMenu = () => tap(screen.findByLabelText("More for your Take at Saffron Yard"));

/** Three pages of one Take each. `hold` keeps the next answer for a page, or for a reaction, waiting until let go. */
async function setup() {
  const h = await b17Harness();
  h.world.seenScript = [[["take", T(1)]], [["take", T(2)]], [["take", T(3)]]];
  const next = globalThis.fetch;
  const gates = new Map<string, Promise<void>>();
  vi.stubGlobal("fetch", (async (url: string, init?: RequestInit) => {
    const u = new URL(url, "http://api.test");
    if (u.pathname.endsWith("/me/seen")) await gates.get(`page ${u.searchParams.get("page") ?? 0}`);
    if (u.pathname.includes("/reactions/")) return new Response(JSON.stringify({ counts: { yummy: 3 }, mine: ["yummy"] }), { status: 200, headers: { "content-type": "application/json" } });
    return next(url, init);
  }) as typeof fetch);
  const hold = (what: string) => {
    let go = () => {};
    gates.set(what, new Promise<void>((r) => (go = r)));
    return () => act(async () => {
      gates.delete(what);
      go();
      await new Promise((r) => setTimeout(r, 100));
    });
  };
  render(h.wrap(<TakesFeed />));
  await screen.findByTestId(`takes-card-${T(1)}`);
  return { h, hold };
}

describe("older friends' Takes", () => {
  it("stay when the screen comes back into view, read again from the top", async () => {
    const { h, hold } = await setup();
    more();
    await screen.findByTestId(`takes-card-${T(2)}`);
    await calm();
    wired(); // the feed notes how far it was read once the page is drawn
    h.world.calls.length = 0;
    const left = watchCards(1, 2);
    // Held, so that a list that empties while it is read again is seen to.
    const letPage = hold("page 0");
    await comeBack();
    await letPage();
    await waitFor(() => expect(h.world.callsTo("GET", "/me/seen")).toHaveLength(2));
    await calm();
    expect(card(1)).toBeTruthy();
    expect(card(2)).toBeTruthy();
    expect([...left]).toEqual([]);
    expect(card(3)).toBeNull();
    expect(h.world.callsTo("GET", "/me/seen")).toHaveLength(2);
  });

  it("stay when the screen comes back while the next page is still on its way", async () => {
    const { hold } = await setup();
    const letPage = hold("page 1");
    more();
    await comeBack();
    await letPage();
    await waitFor(() => expect(card(2)).toBeTruthy());
    expect(card(1)).toBeTruthy();
  });

  it("keep a reaction given while they load", async () => {
    const { hold } = await setup();
    const letPage = hold("page 1");
    more();
    const yummy = () => within(card(1)!).getByRole("button", { name: /Yummy/ });
    await act(async () => {
      fireEvent.click(yummy());
      await new Promise((r) => setTimeout(r, 100));
    });
    expect(yummy().textContent).toContain("3");
    await letPage();
    await waitFor(() => expect(card(2)).toBeTruthy());
    expect(yummy().textContent).toContain("3");
    expect(yummy().getAttribute("aria-selected")).toBe("true");
  });
});

describe("reading the feed again", () => {
  const two = async () => {
    const s = await setup();
    more();
    await screen.findByTestId(`takes-card-${T(2)}`);
    await calm();
    wired(); // the feed notes how far it was read once the page is drawn
    return s;
  };

  it("keeps a reaction given while it reads", async () => {
    const { hold } = await two();
    const letPage = hold("page 1");
    const left = watchCards(1, 2);
    await comeBack();
    const yummy = () => within(card(1)!).getByRole("button", { name: /Yummy/ });
    fireEvent.click(yummy());
    await calm();
    await waitFor(() => expect(yummy().textContent).toContain("3"));
    await letPage();
    expect(card(2)).toBeTruthy();
    expect([...left]).toEqual([]);
    expect(yummy().textContent).toContain("3");
    expect(yummy().getAttribute("aria-selected")).toBe("true");
  });

  it("keeps the list, and says so, when a page fails; the next read clears the line", async () => {
    const { h } = await two();
    h.world.failing.add("GET /me/seen?page=1");
    const left = watchCards(1, 2);
    await comeBack();
    expect(await screen.findByText(STALE)).toBeTruthy();
    expect(card(1)).toBeTruthy();
    expect(card(2)).toBeTruthy();
    h.world.failing.clear();
    await comeBack();
    await waitFor(() => expect(screen.queryByText(STALE)).toBeNull());
    expect(card(2)).toBeTruthy();
    expect([...left]).toEqual([]);
  });

  it("starts at the first page after another tab", async () => {
    await two();
    wired();
    fireEvent.click(screen.getByText("Yours"));
    await screen.findByTestId(`takes-card-${MY_TAKE}`);
    fireEvent.click(screen.getByText("Friends"));
    await screen.findByTestId(`takes-card-${T(1)}`);
    await calm();
    // The older card goes when the list is drawn again, which can be a moment later.
    await waitFor(() => expect(card(2)).toBeNull());
  });

  it("does not bring back a Take it left out when an older page lands late", async () => {
    const { h, hold } = await setup();
    const letPage = hold("page 1");
    more();
    h.world.seenScript = [[["take", T(4)]], [["take", T(2)]]];
    await comeBack();
    expect(card(1)).toBeNull();
    await letPage();
    expect(card(4)).toBeTruthy();
    expect(card(2)).toBeTruthy();
    expect(card(1)).toBeNull();
  });
});

describe("a delete that fails", () => {
  it("does not leave its question open for the next person to sign in", async () => {
    const { h } = await setup();
    h.world.failing.add("DELETE /takes/:id");
    wired();
    fireEvent.click(screen.getByText("Yours"));
    await screen.findByTestId(`takes-card-${MY_TAKE}`);
    await openMenu();
    await tap(screen.findByTestId("your-take-delete"));
    await tap(screen.findByTestId("your-take-delete-confirm"));
    await screen.findByText(/went wrong|try again|couldn/i);
    const { session } = h.deps;
    await act(async () => session.signOut());
    await waitFor(() => expect(screen.queryByTestId("your-take-delete-confirm")).toBeNull());
    await act(async () => {
      h.api.nextPerson();
      await session.startPhone(h.api.phone);
      await session.verifyPhone(h.api.phone, "123456");
    });
    await screen.findByTestId(`takes-card-${T(1)}`);
    expect(screen.queryByTestId("your-take-delete-confirm")).toBeNull();
  });

  it("says so in the sheet that asked, where the person is looking, and the next try can work", async () => {
    const { h } = await setup();
    h.world.failing.add("DELETE /takes/:id");
    wired();
    fireEvent.click(screen.getByText("Yours"));
    await screen.findByTestId(`takes-card-${MY_TAKE}`);
    const ask = async () => {
      await openMenu();
      await tap(screen.findByTestId("your-take-delete"));
      return screen.findByTestId("your-take-delete-confirm");
    };
    fireEvent.click(await ask());
    // The sheet is the smallest box holding both its title and its button.
    const sheet = () => {
      let el = screen.getByTestId("your-take-delete-confirm");
      while (el.parentElement && !el.textContent?.includes("Delete this Take?")) el = el.parentElement;
      return el;
    };
    await waitFor(() => expect(within(sheet()).getByText(/went wrong|try again|couldn/i)).toBeTruthy());
    expect(within(sheet()).getByTestId("your-take-delete-confirm")).toBeTruthy();
    expect(screen.getAllByText(/went wrong|try again|couldn/i)).toHaveLength(1);

    // Left alone and asked again, the old line is gone.
    fireEvent.click(within(sheet()).getByText("Keep it"));
    await ask();
    expect(screen.queryByText(/went wrong|try again|couldn/i)).toBeNull();

    h.world.failing.clear();
    fireEvent.click(screen.getByTestId("your-take-delete-confirm"));
    await waitFor(() => expect(screen.queryByTestId(`takes-card-${MY_TAKE}`)).toBeNull());
  });
});

describe("your own older Takes, under Yours", () => {
  const MARK = "2026-01-02T00:00:00.000Z";

  /** Two pages of your own Takes, one card each, the second under the server's marker. */
  async function yours() {
    const h = await b17Harness();
    const next = globalThis.fetch;
    const asked: Array<string | null> = [];
    vi.stubGlobal("fetch", (async (url: string, init?: RequestInit) => {
      const u = new URL(url, "http://api.test");
      if (!u.pathname.endsWith("/me/takes")) return next(url, init);
      const before = u.searchParams.get("before");
      asked.push(before);
      const { takes } = (await (await next(url, init)).json()) as { takes: Array<{ id: string }> };
      const body = before ? { takes: [{ ...takes[0]!, id: T(9) }], nextBefore: null } : { takes, nextBefore: MARK };
      return new Response(JSON.stringify(body), { status: 200, headers: { "content-type": "application/json" } });
    }) as typeof fetch);
    render(h.wrap(<TakesFeed />));
    wired();
    fireEvent.click(await screen.findByText("Yours"));
    await screen.findByTestId(`takes-card-${MY_TAKE}`);
    await calm();
    return { asked };
  }

  it("go on by the server's marker, and stay when the screen comes back", async () => {
    const { asked } = await yours();
    wired();
    fireEvent.click(screen.getByText("More Takes"));
    await screen.findByTestId(`takes-card-${T(9)}`);
    expect(card(9)).toBeTruthy();
    expect(screen.queryByTestId(`takes-card-${MY_TAKE}`)).toBeTruthy();
    expect(screen.queryByText("More Takes")).toBeNull();
    expect(asked.filter((b) => b !== null)).toEqual([MARK]);
    wired();
    asked.length = 0;
    await comeBack();
    await waitFor(() => expect(asked).toEqual([null, MARK]));
    expect(card(9)).toBeTruthy();
  });
});

describe("a later page belongs to its tab", () => {
  const FAILED = "That didn't work on our side. Try again in a moment.";
  const MARK = "2026-01-02T00:00:00.000Z";
  const both = async () => {
    const s = await setup();
    const next = globalThis.fetch;
    let letMine: ((ok: boolean) => void) | null = null;
    vi.stubGlobal("fetch", (async (url: string, init?: RequestInit) => {
      const u = new URL(url, "http://api.test");
      if (!u.pathname.endsWith("/me/takes")) return next(url, init);
      if (u.searchParams.get("before") && !(await new Promise<boolean>((r) => (letMine = r)))) return new Response("{}", { status: 500 });
      const { takes } = (await (await next(url, init)).json()) as { takes: unknown[] };
      return new Response(JSON.stringify({ takes, nextBefore: MARK }), { status: 200, headers: { "content-type": "application/json" } });
    }) as typeof fetch);
    const tab = async (name: "Friends" | "Yours") => {
      wired();
      fireEvent.click(screen.getByText(name));
      await screen.findByTestId(`takes-card-${name === "Yours" ? MY_TAKE : T(1)}`);
      await calm();
    };
    const failMine = async () => {
      await waitFor(() => expect(letMine).not.toBeNull());
      await act(async () => letMine!(false));
      await calm();
    };
    return { ...s, tab, failMine };
  };
  const failed = () => screen.queryAllByText(/didn't work on our side|went wrong|try again/i).map((el) => el.textContent);

  it("a failure under Yours is not said under Friends, whether it comes before or after the change of tab", async () => {
    const { tab, failMine } = await both();
    await tab("Yours");
    more();
    await failMine();
    expect(failed()).toHaveLength(1);
    await tab("Friends");
    expect(failed()).toEqual([]);
    cleanup();

    const late = await both();
    await late.tab("Yours");
    more();
    await calm();
    await late.tab("Friends");
    await late.failMine();
    expect(failed()).toEqual([]);
  });

  it("nor one under Friends under Yours", async () => {
    const { h, hold, tab } = await both();
    h.world.failing.add("GET /me/seen?page=1");
    more();
    await screen.findByText(FAILED);
    await tab("Yours");
    expect(failed()).toEqual([]);
    await tab("Friends");
    expect(failed()).toEqual([]);
    const letPage = hold("page 1");
    more();
    await calm();
    await tab("Yours");
    await letPage();
    expect(failed()).toEqual([]);
  });

  it("an older page of Friends lands only under the end it was asked for, after a change of tab", async () => {
    const { hold, tab } = await both();
    more();
    await screen.findByTestId(`takes-card-${T(2)}`);
    await calm();
    await tab("Yours");
    const letFirst = hold("page 0");
    const letThird = hold("page 2");
    await tab("Friends");
    // Still as far as it had been read; the next page is asked for from there.
    expect(card(2)).toBeTruthy();
    more();
    await calm();
    await letFirst();
    await waitFor(() => expect(card(2)).toBeNull());
    await letThird();
    expect(card(3)).toBeNull();
    more();
    await screen.findByTestId(`takes-card-${T(2)}`);
    await calm();
    more();
    await screen.findByTestId(`takes-card-${T(3)}`);
    expect(screen.queryByText("More Takes")).toBeNull();
  });
});
