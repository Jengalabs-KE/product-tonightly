/** pwfix-staffadd: the founder adds staff by work email (B3), and ops sees staff first names (M4). Made-up people only. */
import { randomUUID } from "node:crypto";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { Db, codeOf, expectOk, type Who } from "./harness.ts";

const db = new Db();
beforeAll(() => db.open());
afterAll(() => db.close());
beforeEach(() => db.savepoint());
afterEach(() => db.rollbackTo());

const address = () => `zuri-${randomUUID().slice(0, 8)}@staff.example.test`;
const add = (who: Who, email: string, role = "curator", firstName = "Zuri") => db.act(who, "staff.add", { email, firstName, role });
const authRow = (email: string) =>
  db.q<{ id: string; confirmed: boolean; password: string }>(
    `select id, email_confirmed_at is not null as confirmed, encrypted_password as password from auth.users where email = $1`, [email]);

describe("B3: the founder adds a staff member by work email", () => {
  it("makes an account that can ask for a sign-in code, with the role and the name, and logs it without the address", async () => {
    const email = address();
    const r = expectOk(await add("founder", `  ${email.toUpperCase()} `));
    const [a] = await authRow(email);
    expect(a).toEqual({ id: r.user_id, confirmed: true, password: "" });
    expect(await db.q(`select first_name, kind, status, email from public.users where id = $1`, [r.user_id])).toEqual([{ first_name: "Zuri", kind: "member", status: "active", email: null }]);
    expect(await db.q(`select role, granted_by from public.staff_roles where user_id = $1`, [r.user_id])).toEqual([{ role: "curator", granted_by: db.world.users.founder }]);
    expect(await db.q(`select provider from auth.identities where user_id = $1`, [r.user_id])).toEqual([{ provider: "email" }]);
    const log = await db.q<{ actor: string; detail: unknown }>(`select actor, detail from public.audit_log where action = 'admin.staff.add' and target_id = $1`, [r.user_id]);
    expect(log).toEqual([{ actor: db.world.users.founder, detail: { role: "curator", new_account: true, staff_role: "founder" } }]);
    expect(await db.q(`select 1 from public.audit_log where detail::text ilike '%' || $1 || '%'`, [email])).toEqual([]);
  });

  it("nobody but the founder can, and nothing is made", async () => {
    for (const who of ["curator", "moderator", "ops", "member", "suspended"] as Who[]) {
      const email = address();
      expect(codeOf(await add(who, email)), who).toBe("forbidden");
      expect(await authRow(email), who).toEqual([]);
    }
  });

  it("the same address again gives another role to the same person, once", async () => {
    const email = address();
    const first = expectOk(await add("founder", email));
    expect(codeOf(await add("founder", email))).toBe("conflict");
    const second = expectOk(await add("founder", email, "ops", "Other"));
    expect(second.user_id).toBe(first.user_id);
    expect(await db.q(`select first_name from public.users where id = $1`, [first.user_id])).toEqual([{ first_name: "Zuri" }]);
  });

  it("an account someone else made at the sign-in service with that address gives them no way in", async () => {
    const email = address();
    const old = randomUUID();
    await db.q(`insert into auth.users (id, email, encrypted_password, email_confirmed_at) values ($1, $2, 'set-by-a-stranger', now())`, [old, email]);
    await db.q(`insert into auth.sessions (id, user_id) values (gen_random_uuid(), $1)`, [old]);
    const r = expectOk(await add("founder", email));
    expect(r.user_id).not.toBe(old);
    expect(await authRow(email)).toEqual([{ id: r.user_id, confirmed: true, password: "" }]);
    expect(await db.q(`select 1 from auth.sessions where user_id = any ($1)`, [[old, r.user_id]])).toEqual([]);
  });

  it("someone who comes back to staff starts with the inbox alone: old sessions and passwords are gone", async () => {
    const email = address();
    const r = expectOk(await add("founder", email));
    expectOk(await db.act("founder", "staff.set", { userId: r.user_id, role: "curator", grant: false }));
    await db.q(`update auth.users set encrypted_password = 'old' where id = $1`, [r.user_id]);
    await db.q(`insert into auth.sessions (id, user_id) values (gen_random_uuid(), $1)`, [r.user_id]);
    expect(expectOk(await add("founder", email, "ops")).user_id).toBe(r.user_id);
    expect((await authRow(email))[0]!.password).toBe("");
    expect(await db.q(`select 1 from auth.sessions where user_id = $1`, [r.user_id])).toEqual([]);
  });

  it("refuses a suspended or closing account, a bad address, an empty name and an unknown role", async () => {
    const email = address();
    const r = expectOk(await add("founder", email));
    await db.q(`update public.users set status = 'suspended' where id = $1`, [r.user_id]);
    expect(codeOf(await add("founder", email, "ops"))).toBe("conflict");
    await db.q(`update public.users set status = 'active', deleted_at = now() + interval '3 days' where id = $1`, [r.user_id]);
    expect(codeOf(await add("founder", email, "ops"))).toBe("conflict");
    for (const bad of ["zuri", "zuri@staff", "a b@staff.example.test", "a..b@staff.example.test", ""]) expect(codeOf(await add("founder", bad)), bad).toBe("invalid");
    expect(codeOf(await add("founder", address(), "curator", " "))).toBe("invalid");
    expect(codeOf(await add("founder", address(), "admin"))).toBe("invalid");
  });
});

describe("M4: ops sees each staff member's first name", () => {
  const names = async (who: Who, aal: string | null = "aal1", iss: string | null = null) =>
    Object.fromEntries((await db.asUser<{ user_id: string; first_name: string }>(who, `select * from public.admin_staff_names`, [], aal, iss)).map((r) => [r.user_id, r.first_name]));

  it("ops and the founder see every member of staff, and never someone who was not staff", async () => {
    const u = db.world.users;
    for (const who of ["ops", "founder"] as Who[]) {
      const got = await names(who);
      for (const s of ["curator", "moderator", "ops", "founder"] as Who[]) {
        const [row] = await db.q<{ first_name: string }>(`select first_name from public.users where id = $1`, [u[s]]);
        expect(got[u[s]], `${s} as ${who}`).toBe(row!.first_name);
      }
      expect(got[u.member]).toBeUndefined();
    }
  });

  it("someone whose role was removed keeps their name on what they did", async () => {
    expectOk(await db.act("founder", "staff.set", { userId: db.world.users.curator2, role: "curator", grant: false }));
    expect((await names("ops"))[db.world.users.curator2]).toContain("(second)");
  });

  it("nobody else reads it, nor ops without the second factor where it is on", async () => {
    for (const who of ["curator", "moderator", "member", "suspended"] as Who[]) expect(await names(who), who).toEqual({});
    await db.q(`update public.app_config set value = 'true' where key = 'admin.require_aal2'`);
    expect(await names("ops", "aal1", "http://auth.example.test")).toEqual({});
    expect(Object.keys(await names("ops", "aal2", "http://auth.example.test")).length).toBeGreaterThan(3);
    const [r] = await db.q(`select has_table_privilege('anon', 'public.admin_staff_names', 'SELECT') as anon,
      has_table_privilege('authenticated', 'public.admin_staff_names', 'INSERT, UPDATE, DELETE') as writes`);
    expect(r).toEqual({ anon: false, writes: false });
  });
});
