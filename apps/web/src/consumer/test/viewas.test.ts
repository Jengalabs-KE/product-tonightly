// The staging "View as" switch (plan/19 item 1.6): signing in as a demo person, opening a plan as a
// guest, and the "Viewing as" strip. A fake API client stands in for the API.
import { readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { SessionProvider } from "../session/SessionProvider";
import {
  DEMO_PEOPLE,
  openAsGuest,
  readViewAs,
  signInAs,
  stripFor,
  VIEW_AS_KEY,
  viewAsAllowed,
  writeViewAs,
  type SwitchDeps,
  type ViewAs,
} from "../viewas/viewas";
import { ViewingAsBar, ViewingAsStrip } from "../viewas/ViewingAsStrip";

function fakeSession(userId: string, phone: string) {
  return {
    accessToken: `access-${userId}`, refreshToken: `refresh-${userId}-xxxxxxxxxxxxxxxx`,
    expiresAt: new Date(Date.now() + 3600_000).toISOString(), sessionEndsAt: new Date(Date.now() + 86_400_000).toISOString(),
    user: { id: userId, phone, firstName: "x" },
  };
}

/** A fake API client and session, recording the order of everything that happens. */
function rig() {
  const log: string[] = [];
  const saved: (ViewAs | null)[] = [];
  const ids: Record<string, string> = { [DEMO_PEOPLE.organiser.phone]: "org-id", [DEMO_PEOPLE.friend.phone]: "friend-id" };
  let current: string | null = "someone-else";
  const deps: SwitchDeps = {
    api: {
      call: vi.fn(async (name: string, req?: { body?: { phone?: string; code?: string } }) => {
        log.push(`${name} ${req?.body?.phone ?? ""} ${req?.body?.code ?? ""}`.trim());
        if (name === "otpVerify") return fakeSession(ids[req!.body!.phone!]!, req!.body!.phone!);
        return { sent: true, expiresInSeconds: 600, resendAfterSeconds: 0 };
      }) as unknown as SwitchDeps["api"]["call"],
    },
    signOut: vi.fn(async () => {
      log.push(`signOut ${current}`);
      current = null;
    }),
    signedIn: vi.fn((s) => {
      log.push(`signedIn ${s.user.id}`);
      current = s.user.id;
    }),
    save: (v) => saved.push(v),
  };
  return { deps, log, saved, who: () => current };
}

describe("Organiser and Friend", () => {
  it("Organiser signs the earlier person out, then in as the demo organiser with any 6 digits", async () => {
    const r = rig();
    await signInAs("organiser", r.deps);
    expect(r.log).toEqual([
      "signOut someone-else",
      `otpStart ${DEMO_PEOPLE.organiser.phone}`,
      `otpVerify ${DEMO_PEOPLE.organiser.phone} 123456`,
      "signedIn org-id",
    ]);
    expect(r.who()).toBe("org-id");
    expect(r.saved.at(-1)).toEqual({ role: "organiser", userId: "org-id" });
  });

  it("Friend replaces the organiser's session with the demo friend's", async () => {
    const r = rig();
    await signInAs("organiser", r.deps);
    await signInAs("friend", r.deps);
    expect(r.log.slice(4)).toEqual([
      "signOut org-id",
      `otpStart ${DEMO_PEOPLE.friend.phone}`,
      `otpVerify ${DEMO_PEOPLE.friend.phone} 123456`,
      "signedIn friend-id",
    ]);
    expect(r.who()).toBe("friend-id");
    expect(r.saved.at(-1)).toEqual({ role: "friend", userId: "friend-id" });
  });

  it("a refused sign-in leaves the browser signed out and remembers no role", async () => {
    const r = rig();
    r.deps.api.call = vi.fn(async (name: string) => {
      if (name === "otpVerify") throw new Error("refused");
      return { sent: true };
    }) as unknown as SwitchDeps["api"]["call"];
    await expect(signInAs("organiser", r.deps)).rejects.toThrow("refused");
    expect(r.who()).toBeNull();
    expect(r.saved).toEqual([null]);
  });

  it("uses only the demo numbers of the demo plans script, in the fake +254 000 15N NNN range", () => {
    const script = readFileSync(new URL("../../../../api/scripts/demo-plans.mjs", import.meta.url), "utf8");
    for (const p of Object.values(DEMO_PEOPLE)) {
      expect(p.phone).toMatch(/^\+25400015\d{4}$/);
      expect(script).toContain(`phone: "${p.phone}", firstName: "${p.firstName}"`);
    }
  });
});

describe("Open as guest", () => {
  it("signs out, remembers the guest role and goes to the cookie-dropping route for that link", async () => {
    const r = rig();
    const went: string[] = [];
    expect(await openAsGuest("AbCd1234", { signOut: r.deps.signOut, save: r.deps.save, go: (p) => went.push(p) })).toBe(true);
    expect(r.log).toEqual(["signOut someone-else"]);
    expect(r.saved).toEqual([{ role: "guest", userId: null }]);
    expect(went).toEqual(["/view-as/guest/AbCd1234"]);
  });

  it.each(["", "short", "has space1", "//evil.example", "../x/1234"])("refuses a bad code %j and changes nothing", async (code) => {
    const r = rig();
    const went: string[] = [];
    expect(await openAsGuest(code, { signOut: r.deps.signOut, save: r.deps.save, go: (p) => went.push(p) })).toBe(false);
    expect(r.log).toEqual([]);
    expect(r.saved).toEqual([]);
    expect(went).toEqual([]);
  });
});

describe("the Viewing as strip", () => {
  const signedIn = (userId: string) => ({ status: "signed-in" as const, userId });
  const signedOut = { status: "signed-out" as const, userId: null };

  it("is absent for a browser that never used the switch", () => {
    expect(stripFor(null, signedIn("anyone"))).toEqual({ show: null, clear: false });
    expect(stripFor(null, signedOut)).toEqual({ show: null, clear: false });
    expect(renderToStaticMarkup(createElement(ViewingAsBar, { role: null }))).toBe("");
    // The strip as the layout renders it: nothing in the page for anyone on first render.
    expect(renderToStaticMarkup(createElement(SessionProvider, null, createElement(ViewingAsStrip)))).toBe("");
  });

  it("shows the role while that demo person is signed in", () => {
    expect(stripFor({ role: "organiser", userId: "org-id" }, signedIn("org-id"))).toEqual({ show: "organiser", clear: false });
    expect(stripFor({ role: "guest", userId: null }, signedOut)).toEqual({ show: "guest", clear: false });
    const html = renderToStaticMarkup(createElement(ViewingAsBar, { role: "friend" }));
    expect(html).toContain("Viewing as: Friend");
    expect(html).toContain('href="/view-as"');
  });

  it("clears on a normal sign-out or a sign-in as another person", () => {
    expect(stripFor({ role: "organiser", userId: "org-id" }, signedOut)).toEqual({ show: null, clear: true });
    expect(stripFor({ role: "friend", userId: "friend-id" }, signedIn("real-person"))).toEqual({ show: null, clear: true });
    expect(stripFor({ role: "guest", userId: null }, signedIn("real-person"))).toEqual({ show: null, clear: true });
  });

  it("waits while the session is still loading", () => {
    expect(stripFor({ role: "organiser", userId: "org-id" }, { status: "loading", userId: null })).toEqual({ show: null, clear: false });
  });

  it("stores and reads the role, and ignores anything else", () => {
    const m = new Map<string, string>();
    const s = { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) };
    expect(readViewAs(s)).toBeNull();
    writeViewAs({ role: "friend", userId: "friend-id" }, s);
    expect(readViewAs(s)).toEqual({ role: "friend", userId: "friend-id" });
    m.set(VIEW_AS_KEY, JSON.stringify({ role: "admin" }));
    expect(readViewAs(s)).toBeNull();
    m.set(VIEW_AS_KEY, "{not json");
    expect(readViewAs(s)).toBeNull();
    writeViewAs(null, s);
    expect(m.has(VIEW_AS_KEY)).toBe(false);
  });
});

describe("the gate", () => {
  it.each([
    [undefined, false],
    ["production", false],
    ["local", false],
    ["test", false],
    ["Staging", false],
    ["staging", true],
  ])("TONIGHTLY_ENV %j: %s", (value, allowed) => {
    expect(viewAsAllowed({ TONIGHTLY_ENV: value })).toBe(allowed);
  });
});
