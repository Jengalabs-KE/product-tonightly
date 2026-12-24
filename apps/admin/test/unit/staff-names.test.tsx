// pwfix-staffadd: the Staff page asks for a work email (B3), and ops reads first names in the activity log (M4).
// Made-up rows; the database client is a stand-in that gives ops only their own staff row, as the database does.
import * as React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

(globalThis as { React?: unknown }).React = React;

const OPS = "00000000-0000-4000-8000-0000000000a1";
const CURATOR = "00000000-0000-4000-8000-0000000000b2";
const tables: Record<string, unknown[]> = {
  staff_roles: [{ user_id: OPS, role: "ops", users: { first_name: "Wairimu", status: "active" } }],
  admin_staff_names: [{ user_id: OPS, first_name: "Wairimu" }, { user_id: CURATOR, first_name: "Rehema" }],
  audit_log: [{ seq: 7, actor: CURATOR, actor_role: "service_role", action: "admin.listing.removed", detail: {}, created_at: "2026-12-22T08:00:00Z" }],
};
class Query {
  constructor(private table: string) {}
  select() { return this; } eq() { return this; } like() { return this; } order() { return this; } limit() { return this; }
  then(ok: (v: unknown) => unknown, bad?: (e: unknown) => unknown) { return Promise.resolve({ data: tables[this.table] ?? [], error: null }).then(ok, bad); }
}
vi.mock("server-only", () => ({}));
vi.mock("../../src/server/supabase.ts", () => ({ staffClient: () => ({ from: (t: string) => new Query(t) }) }));
vi.mock("@/src/server/session.ts", () => ({ requireStaff: async () => ({ userId: OPS, firstName: "Wairimu", roles: ["ops"], accessToken: "t" }) }));
vi.mock("@/src/components/ActionForm.tsx", () => ({
  ActionForm: (p: { action: string; children?: React.ReactNode }) => <form data-action={p.action}>{p.children}</form>,
}));

const { default: Activity } = await import("../../app/(console)/activity/page.tsx");
const { default: Staff } = await import("../../app/(console)/staff/page.tsx");

describe("the console's staff names", () => {
  it("the activity log shows ops the first name of the person who did it, not an ID", async () => {
    const html = renderToStaticMarkup(await Activity({ searchParams: Promise.resolve({}) }));
    expect(html).toContain("<td>Rehema</td>");
    expect(html).not.toContain(CURATOR.slice(0, 8));
  });

  it("the Staff page adds a person by first name and work email, and asks for no account ID", async () => {
    const html = renderToStaticMarkup(await Staff());
    const form = /<form data-action="staff\.add">.*?<\/form>/.exec(html)?.[0] ?? "";
    expect(form).toMatch(/name="email"/);
    expect(form).toMatch(/name="firstName"/);
    expect(form).toMatch(/name="role"/);
    expect(html).not.toContain("Account ID");
  });
});
