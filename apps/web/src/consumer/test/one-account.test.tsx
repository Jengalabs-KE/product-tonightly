// @vitest-environment jsdom
// Sign-up on the web: every save belongs to the account that started it, a no is never overtaken by the yes before it,
// and a save whose answer never arrived is not taken as one that did not happen. The API is a stub; all data is made up.
import { act, useEffect, type ReactElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const nav = vi.hoisted(() => ({ search: "", replace: vi.fn() }));
vi.mock("next/navigation", () => {
  const router = { push: vi.fn(), replace: nav.replace };
  return { useRouter: () => router, useSearchParams: () => new URLSearchParams(nav.search), usePathname: () => "/sign-in" };
});

const { SessionProvider, useSession } = await import("../session/SessionProvider");
const { SignIn } = await import("../session/SignIn");
const { TERMS_VERSION } = await import("../session/onboarding");
const { readBrowserSaves, toggleBrowserSave } = await import("../session/browserKept");

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const A = "u-made-up-a";
const B = "u-made-up-b";
const user = (id: string, firstName: string | null) => ({ id, kind: "member", firstName, declared18Plus: true, deleteAt: null });
const session = (id: string, firstName: string | null) => ({
  accessToken: `token-${id}`, refreshToken: `refresh-${id}`, sessionId: "s1", isNewAccount: false,
  expiresAt: new Date(Date.now() + 900_000).toISOString(), sessionEndsAt: new Date(Date.now() + 86_400_000).toISOString(), user: user(id, firstName),
});

/** Every change the stub API carried out, and for whom. */
let done: Array<{ key: string; who: string | null; body: Record<string, unknown> }>;
/** The next call of this name waits before the API sees it, or loses its answer. */
let held: Array<{ key: string; gate: Promise<void> }>;
let lost: string[];
let returning: string | null;
/** The food facts the stub API holds. */
let food: Record<string, unknown> | null;
const hold = (key: string) => {
  let open!: () => void;
  held.push({ key, gate: new Promise<void>((r) => (open = r)) });
  return async () => { await act(async () => open()); await settle(); };
};
function stubFetch() {
  vi.stubGlobal("fetch", vi.fn(async (url: string, init?: RequestInit) => {
    const key = `${init?.method ?? "GET"} ${new URL(url, "http://web.test").pathname}`;
    const who = (init?.headers as Record<string, string>)?.authorization?.replace("Bearer token-", "") ?? null;
    const body = init?.body ? (JSON.parse(String(init.body)) as Record<string, unknown>) : {};
    const reply = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { "content-type": "application/json" } });
    const i = held.findIndex((h) => h.key === key);
    if (i >= 0) await held.splice(i, 1)[0]!.gate;
    if (key !== "GET /me") done.push({ key, who, body });
    if (key === "PUT /me/sensitive") {
      const { was, ...lists } = body;
      // As the API: refused when it is based on food facts the account no longer holds.
      if (was && JSON.stringify(was) !== JSON.stringify(food ?? { allergies: [], diet: [], faithRules: [] }))
        return reply({ error: { code: "conflict", message: "Your food needs changed somewhere else. Look at them again, then save." } }, 409);
      food = lists;
    }
    if (key === "POST /me/consents" && body.type === "sensitive_profile" && body.granted === false) food = null;
    if (lost.includes(key)) {
      lost.splice(lost.indexOf(key), 1);
      throw new TypeError("Failed to fetch");
    }
    if (key === "POST /auth/otp/start") return reply({ resendAfterSeconds: 30, expiresInSeconds: 300 });
    if (key === "POST /auth/otp/verify") return reply(session(A, returning));
    if (key === "PATCH /me") return reply(user(who!, String(body.firstName ?? "Made-up")));
    if (key === "GET /me/sensitive") return foodDown ? reply({ error: { code: "unavailable", message: "Try again." } }, 503) : reply({ sensitive: food });
    return reply({ ok: true });
  }));
}
/** The stub API cannot give the food facts. */
let foodDown = false;
const sent = (key: string) => done.filter((d) => d.key === key);

let root: Root | null = null;
let box: HTMLElement;
let ctx!: ReturnType<typeof useSession>;
function Probe() {
  const s = useSession();
  useEffect(() => { ctx = s; });
  return null;
}
const settle = () => act(async () => { for (let i = 0; i < 12; i++) await new Promise((r) => setTimeout(r, 0)); });
async function mount(node: ReactElement) {
  box = document.body.appendChild(document.createElement("div"));
  root = createRoot(box);
  await act(async () => root!.render(<SessionProvider><Probe />{node}</SessionProvider>));
  await settle();
}
const click = async (el: Element | null | undefined) => {
  expect(el).toBeTruthy();
  await act(async () => (el as HTMLElement).click());
  await settle();
};
const button = (name: string) => [...document.querySelectorAll("button")].find((b) => b.textContent === name);
const step = () => box.querySelector("[data-step]")?.getAttribute("data-step");
const submit = async () => {
  await act(async () => box.querySelector("form")!.requestSubmit());
  await settle();
};
async function type(selector: string, value: string) {
  const el = box.querySelector(selector) as HTMLInputElement;
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(el, value);
    el.dispatchEvent(new Event("input", { bubbles: true }));
  });
}
/** Signed in with no name yet: the form opens at the name step. */
async function atName() {
  localStorage.setItem("tn.session.v1", JSON.stringify(session(A, null)));
  localStorage.setItem(`tonightly.terms.${A}`, JSON.stringify({ version: TERMS_VERSION, acceptedAt: "2026-12-01T09:00:00.000Z", sent: true }));
  await mount(<SignIn />);
  expect(step()).toBe("name");
  await type("input[name=firstName]", "Amina");
}
async function atTaste() {
  await atName();
  await submit();
  await act(() => vi.waitFor(() => expect(step()).toBe("taste")));
}
async function throughTaste() {
  await atTaste();
  await submit();
  await act(() => vi.waitFor(() => expect(step()).toBe("needs")));
  await settle();
}
async function atFood() {
  await throughTaste();
  await click(button("Halal"));
  expect(step()).toBe("food-consent");
  await click(box.querySelector("input[type=checkbox]"));
}
async function withHalal() {
  await atFood();
  await submit();
  await act(() => vi.waitFor(() => expect(step()).toBe("needs")));
}
/** The first person leaves this browser and the next one signs in. */
async function nextPerson() {
  await act(async () => { await ctx.signOut(); });
  await act(async () => ctx.signedIn(session(B, "Baraka") as never));
  await settle();
}
const FOOD = "PUT /me/sensitive";
const CONSENT = "POST /me/consents";
const place = (n: number) => ({ kind: "place", placeId: `00000000-0000-4000-8000-00000000000${n}` }) as const;

beforeEach(() => {
  vi.stubEnv("NODE_ENV", "production"); // these stubs are smaller than the contract
  localStorage.clear();
  done = [];
  held = [];
  lost = [];
  returning = null;
  food = null;
  foodDown = false;
  nav.search = "";
  nav.replace.mockClear();
  stubFetch();
});
afterEach(async () => {
  if (root) await act(async () => root!.unmount());
  root = null;
  document.body.innerHTML = "";
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe("two people in turn in one browser", () => {
  it("saves that did not all move in are neither sent nor kept for the next person", async () => {
    await atName();
    for (const n of [1, 2]) toggleBrowserSave(localStorage, place(n), `Made-up place ${n}`);
    const open = hold("PUT /me/saves");
    await submit();
    await act(() => vi.waitFor(() => expect(held).toHaveLength(0)));
    await nextPerson();
    await open();
    expect(sent("PUT /me/saves").map((d) => d.who)).toEqual([A]);
    expect(readBrowserSaves(localStorage)).toEqual([]);
  });

  it("taste picks still waiting are not saved for the next person", async () => {
    await atTaste();
    await click(button("Brunch"));
    await click(button("Personalise for me"));
    const open = hold(CONSENT);
    await submit();
    await nextPerson();
    await open();
    expect(sent("PUT /me/taste")).toEqual([]);
  });

  it("a late answer about one person does not become the next person's account", async () => {
    await atName();
    const open = hold("PATCH /me");
    await submit();
    await nextPerson();
    await open();
    expect(ctx.state.me).toMatchObject({ id: B, firstName: "Baraka" });
    expect(JSON.parse(localStorage.getItem("tn.session.v1")!).user).toMatchObject({ id: B, firstName: "Baraka" });
  });

  it("a sign-in that finishes late does not move the next person off their page", async () => {
    nav.search = "mode=create&next=/plans";
    returning = "Amina";
    await mount(<SignIn />);
    await click(box.querySelector("[data-testid=terms] input"));
    await type("input[name=phone]", "+254000123456");
    await submit();
    await act(() => vi.waitFor(() => expect(step()).toBe("code")));
    toggleBrowserSave(localStorage, place(1), "Made-up place 1");
    await type("input[name=code]", "123456");
    const open = hold("PUT /me/saves");
    await submit();
    await act(() => vi.waitFor(() => expect(held).toHaveLength(0)));
    lost.push("PUT /me/saves");
    await nextPerson();
    nav.replace.mockClear();
    await open();
    expect(nav.replace).not.toHaveBeenCalled();
  });
});

describe("a no to food needs", () => {
  it("is not overtaken by the yes before it", async () => {
    await atFood();
    const open = hold(CONSENT);
    await submit();
    expect(button("Skip")!.disabled).toBe(true);
    await click(button("Skip"));
    await open();
    expect(sent(CONSENT).map((d) => d.body.granted)).toEqual([true]);
    expect(step()).toBe("needs");
    expect(box.querySelector("form")!.textContent).toContain("Saved only to filter places");
  });

  it("said after a yes with no answer is sent, and no food need follows", async () => {
    await atFood();
    lost.push(CONSENT);
    await submit();
    expect(step()).toBe("food-consent");
    await click(button("Skip"));
    expect(sent(CONSENT).map((d) => d.body.granted)).toEqual([true, false]);
    await submit();
    expect(step()).toBe("done");
    expect(sent(FOOD)).toEqual([]);
  });
});

describe("a save with no answer", () => {
  it("food needs taken off after it leave the account at Done, and Skip is not offered", async () => {
    await withHalal();
    lost.push(FOOD);
    await submit();
    expect(step()).toBe("needs");
    await click(button("Halal"));
    expect(button("Skip")).toBeUndefined();
    await submit();
    expect(step()).toBe("done");
    expect(sent(FOOD).map((d) => d.body)).toEqual([
      { allergies: [], diet: [], faithRules: ["halal"], was: { allergies: [], diet: [], faithRules: [] } },
      { allergies: [], diet: [], faithRules: [], was: { allergies: [], diet: [], faithRules: ["halal"] } },
    ]);
  });

  it("a personalisation answer changed after it is sent at Next, and Skip is not offered", async () => {
    await atTaste();
    await click(button("Personalise for me"));
    lost.push(CONSENT);
    await submit();
    expect(step()).toBe("taste");
    await click(button("Show popular picks"));
    expect(button("Skip")).toBeUndefined();
    await submit();
    expect(step()).toBe("needs");
    expect(sent(CONSENT).map((d) => d.body.granted)).toEqual([true, false]);
  });

  it("nothing can be changed on the page while its answers are on their way", async () => {
    await withHalal();
    const open = hold(FOOD);
    await submit();
    await click(button("Halal"));
    await click(button("Skip"));
    expect(step()).toBe("needs");
    await open();
    expect(step()).toBe("done");
    expect(sent(FOOD).map((d) => d.body.faithRules)).toEqual([["halal"]]);
  });
});

describe("the look of the pages", () => {
  /** The filled buttons on the page: a page has one main thing to do. */
  const filled = () => [...box.querySelectorAll("button.tn-btn")].filter((b) => !/tn-btn-(secondary|ghost)/.test(b.className)).map((b) => b.textContent);
  /** The words under a field, tied to it for a screen reader. */
  const under = (selector: string) => {
    const id = box.querySelector(selector)!.getAttribute("aria-describedby");
    return id && document.getElementById(id)!.textContent;
  };

  it("a number that can not be one is said under its field, before anything is sent, and goes as you type", async () => {
    await mount(<SignIn />);
    await type("input[name=phone]", "071234567890");
    await submit();
    expect(under("input[name=phone]")).toBe("That number doesn't look right. Check it and try again.");
    expect(document.activeElement).toBe(box.querySelector("input[name=phone]"));
    expect(sent("POST /auth/otp/start")).toEqual([]);
    await type("input[name=phone]", "0712 345 67");
    expect(under("input[name=phone]")).toBeNull();
  });

  it.each(["0712 345 678", "712345678", "+254 712 345 678", "254712345678"])("%s is taken, and the next page shows the number in full", async (typed) => {
    await mount(<SignIn />);
    await type("input[name=phone]", typed);
    await submit();
    expect(step()).toBe("code");
    expect(sent("POST /auth/otp/start")[0]!.body.phone).toBe(typed);
    expect(box.textContent).toContain("We sent six digits to +254 712 345 678.");
  });

  it("a wrong code is said under its field, and goes with a new one", async () => {
    await mount(<SignIn />);
    await type("input[name=phone]", "+254000123456");
    await submit();
    await type("input[name=code]", "111111");
    const real = fetch;
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ error: { code: "code_wrong", message: "No." } }), { status: 400, headers: { "content-type": "application/json" } })));
    await submit();
    expect(under("input[name=code]")).toMatch(/^That code didn't work\. Check the last text from Plansy\./);
    expect(box.querySelector(".tn-notice")).toBeNull();
    expect(document.activeElement).toBe(box.querySelector("input[name=code]"));
    vi.stubGlobal("fetch", real);
    await type("input[name=code]", "11111");
    expect(under("input[name=code]")).toBeNull();
  });

  it("each page has one filled button, and the ways past it are plain words", async () => {
    await mount(<SignIn />);
    expect(filled()).toEqual(["Send code"]);
    expect(button("Look around first, no account")!.className).toBe("c-link-btn");
    // The bar above has the logo.
    expect(box.querySelector('[aria-label="Plansy"]')).toBeNull();
    await act(async () => root!.unmount());
    await throughTaste();
    expect(box.querySelector("h1")!.textContent).toBe("Any food needs?");
    expect(filled()).toEqual(["Done"]);
    expect(button("Skip")!.className).toBe("c-link-btn");
  });

  it("the two answers about food needs are equal, and Back sends nothing and keeps nothing", async () => {
    await atFood();
    const [yes, no] = [button("Save")!, button("Skip")!];
    expect(yes.className).toBe(no.className);
    expect(filled()).toEqual([]);
    const before = done.length;
    await click(button("Back"));
    expect(step()).toBe("needs");
    expect(done).toHaveLength(before);
    expect(button("Halal")!.outerHTML).not.toMatch(/aria-(pressed|selected|checked)="true"/);
  });

  it.each([["", "Go to Today"], ["next=/plans", "Go on"]])("the last button says where it goes (%s)", async (search, words) => {
    nav.search = search;
    await throughTaste();
    await submit();
    expect(step()).toBe("done");
    expect(filled()).toEqual([words]);
  });
});

describe("what the account already holds", () => {
  const HELD = { allergies: ["peanut", "tree_nut", "shellfish"], diet: [], faithRules: [] };

  it("is shown ticked, and stays when a food need is added", async () => {
    food = HELD;
    await throughTaste();
    for (const name of ["Nut allergy", "Shellfish allergy"]) expect(button(name)!.outerHTML).toMatch(/aria-(pressed|selected|checked)="true"/);
    await click(button("Halal"));
    await submit();
    expect(step()).toBe("done");
    expect(sent(FOOD).map((d) => d.body)).toEqual([{ ...HELD, faithRules: ["halal"], was: HELD }]);
  });

  it("that cannot be read is said, with nothing to tap; Try again shows it", async () => {
    food = HELD;
    foodDown = true;
    await throughTaste();
    expect(box.textContent).toContain("We couldn't check the food needs on your account");
    expect(button("Halal")).toBeUndefined();
    foodDown = false;
    await click(button("Try again"));
    expect(button("Shellfish allergy")).toBeTruthy();
    expect(sent(FOOD)).toEqual([]);
  });

  it("an allergy added on another device in the moment of the save: the page says so and stays, and Done again keeps both", async () => {
    await withHalal();
    const open = hold(FOOD);
    await submit();
    food = HELD;
    await open();
    expect(step()).toBe("needs");
    expect(box.textContent).toContain("changed somewhere else");
    expect(food).toEqual(HELD);
    await submit();
    expect(step()).toBe("done");
    expect(food).toEqual({ ...HELD, faithRules: ["halal"] });
  });

  it("an allergy added on another device while the page was open stays", async () => {
    await withHalal();
    food = HELD;
    await submit();
    expect(food).toEqual({ ...HELD, faithRules: ["halal"] });
  });
});
