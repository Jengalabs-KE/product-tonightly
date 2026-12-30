/**
 * pxwalk14 round 1, major 1: the newest answer on the sign-in page is the one that shows. Each test starts from a
 * wrong code. The page's states are kept by hand and its real server actions run; only the sign-in service is a stand-in.
 */
import * as React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

(globalThis as { React?: unknown }).React = React;

type Act = (prev: unknown, form: FormData) => Promise<unknown>;
const h = vi.hoisted(() => ({
  hand: false,
  at: 0,
  states: [] as unknown[],
  codes: {} as Record<string, string>,
  sent: [] as string[],
  sendError: null as null | { message: string; status: number },
}));

vi.mock("react", async (original) => {
  const real = await original<typeof React>();
  const kept = (init: unknown) => {
    const i = h.at++;
    if (!(i in h.states)) h.states[i] = init;
    return i;
  };
  return {
    ...real,
    useState: (init: unknown) => {
      if (!h.hand) return real.useState(init);
      const i = kept(init);
      return [h.states[i], (v: unknown) => { h.states[i] = v; }];
    },
    useActionState: (fn: Act, init: unknown) => {
      if (!h.hand) return real.useActionState(fn as never, init as never);
      const i = kept(init);
      return [h.states[i], async (form: FormData) => { h.states[i] = await fn(h.states[i], form); }, false];
    },
  };
});
vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: () => {} }));
vi.mock("next/headers", () => ({ cookies: async () => ({ set() {}, delete() {} }) }));
vi.mock("next/navigation", () => ({ redirect: (to: string) => { throw new Error(`REDIRECT ${to}`); } }));
vi.mock("../../src/server/data.ts", () => ({}));
vi.mock("../../src/server/env.ts", () => ({ env: () => ({ production: false }) }));
vi.mock("../../src/server/api/index.ts", () => ({ runAction: vi.fn() }));
vi.mock("../../src/server/session.ts", () => ({ requireStaff: vi.fn(), currentSession: async () => ({ kind: "staff", staff: { roles: ["curator"] } }) }));
vi.mock("../../src/server/supabase.ts", () => ({
  authClient: () => ({
    auth: {
      signInWithOtp: async ({ email }: { email: string }) => {
        if (h.sendError) return { error: h.sendError };
        h.sent.push(email);
        return { error: null };
      },
      verifyOtp: async ({ email, token }: { email: string; token: string }) =>
        h.codes[email] === token
          ? { data: { session: { access_token: "a", refresh_token: "r", expires_at: 0 } }, error: null }
          : { data: { session: null }, error: { message: "Token has expired or is invalid", status: 403 } },
    },
  }),
}));

const { SignInForm } = await import("../../app/sign-in/SignInForm.tsx");

type Props = Record<string, unknown> & { children?: React.ReactNode };
function all(node: React.ReactNode, type: string): React.ReactElement<Props>[] {
  if (Array.isArray(node)) return node.flatMap((n) => all(n as React.ReactNode, type));
  if (!React.isValidElement<Props>(node)) return [];
  return [...(node.type === type ? [node] : []), ...all(node.props.children, type)];
}
const page = () => {
  h.at = 0;
  h.hand = true;
  const tree = SignInForm();
  h.hand = false;
  return tree;
};
const text = () => renderToStaticMarkup(<>{page()}</>).replace(/<[^>]*>/g, "\n");
/** Sends the form whose button says this, with what is typed over what the boxes hold. */
async function press(words: string, typed: Record<string, string> = {}) {
  const form = all(page(), "form").find((f) => renderToStaticMarkup(<>{f.props.children}</>).includes(`>${words}</button>`));
  if (!form) throw new Error(`no form with “${words}”`);
  const data = new FormData();
  for (const box of all(form, "input")) data.set(String(box.props.name), typed[String(box.props.name)] ?? String(box.props.value ?? box.props.defaultValue ?? ""));
  await (form.props.action as (f: FormData) => Promise<void>)(data);
}
const click = (words: string) => {
  const button = all(page(), "button").find((b) => b.props.children === words);
  if (!button) throw new Error(`no button “${words}”`);
  (button.props.onClick as () => void)();
};

const A = "achieng@example.test";
const B = "baraka@example.test";
const WRONG = "That code is wrong or has expired.";
const ON_ITS_WAY = "If this address has a staff account, an email is on its way.";

beforeEach(async () => {
  Object.assign(h, { hand: false, at: 0, states: [], codes: { [A]: "111111", [B]: "222222" }, sent: [], sendError: null });
  await press("Send me a code", { email: A });
  await press("Sign in", { code: "999999" });
  expect(text()).toContain(WRONG);
});

describe("signing in, after a wrong code", () => {
  it("another email: the page names it, drops the old answer, and its right code signs in", async () => {
    click("Use another email");
    expect(text()).toContain("Work email");
    expect(text()).not.toContain(WRONG);
    await press("Send me a code", { email: B });
    expect(h.sent).toEqual([A, B]);
    expect(text()).toContain(`Code sent to ${B}.`);
    expect(text()).toContain(ON_ITS_WAY);
    expect(text()).not.toContain(WRONG);
    await expect(press("Sign in", { code: "222222" })).rejects.toThrow("REDIRECT /");
  });

  it("send again: the page says an email is on its way, not that the code is wrong", async () => {
    await press("Send again");
    expect(h.sent).toEqual([A, A]);
    expect(text()).toContain(ON_ITS_WAY);
    expect(text()).not.toContain(WRONG);
    await press("Sign in", { code: "999999" });
    expect(text()).toContain(WRONG);
    expect(text()).not.toContain(ON_ITS_WAY);
    await expect(press("Sign in", { code: "111111" })).rejects.toThrow("REDIRECT /");
  });

  /** pxwalk14 round 2, minor 1. */
  it("send again, not sent: the code box stays, and the code the person holds signs in", async () => {
    h.sendError = { message: "email rate limit exceeded", status: 429 };
    await press("Send again");
    expect(text()).toContain("Too many codes asked for.");
    expect(text()).toContain(`Code sent to ${A}.`);
    h.sendError = { message: "service unavailable", status: 503 };
    await press("Send again");
    expect(text()).toContain(`Code sent to ${A}.`);
    await expect(press("Sign in", { code: "111111" })).rejects.toThrow("REDIRECT /");
  });

  it("another email, not sent: the page asks for the email, as no code went to it", async () => {
    h.sendError = { message: "email rate limit exceeded", status: 429 };
    click("Use another email");
    await press("Send me a code", { email: B });
    expect(text()).toContain("Work email");
    expect(text()).not.toContain("Code sent to");
  });

  it("an address with no account reads the same as one that has it", async () => {
    const answer = async (email: string) => {
      click("Use another email");
      await press("Send me a code", { email });
      return text().replaceAll(email, "ADDRESS");
    };
    const known = await answer(B);
    expect(known).toContain("Code sent to ADDRESS.");
    h.sendError = { message: "Signups not allowed for otp", status: 422 };
    expect(await answer("nobody@example.test")).toBe(known);
  });
});
