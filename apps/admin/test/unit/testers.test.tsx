// pt1: the tester codes screen. What it sends to the API, who may, and that a code is never in the page itself.
import * as React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Staff } from "../../src/server/session.ts";

(globalThis as { React?: unknown }).React = React;
const founder: Staff = { userId: "u1", firstName: "Test", roles: ["founder"], accessToken: "staff-token", aal: "aal2" };
vi.mock("@/src/server/session.ts", () => ({ requireStaff: async () => founder }));
vi.mock("../../src/server/session.ts", () => ({ requireStaff: async () => founder }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: () => undefined }) }));

const { runTesterAction } = await import("../../src/testers/run.ts");
const { default: Testers } = await import("../../app/(console)/testers/page.tsx");
const { screensFor } = await import("../../src/lib/roles.ts");

const make = { label: "Group A, 1", phone: "0700000001", endsOn: "2027-01-31" };
const ID = "33333333-3333-4333-8333-333333333333";
let sent: { url: string; init: RequestInit }[] = [];
let answer: unknown;

beforeEach(() => {
  sent = [];
  answer = { ok: true, result: [] };
  vi.stubEnv("ADMIN_API_URL", "http://api.test/");
  vi.stubEnv("ADMIN_REQUIRE_MFA", "true");
  vi.stubEnv("STAFF_GATEWAY_SECRET", "gateway-secret");
  vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
    sent.push({ url, init });
    return Response.json(answer);
  });
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("tester codes in the console", () => {
  it("sends the founder's request to the API with their token and the gateway secret", async () => {
    answer = { ok: true, result: { id: ID, label: make.label, code: "ABCDE-23456", endsAt: "2027-01-31T20:59:59.000Z" } };
    expect(await runTesterAction(founder, "tester.make", make)).toEqual(answer);
    expect(sent[0]!.url).toBe("http://api.test/admin/actions/tester.make");
    expect(sent[0]!.init.headers).toMatchObject({ authorization: "Bearer staff-token", "x-staff-gateway": "gateway-secret" });
    expect(JSON.parse(String(sent[0]!.init.body))).toEqual(make);
  });

  it("refuses other roles, a missing second factor and bad input before anything is sent, and shows the screen to founders only", async () => {
    expect(await runTesterAction({ ...founder, roles: ["ops", "curator"] }, "tester.make", make)).toMatchObject({ error: { code: "forbidden" } });
    expect(await runTesterAction({ ...founder, aal: "aal1" }, "tester.make", make)).toMatchObject({ error: { code: "unauthenticated" } });
    expect(await runTesterAction(founder, "tester.make", { ...make, phone: "" })).toMatchObject({ error: { code: "invalid" } });
    vi.stubEnv("ADMIN_API_URL", "");
    expect(await runTesterAction(founder, "tester.list", {})).toMatchObject({ error: { code: "unavailable" } });
    expect(sent).toEqual([]);
    expect(screensFor(["founder"])).toContain("testers");
    expect(screensFor(["ops", "curator", "moderator"])).not.toContain("testers");
  });

  it("lists each code's label and state, with Cancel on those not cancelled yet", async () => {
    const row = { id: ID, createdAt: "2026-12-23T08:00:00.000Z", endsAt: "2027-01-31T20:59:59.000Z", firstUsedAt: null };
    answer = { ok: true, result: [{ ...row, label: "Group A, 1", state: "not used yet" }, { ...row, id: ID.replace(/3$/, "4"), label: "Group A, 2", state: "cancelled" }] };
    const html = renderToStaticMarkup(await Testers());
    expect(html).toContain("not used yet");
    expect(html).toContain("Cancel the code for Group A, 1");
    expect(html).not.toContain("Cancel the code for Group A, 2");
    expect(html).not.toContain('data-testid="tester-code"'); // a code shows only after making one
  });

  it("says so when the API can't be reached", async () => {
    vi.stubGlobal("fetch", async () => Promise.reject(new Error("down")));
    expect(renderToStaticMarkup(await Testers())).toContain("The API could not be reached.");
  });
});
