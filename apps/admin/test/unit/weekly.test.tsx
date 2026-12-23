/**
 * The /weekly page and its file (pt5a): who may open them, and that they show what the API counted.
 * The session, the cookies, the auth server, the staff tables and the API are stood in; the counting
 * and the API's own refusals are in apps/api/test/weekly.
 */
import * as React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { canOpen, screensFor, SCREENS } from "../../src/lib/roles.ts";

// This project's test build turns JSX into React.createElement calls, so React must be in scope.
(globalThis as { React?: unknown }).React = React;

const state = vi.hoisted(() => ({ signedIn: true, roles: ["ops"] as string[] }));

vi.mock("next/navigation", () => ({
  notFound: () => {
    throw new Error("NEXT_NOT_FOUND");
  },
  redirect: (to: string) => {
    throw new Error(`NEXT_REDIRECT ${to}`);
  },
}));
// The real session check (src/server/session.ts) runs; only what it reads is stood in.
vi.mock("next/headers", () => ({
  headers: async () => new Headers(),
  cookies: async () => ({ get: () => (state.signedIn ? { value: "cookie" } : undefined) }),
}));
vi.mock("../../src/server/session-cookie.ts", () => ({
  SESSION_COOKIE: "session",
  decodeSession: (v: string | undefined) => (v ? { accessToken: "staff-token" } : null),
  jwtClaims: () => ({ aal: "aal1" }),
}));
vi.mock("../../src/server/supabase.ts", () => ({
  authClient: () => ({ auth: { getUser: async () => ({ data: { user: { id: "00000000-0000-4000-8000-0000000000a1" } }, error: null }) } }),
  staffClient: () => ({
    from: (table: string) => ({
      select: () => ({
        eq: () =>
          table === "staff_roles"
            ? Promise.resolve({ data: state.roles.map((role) => ({ role })) })
            : { maybeSingle: async () => ({ data: { first_name: "Test", status: "active" } }) },
      }),
    }),
  }),
}));

const { default: WeeklyPage } = await import("../../app/(console)/weekly/page.tsx");
const { GET } = await import("../../app/(console)/weekly/file/route.ts");

const report = {
  summary: { week: { monday: "2027-01-18", sunday: "2027-01-24", ended: true }, madeAt: "2027-01-25T08:00:00.000Z" },
  sections: [{ title: "Plans", head: ["", "Plans"], rows: [["Started a plan", "7"], ['Reached "It\'s on"', "fewer than 5"]] }],
  notes: ['"fewer than 5" means 1 to 4.'],
  file: { name: "plansy-week-2027-01-18.md", text: "# Plansy test groups: 2027-01-18 to 2027-01-24\n" },
};

const withFeedback = {
  ...report,
  feedback: [{ screen: "Voting", items: [{ words: "It <froze>", mood: "Not good", app: "web 1.0.0", day: "2027-01-19", picture: "AAAA" }] }],
};

let calls: { url: string; auth: string | null }[] = [];
let answer: () => Response;

beforeEach(() => {
  state.signedIn = true;
  state.roles = ["ops"];
  calls = [];
  answer = () => Response.json({ ok: true, result: report });
  vi.stubEnv("ADMIN_API_URL", "http://api.test");
  vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => {
    calls.push({ url, auth: new Headers(init?.headers).get("authorization") });
    return answer();
  });
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

const page = async (week?: string) => renderToStaticMarkup(await WeeklyPage({ searchParams: Promise.resolve(week ? { week } : {}) }));
const file = () => GET(new Request("http://console.test/weekly/file?week=2027-01-18"));

describe("who may open the weekly summary", () => {
  it("ops and the founder, not a curator or a moderator", () => {
    expect(SCREENS.weekly).toMatchObject({ path: "/weekly", title: "Weekly summary" });
    for (const role of ["ops", "founder"] as const) expect(screensFor([role])).toContain("weekly");
    for (const role of ["curator", "moderator"] as const) expect(canOpen("weekly", [role])).toBe(false);
  });

  it("sends someone who is not signed in to sign-in, from the page and from the file, reading nothing", async () => {
    state.signedIn = false;
    await expect(page()).rejects.toThrow("NEXT_REDIRECT /sign-in");
    await expect(file()).rejects.toThrow("NEXT_REDIRECT /sign-in");
    expect(calls).toEqual([]);
  });

  it("refuses a signed-in person who is not staff, and staff of another role, reading nothing", async () => {
    state.roles = [];
    await expect(page()).rejects.toThrow("NEXT_REDIRECT /refused?why=not-staff");
    await expect(file()).rejects.toThrow("NEXT_REDIRECT /refused?why=not-staff");
    state.roles = ["curator"];
    await expect(page()).rejects.toThrow("NEXT_NOT_FOUND");
    await expect(file()).rejects.toThrow("NEXT_NOT_FOUND");
    expect(calls).toEqual([]);
  });
});

describe("the page and the file", () => {
  it("shows what the API counted for the chosen week, with a place for feedback by screen", async () => {
    const html = await page("2027-01-20");
    expect(calls).toEqual([{ url: "http://api.test/admin/weekly-summary?week=2027-01-20", auth: "Bearer staff-token" }]);
    expect(html).toContain("2027-01-18 to 2027-01-24");
    expect(html).toContain("<td>Started a plan</td><td>7</td>");
    expect(html).toContain("fewer than 5");
    expect(html).toContain('data-testid="feedback-by-screen"');
    expect(html).toContain('href="/weekly/file?week=2027-01-18"');
    expect(html).toContain("sent to nobody");
  });

  it("shows the testers' words by screen, as words, with any picture they added", async () => {
    answer = () => Response.json({ ok: true, result: withFeedback });
    const html = await page();
    expect(html).toContain("Voting (1)");
    expect(html).toContain("It &lt;froze&gt;");
    expect(html).toContain("Not good · web 1.0.0 · 2027-01-19");
    expect(html).toContain('src="data:image/jpeg;base64,AAAA"');
    expect(html).not.toContain("No feedback this week.");
  });

  it("says there is none when the week had no feedback", async () => {
    expect(await page()).toContain("No feedback this week.");
  });

  it("gives the file as a download that is not kept", async () => {
    const res = await file();
    expect(res.status).toBe(200);
    expect(res.headers.get("content-disposition")).toBe('attachment; filename="plansy-week-2027-01-18.md"');
    expect(res.headers.get("cache-control")).toBe("no-store");
    expect(await res.text()).toBe(report.file.text);
  });

  it("says why when the API refuses or is not set, and gives no file", async () => {
    answer = () => Response.json({ ok: false, error: { code: "unauthenticated", message: "Sign in again." } }, { status: 401 });
    expect(await page()).toContain("Sign in again.");
    expect((await file()).status).toBe(503);
    vi.stubEnv("ADMIN_API_URL", "");
    expect(await page()).toContain("needs the API (ADMIN_API_URL)");
  });

  it("takes no file name the API did not make", async () => {
    answer = () => Response.json({ ok: true, result: { ...report, file: { name: 'x"\r\ny: z', text: "" } } });
    expect((await file()).status).toBe(503);
  });
});
