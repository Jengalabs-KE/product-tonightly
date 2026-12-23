/** A staff account waiting to be deleted (or suspended) is not staff in the console. No database. */
import { beforeEach, describe, expect, it, vi } from "vitest";

const me = { first_name: "Sam", status: "active", deleted_at: null as string | null };
let selected = "";

vi.mock("next/headers", () => ({
  headers: async () => new Headers({ "x-gateway": "1" }),
  cookies: async () => ({ get: () => ({ value: "cookie" }) }),
}));
vi.mock("next/navigation", () => ({ notFound: vi.fn(), redirect: vi.fn() }));
vi.mock("../../src/server/env.ts", () => ({ env: () => ({ gatewayHeader: "x-gateway", production: false, requireMfa: false }) }));
vi.mock("../../src/server/session-cookie.ts", () => ({
  SESSION_COOKIE: "s",
  decodeSession: () => ({ accessToken: "t" }),
  jwtClaims: () => ({ aal: "aal2" }),
}));
vi.mock("../../src/server/supabase.ts", () => ({
  authClient: () => ({ auth: { getUser: async () => ({ data: { user: { id: "u1" } }, error: null }) } }),
  staffClient: () => ({
    from: (table: string) => ({
      select: (columns: string) => ({
        eq: () => {
          if (table === "staff_roles") return Promise.resolve({ data: [{ role: "ops" }] });
          selected = columns;
          // Like the database: only the columns asked for come back.
          const row = Object.fromEntries(columns.split(",").map((c) => c.trim()).map((c) => [c, me[c as keyof typeof me]]));
          return { maybeSingle: async () => ({ data: row }) };
        },
      }),
    }),
  }),
}));

import { currentSession } from "../../src/server/session.ts";

beforeEach(() => {
  me.status = "active";
  me.deleted_at = null;
  selected = "";
});

describe("console sign-in check", () => {
  it("lets an active staff member in", async () => {
    expect((await currentSession()).kind).toBe("staff");
  });
  it("refuses a staff account whose deletion is pending", async () => {
    me.deleted_at = "2026-12-29T09:00:00.000Z";
    expect((await currentSession()).kind).toBe("not_staff");
    expect(selected).toContain("deleted_at");
  });
  it("refuses a suspended staff account", async () => {
    me.status = "suspended";
    expect((await currentSession()).kind).toBe("not_staff");
  });
});
