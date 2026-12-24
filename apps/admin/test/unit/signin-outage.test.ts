/**
 * When the database or the sign-in service is down, staff are told it is our fault: never that an
 * email is on its way, that they have no role, or that they are signed out. Nobody gets further in.
 */
import * as React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

(globalThis as { React?: unknown }).React = React;

type Failure = { message: string; status?: number } | null;

const state = vi.hoisted(() => ({
  signedIn: true,
  getUser: null as Failure,
  roles: null as Failure,
  me: null as Failure,
  send: (() => null) as (email: string) => Failure,
  verify: null as Failure,
  factors: null as Failure,
  challenge: null as Failure,
  deleted: 0,
}));

vi.mock("next/navigation", () => ({
  notFound: () => {
    throw new Error("NEXT_NOT_FOUND");
  },
  redirect: (to: string) => {
    throw new Error(`NEXT_REDIRECT ${to}`);
  },
}));
vi.mock("next/cache", () => ({ revalidatePath: () => {} }));
vi.mock("next/headers", () => ({
  headers: async () => new Headers(),
  cookies: async () => ({
    get: () => (state.signedIn ? { value: "cookie" } : undefined),
    set: () => {},
    delete: () => {
      state.deleted++;
    },
  }),
}));
vi.mock("../../src/server/session-cookie.ts", () => ({
  SESSION_COOKIE: "session",
  cookieOptions: () => ({}),
  encodeSession: () => "cookie",
  decodeSession: (v: string | undefined) => (v ? { accessToken: "staff-token", refreshToken: "r", expiresAt: 0 } : null),
  needsRefresh: () => true,
  jwtClaims: () => ({ aal: "aal1" }),
}));
const session = { access_token: "a", refresh_token: "r", expires_at: 0 };
vi.mock("../../src/server/supabase.ts", () => ({
  authClient: () => ({
    auth: {
      getUser: async () => ({ data: { user: state.getUser ? null : { id: "u1" } }, error: state.getUser }),
      signInWithOtp: async ({ email }: { email: string }) => ({ error: state.send(email) }),
      verifyOtp: async () => ({ data: { session: state.verify ? null : session }, error: state.verify }),
      setSession: async () => ({ error: null }),
      mfa: {
        listFactors: async () => ({ data: state.factors ? null : { totp: [{ id: "f", status: "verified" }] }, error: state.factors }),
        challengeAndVerify: async () => ({ data: null, error: state.challenge }),
      },
    },
  }),
  staffClient: () => ({
    from: (table: string) => ({
      select: () => ({
        eq: () =>
          table === "staff_roles"
            ? Promise.resolve(state.roles ? { data: null, error: state.roles } : { data: [{ role: "curator" }], error: null })
            : {
                maybeSingle: async () =>
                  state.me ? { data: null, error: state.me } : { data: { first_name: "Test", status: "active" }, error: null },
              },
      }),
    }),
  }),
}));

const { requireStaff } = await import("../../src/server/session.ts");
const { requestCode, verifyCode, verifySecondFactor } = await import("../../src/server/actions.ts");
const { GET: link } = await import("../../app/sign-in/link/route.ts");
const { default: Refused } = await import("../../app/refused/page.tsx");
const { proxy } = await import("../../proxy.ts");

const down = { message: "Database error", status: 500 };
const unreachable = { message: "fetch failed", status: 0 };
const OURS = "Something is wrong on our side. Try again in a few minutes.";
const UNAVAILABLE = "NEXT_REDIRECT /refused?why=unavailable";

const form = (values: Record<string, string>) => {
  const f = new FormData();
  for (const [k, v] of Object.entries(values)) f.set(k, v);
  return f;
};

beforeEach(() => {
  Object.assign(state, { signedIn: true, getUser: null, roles: null, me: null, send: () => null, verify: null, factors: null, challenge: null, deleted: 0 });
});
afterEach(() => vi.unstubAllGlobals());

describe("a page while something is down", () => {
  it("says so when the sign-in service fails, rather than sending the person to sign in", async () => {
    for (const error of [down, unreachable]) {
      state.getUser = error;
      await expect(requireStaff()).rejects.toThrow(UNAVAILABLE);
    }
  });

  it("says so when roles or the account cannot be read, rather than refusing the person", async () => {
    state.roles = { message: "upstream", status: 503 };
    await expect(requireStaff()).rejects.toThrow(UNAVAILABLE);
    state.roles = null;
    state.me = { message: "fetch failed" };
    await expect(requireStaff()).rejects.toThrow(UNAVAILABLE);
  });

  it("still sends a refused token to sign in", async () => {
    state.getUser = { message: "invalid JWT", status: 403 };
    await expect(requireStaff()).rejects.toThrow("NEXT_REDIRECT /sign-in");
  });

  it("words the page as our fault", async () => {
    const html = renderToStaticMarkup(await Refused({ searchParams: Promise.resolve({ why: "unavailable" }) }));
    expect(html).toContain(OURS);
    expect(html).not.toContain("no staff role");
    expect(html).not.toContain("Not allowed");
  });
});

describe("asking for a code", () => {
  const ask = () => requestCode({}, form({ email: "someone@plansy.test" }));

  it("does not say an email is on its way when nothing can be sent", async () => {
    for (const error of [down, unreachable]) {
      state.send = () => error;
      expect(await ask()).toMatchObject({ ok: false, step: "email", message: OURS });
    }
  });

  it("gives the usual answer when only this address fails, so the form tells nothing about it", async () => {
    state.send = (email) => (email === "someone@plansy.test" ? down : { message: "Signups not allowed for otp", status: 422 });
    expect(await ask()).toMatchObject({ ok: true, step: "code" });
  });
});

describe("signing in while something is down", () => {
  const verify = () => verifyCode({}, form({ email: "someone@plansy.test", code: "123456" }));

  it("does not call a code wrong", async () => {
    state.verify = down;
    expect(await verify()).toMatchObject({ ok: false, step: "code", message: OURS });
  });

  it("does not call the person not staff, and keeps no session", async () => {
    state.roles = down;
    expect(await verify()).toMatchObject({ ok: false, message: OURS });
    expect(state.deleted).toBe(1);
  });

  it("does not call a link expired", async () => {
    state.verify = down;
    const res = await link(new NextRequest(`http://localhost/sign-in/link?token_hash=${"a".repeat(32)}`));
    expect(res.headers.get("location")).toBe("/refused?why=unavailable");
    expect(res.headers.get("set-cookie")).toBeNull();
  });

  it("blames neither the second-factor set-up nor the code", async () => {
    vi.stubEnv("ADMIN_REQUIRE_MFA", "true");
    state.factors = down;
    expect(await verifySecondFactor({}, form({ code: "123456" }))).toMatchObject({ ok: false, message: OURS });
    state.factors = null;
    state.challenge = down;
    expect(await verifySecondFactor({}, form({ code: "123456" }))).toMatchObject({ ok: false, message: OURS });
    state.roles = down;
    expect(await verifySecondFactor({}, form({ code: "123456" }))).toMatchObject({ ok: false, message: OURS });
    vi.unstubAllEnvs();
  });
});

describe("renewing the session", () => {
  const renew = async (status: number) => {
    vi.stubGlobal("fetch", async () => new Response("{}", { status }));
    const res = await proxy(new NextRequest("http://localhost/queue", { headers: { cookie: "session=cookie" } }));
    return res.headers.get("set-cookie");
  };

  it("keeps the session when the sign-in service fails", async () => {
    for (const status of [500, 503, 429]) expect(await renew(status)).toBeNull();
  });

  it("ends it when the service refuses the token", async () => {
    for (const status of [400, 401, 403]) expect(await renew(status)).toContain("session=;");
  });
});
