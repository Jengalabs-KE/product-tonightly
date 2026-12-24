/**
 * Contract tests: data rights (B37r). Delete my account (grace period, cancel, hard delete with no
 * raw identifiers left) and download my data (a zip of the caller's own data only).
 *
 * The privacy module is not in `buildApp` yet (the integrator adds `mountPrivacy`), so these tests
 * mount it on the test app themselves, before the first request.
 */
import { randomBytes } from "node:crypto";
import { inflateRawSync } from "node:zlib";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { DELETION_GRACE_DAYS, mountPrivacy } from "../../src/modules/privacy";
import { ACTION_ONLY_SECTIONS, STAFF_DECISION_SECTIONS, UNDO_MINUTES, withoutStaffDecisions } from "../../src/modules/privacy/routes";
import { mountTakes } from "../../src/modules/takes";
import { buildZip, crc32 } from "../../src/modules/privacy/zip";
import { jobHandlers } from "../../src/worker/handlers";
import { caller, expectApiError, seedPlaces, signIn, testEnv, tomorrowEvening, type Caller, type TestEnv } from "../helpers";

let env: TestEnv;
beforeAll(async () => {
  env = await testEnv();
  // Until the integrator adds mountPrivacy to buildApp (README), the test mounts it; after, buildApp does.
  if (!env.app.routes.some((r) => r.path === "/me/data-export")) mountPrivacy(env.app, env.deps);
  // Takes (for "keep my Takes as former user") are mounted by the route table on oracle/p1wire.
  if (!env.app.routes.some((r) => r.path === "/takes")) mountTakes(env.app, env.deps);
});

/** Signing in again on the same number within 30 seconds is limited; tests may skip the wait. */
async function signInAgain(phone: string) {
  await env.admin.sql`delete from public.rate_limits`;
  return signIn(env, { phone });
}
afterAll(async () => env.close());

/** Unique text no other row in the database can hold by chance. */
const marker = (tag: string) => `zz${tag}${randomBytes(5).toString("hex")}zz`;

async function json(res: Response): Promise<Record<string, unknown>> {
  const body = (await res.json()) as Record<string, unknown>;
  return body;
}

/** Reads a zip (deflate or stored) from its central directory: name -> text. */
function unzip(buf: Buffer): Record<string, string> {
  const end = buf.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]));
  expect(end).toBeGreaterThan(0);
  const count = buf.readUInt16LE(end + 10);
  let p = buf.readUInt32LE(end + 16);
  const out: Record<string, string> = {};
  for (let i = 0; i < count; i++) {
    expect(buf.readUInt32LE(p)).toBe(0x02014b50);
    const method = buf.readUInt16LE(p + 10);
    const crc = buf.readUInt32LE(p + 16);
    const csize = buf.readUInt32LE(p + 20);
    const nlen = buf.readUInt16LE(p + 28);
    const xlen = buf.readUInt16LE(p + 30);
    const clen = buf.readUInt16LE(p + 32);
    const local = buf.readUInt32LE(p + 42);
    const name = buf.subarray(p + 46, p + 46 + nlen).toString("utf8");
    const lnlen = buf.readUInt16LE(local + 26);
    const lxlen = buf.readUInt16LE(local + 28);
    const raw = buf.subarray(local + 30 + lnlen + lxlen, local + 30 + lnlen + lxlen + csize);
    const data = method === 8 ? inflateRawSync(raw) : raw;
    expect(crc32(data)).toBe(crc);
    out[name] = data.toString("utf8");
    p += 46 + nlen + xlen + clen;
  }
  return out;
}

async function download(c: Caller): Promise<{ res: Response; files: Record<string, string> }> {
  const res = await c.raw("GET", "/me/data-export");
  if (res.status !== 200) return { res, files: {} };
  return { res, files: unzip(Buffer.from(await res.arrayBuffer())) };
}

/** Tables in public whose rows, read as text, contain the value. */
async function tablesHolding(value: string): Promise<string[]> {
  const tables = await env.admin.sql<{ name: string }[]>`
    select c.relname as name from pg_class c join pg_namespace n on n.oid = c.relnamespace
     where n.nspname in ('public', 'pseudo') and c.relkind in ('r', 'p') order by 1`;
  const found: string[] = [];
  for (const t of tables) {
    const schema = t.name.startsWith("pseudonym") ? "pseudo" : "public";
    const [r] = await env.admin.sql.unsafe<{ n: number }[]>(
      `select count(*)::int as n from ${schema}.${JSON.stringify(t.name)} x where x::text like '%' || $1 || '%'`, [value]);
    if (r && r.n > 0) found.push(t.name);
  }
  return found;
}

describe("zip writer", () => {
  it("round-trips UTF-8 names and text, and refuses unsafe names", () => {
    const files = unzip(buildZip([{ name: "a/b.txt", data: "Habari ✓" }, { name: "c.json", data: "{}" }]));
    expect(files).toEqual({ "a/b.txt": "Habari ✓", "c.json": "{}" });
    expect(() => buildZip([{ name: "../x", data: "" }])).toThrow();
    expect(() => buildZip([{ name: "/x", data: "" }])).toThrow();
  });
});

describe("download my data", () => {
  it("needs a sign-in", async () => {
    const res = await caller(env).raw("GET", "/me/data-export");
    expect(res.status).toBe(401);
  });

  it("is a zip of the caller's own data only, never a plan-mate's", async () => {
    const mine = { name: marker("amina"), bio: marker("aminabio"), chat: marker("aminachat") };
    const theirs = { name: marker("baraka"), bio: marker("barakabio"), chat: marker("barakachat") };
    const a = await signIn(env);
    const b = await signIn(env);
    await a.client.call("updateMe", { body: { firstName: mine.name } });
    await b.client.call("updateMe", { body: { firstName: theirs.name } });
    await a.client.call("updateMyProfile", { body: { bio: mine.bio } });
    await b.client.call("updateMyProfile", { body: { bio: theirs.bio } });
    // Both in one Plan, both talking: A's copy must hold A's words and none of B's.
    const { plan } = await a.client.call("createPlan", { body: { occasion: "dinner", ...tomorrowEvening() } });
    await b.client.call("joinPlan", { body: { linkCode: plan.linkCode! } });
    await a.client.call("postMessage", { params: { planId: plan.id }, body: { body: mine.chat } });
    await b.client.call("postMessage", { params: { planId: plan.id }, body: { body: theirs.chat } });
    await b.client.call("follow", { params: { userId: a.userId } });

    const { res, files } = await download(a);
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toBe("application/zip");
    expect(res.headers.get("content-disposition")).toMatch(/^attachment; filename="plansy-data-\d{4}-\d{2}-\d{2}\.zip"$/);
    expect(Object.keys(files).sort()).toEqual(["plansy-data/README.txt", "plansy-data/data.json"]);

    const data = files["plansy-data/data.json"]!;
    const doc = JSON.parse(data) as { user_id: string; account: Record<string, unknown>; tables: Record<string, unknown[]> };
    expect(doc.user_id).toBe(a.userId);
    expect(doc.account.id).toBe(a.userId);
    for (const v of Object.values(mine)) expect(data).toContain(v);
    for (const v of Object.values(theirs)) expect(data).not.toContain(v);
    expect(data).not.toContain(b.userId);
    expect(data).not.toContain(b.phone!);
    // The caller's own phone is kept only sealed; the file says so rather than printing the box.
    expect(data).not.toContain(a.phone!);
    expect(data).toContain("stored sealed");
    expect(files["plansy-data/README.txt"]).toContain("Other people's data is not in it");

    // Logged as a finished export request.
    const [req] = await env.admin.sql<{ status: string }[]>`
      select status from public.data_requests where user_id = ${a.userId} and type = 'export'`;
    expect(req?.status).toBe("done");

    // And B's own copy has B's words, not A's.
    const other = (await download(b)).files["plansy-data/data.json"]!;
    for (const v of Object.values(theirs)) expect(other).toContain(v);
    for (const v of Object.values(mine)) expect(other).not.toContain(v);
  });

  it("leaves out cases a staff member decided: no reporter or requester text, only counts", async () => {
    const staff = await signIn(env);
    const reporter = await signIn(env);
    const note = marker("reporternote");
    const reqText = marker("takedownwhy");
    await env.admin.sql`
      insert into public.reports (reporter_id, target_table, target_id, reason, status, decided_by, decision)
      values (${reporter.userId}, 'takes', gen_random_uuid(), ${note}, 'dismissed', ${staff.userId}, 'not a breach')`;
    await env.admin.sql`
      insert into public.takedown_requests (channel, scope, due_at, state, decided_by, decision_reason)
      values ('email', 'item', now() + interval '1 day', 'rejected', ${staff.userId}, ${reqText})`;
    const { res, files } = await download(staff);
    expect(res.status).toBe(200);
    const data = files["plansy-data/data.json"]!;
    const doc = JSON.parse(data) as { tables: Record<string, unknown>; staff_decisions: Record<string, number> };
    expect(data).not.toContain(note);
    expect(data).not.toContain(reqText);
    expect(data).not.toContain(reporter.userId);
    expect(doc.tables["reports.decided_by"]).toBeUndefined();
    expect(doc.tables["takedown_requests.decided_by"]).toBeUndefined();
    expect(doc.staff_decisions).toMatchObject({ "reports.decided_by": 1, "takedown_requests.decided_by": 1 });
  });

  it("leaves out other people's Take text that a staff member or venue owner only changed", async () => {
    const mod = await signIn(env);
    const author = await signIn(env);
    const text = marker("taketext");
    // The old row of someone else's Take, written when the moderator removed it.
    await env.admin.sql`
      insert into public.takes_history (row_id, changed_by, op, row_data)
      values (gen_random_uuid(), ${mod.userId}, 'update', ${env.admin.sql.json({ author_id: author.userId, body: text })})`;
    const { res, files } = await download(mod);
    expect(res.status).toBe(200);
    const data = files["plansy-data/data.json"]!;
    expect(data).not.toContain(text);
    expect(data).not.toContain(author.userId);
    const doc = JSON.parse(data) as { tables: Record<string, unknown>; staff_decisions: Record<string, number> };
    expect(doc.tables["takes_history.changed_by"]).toBeUndefined();
    expect(doc.staff_decisions["takes_history.changed_by"]).toBe(1);
    // The author's own old row stays in their own download.
    const own = marker("owntext");
    await env.admin.sql`
      insert into public.takes_history (row_id, changed_by, op, row_data)
      values (gen_random_uuid(), ${author.userId}, 'update', ${env.admin.sql.json({ author_id: author.userId, body: own })})`;
    expect((await download(author)).files["plansy-data/data.json"]!).toContain(own);
  });

  it("shows only what the caller did on records that are someone else's", async () => {
    const theirs = marker("theirs");
    const doc = withoutStaffDecisions(
      {
        tables: {
          "plan_cants.overridden_by": [{ id: "c1", plan_id: "p1", user_id: "u2", reason: theirs, override: "keep", overridden_at: "t" }],
          "bookings.checked_in_by": [{ id: "b1", plan_id: "p1", notes: theirs, code: theirs, arrived_at: "t" }],
          "booking_desk_requests.handled_by": [{ id: "d1", note: theirs }],
          "place_photos.removed_by": [{ id: "f1", storage_path: theirs }],
        },
      },
      "u1",
    );
    expect(JSON.stringify(doc)).not.toContain(theirs);
    expect(doc.tables).toEqual({
      "plan_cants.overridden_by": [{ id: "c1", plan_id: "p1", override: "keep", overridden_at: "t" }],
      "bookings.checked_in_by": [{ id: "b1", plan_id: "p1", arrived_at: "t" }],
    });
    // A mistyped or renamed section would silently stop filtering.
    const real = await env.admin.sql<{ s: string }[]>`select table_name || '.' || column_name as s from private.user_columns()`;
    const names = new Set(real.map((r) => r.s));
    for (const s of [...STAFF_DECISION_SECTIONS, ...ACTION_ONLY_SECTIONS.keys()]) expect(names).toContain(s);
  });

  it("works for a web guest, and is rate-limited", async () => {
    const g = await signIn(env, { guest: "Wanjiru" });
    expect((await download(g)).res.status).toBe(200);
    expect((await download(g)).res.status).toBe(200);
    expect((await download(g)).res.status).toBe(200);
    expect((await download(g)).res.status).toBe(429);
  });
});

describe("delete my account", () => {
  it("needs a sign-in and the confirmation word", async () => {
    expect((await caller(env).raw("POST", "/me/account-deletion", { confirm: "DELETE" })).status).toBe(401);
    const a = await signIn(env);
    expect((await a.raw("POST", "/me/account-deletion", {})).status).toBe(400);
    expect((await a.raw("POST", "/me/account-deletion", { confirm: "yes" })).status).toBe(400);
    expect(await json(await a.raw("GET", "/me/account-deletion"))).toEqual({ scheduled: false, deleteAt: null, keepTakes: false, dueBy: null });
    // Nothing changed: still signed in.
    expect((await a.client.call("getMe")).id).toBe(a.userId);
  });

  it("schedules after a grace period, signs out everywhere, and can be cancelled after signing in again", async () => {
    const a = await signIn(env);
    const second = await signInAgain(a.phone!); // another device
    const before = Date.now();
    const res = await a.raw("POST", "/me/account-deletion", { confirm: "DELETE", keepTakes: true });
    expect(res.status).toBe(202);
    const st = (await json(res)) as { scheduled: boolean; deleteAt: string; keepTakes: boolean; dueBy: string };
    expect(st.scheduled).toBe(true);
    expect(st.keepTakes).toBe(true);
    const days = (Date.parse(st.deleteAt) - before) / 86_400_000;
    expect(days).toBeGreaterThan(DELETION_GRACE_DAYS - 0.01);
    expect(days).toBeLessThan(DELETION_GRACE_DAYS + 0.01);
    // Within the 14 days of reg. 12.
    expect(Date.parse(st.dueBy) - before).toBeLessThanOrEqual(14 * 86_400_000);

    // Signed out on every other device at once; the rest of the API treats this one as signed out too.
    await expectApiError(a.client.call("getMe"), 401);
    await expectApiError(second.client.call("getMe"), 401);
    expect((await second.raw("GET", "/me/account-deletion")).status).toBe(401);
    // The asking session may still see the date (to undo on the spot) for UNDO_MINUTES, then it ends.
    expect(await json(await a.raw("GET", "/me/account-deletion"))).toMatchObject({ scheduled: true, deleteAt: st.deleteAt });
    const [sess] = await env.admin.sql<{ minutes: number }[]>`
      select extract(epoch from expires_at - now()) / 60 as minutes from public.api_sessions where id = ${a.session!.sessionId}`;
    expect(Number(sess!.minutes)).toBeLessThanOrEqual(UNDO_MINUTES);

    // Signing in again with a real code, after the undo window: the rest of the app treats the account
    // as gone, but the privacy routes show the date and let the person keep the account.
    await env.admin.sql`update public.api_sessions set expires_at = now() - interval '1 second' where id = ${a.session!.sessionId}`;
    expect((await a.raw("GET", "/me/account-deletion")).status).toBe(401);
    const back = await signInAgain(a.phone!);
    expect(back.userId).toBe(a.userId);
    expect(back.session.isNewAccount).toBe(false);
    expect(back.session.user.deleteAt).toBe(st.deleteAt);
    expect(Date.parse(back.session.sessionEndsAt)).toBeLessThanOrEqual(Date.parse(st.deleteAt));
    await expectApiError(back.client.call("getMe"), 401);
    await expectApiError(back.client.call("listSessions"), 401);
    const again = (await json(await back.raw("POST", "/me/account-deletion", { confirm: "DELETE", keepTakes: false }))) as typeof st;
    expect(again.deleteAt).toBe(st.deleteAt); // asking twice keeps the first date and choice
    expect(again.keepTakes).toBe(true);
    expect(await json(await back.raw("GET", "/me/account-deletion"))).toMatchObject({ scheduled: true, deleteAt: st.deleteAt });

    // Before the date, the nightly sweep leaves the account alone.
    await jobHandlers["system.retention_sweep"]!(env.deps, { id: 0, kind: "system.retention_sweep", payload: {}, attempts: 1, maxAttempts: 3 });
    expect(await env.admin.sql`select 1 from public.users where id = ${a.userId}`).toHaveLength(1);

    const cancelled = await json(await back.raw("DELETE", "/me/account-deletion"));
    expect(cancelled).toEqual({ scheduled: false, deleteAt: null, keepTakes: false, dueBy: null });
    expect((await back.client.call("getMe")).id).toBe(a.userId);
    const [req] = await env.admin.sql<{ status: string; cancelled: boolean }[]>`
      select status, (detail ->> 'cancelled_by_user')::boolean as cancelled from public.data_requests
       where user_id = ${a.userId} and type = 'delete'`;
    expect(req).toEqual({ status: "rejected", cancelled: true });
  });

  it("Sign out ends the session while deletion is pending too", async () => {
    const a = await signIn(env);
    expect((await a.raw("POST", "/me/account-deletion", { confirm: "DELETE" })).status).toBe(202);
    const back = await signInAgain(a.phone!); // signed in again within the 7 days
    expect((await back.raw("GET", "/me/account-deletion")).status).toBe(200);
    expect(await back.client.call("signOut")).toEqual({ ok: true });
    expect((await back.raw("GET", "/me/account-deletion")).status).toBe(401);
    await expectApiError(caller(env).client.call("refresh", { body: { refreshToken: back.session.refreshToken } }), 401, "session_ended");
    // Nothing else opened for it, and the deletion stands.
    await expectApiError((await signInAgain(a.phone!)).client.call("getMe"), 401);
    const [u] = await env.admin.sql<{ pending: boolean }[]>`select deleted_at is not null as pending from public.users where id = ${a.userId}`;
    expect(u!.pending).toBe(true);
  });

  it("can be undone on the spot from the session that asked", async () => {
    const a = await signIn(env);
    expect((await a.raw("POST", "/me/account-deletion", { confirm: "DELETE" })).status).toBe(202);
    expect(await json(await a.raw("DELETE", "/me/account-deletion"))).toEqual({ scheduled: false, deleteAt: null, keepTakes: false, dueBy: null });
    expect((await a.client.call("getMe")).id).toBe(a.userId);
  });

  it("after the grace period removes the personal data and keeps no raw identifier; kept Takes are anonymous", async () => {
    const m = { name: marker("chebet"), bio: marker("chebetbio"), chat: marker("chebetchat"), handle: `zz${randomBytes(4).toString("hex")}` };
    const takeText = marker("taketext");
    const a = await signIn(env);
    const friend = await signIn(env);
    await a.client.call("updateMe", { body: { firstName: m.name, handle: m.handle } });
    await a.client.call("updateMyProfile", { body: { bio: m.bio } });
    const { plan } = await a.client.call("createPlan", { body: { occasion: "dinner", ...tomorrowEvening() } });
    await friend.client.call("joinPlan", { body: { linkCode: plan.linkCode! } });
    await a.client.call("postMessage", { params: { planId: plan.id }, body: { body: m.chat } });
    await friend.client.call("follow", { params: { userId: a.userId } });
    const [placeId] = await seedPlaces(env, 1);
    const tk = await a.raw("POST", "/takes", { placeId, overall: 4, text: takeText });
    expect(tk.status).toBe(201);
    const takeId = ((await tk.json()) as { take: { id: string } }).take.id;

    expect((await a.raw("POST", "/me/account-deletion", { confirm: "DELETE", keepTakes: true })).status).toBe(202);
    // The grace period passes (a deletion date may be brought forward, never pushed back).
    await env.admin.sql`update public.users set deleted_at = now() - interval '1 second' where id = ${a.userId}`;
    await jobHandlers["system.retention_sweep"]!(env.deps, { id: 0, kind: "system.retention_sweep", payload: {}, attempts: 1, maxAttempts: 3 });

    // The account, its sign-in and its sessions are gone.
    expect(await env.admin.sql`select 1 from public.users where id = ${a.userId}`).toHaveLength(0);
    expect(await env.admin.sql`select 1 from auth.users where id = ${a.userId}`).toHaveLength(0);
    expect(await env.admin.sql`select 1 from public.api_sessions where user_id = ${a.userId}`).toHaveLength(0);

    // Every column that points at a person holds this ID nowhere, except the proof records that keep
    // a bare ID on purpose (consents, data requests ...), which now link to nothing.
    const cols = await env.admin.sql<{ tableName: string; columnName: string; keptAfterDeletion: boolean }[]>`
      select * from private.user_columns()`;
    for (const col of cols.filter((c) => !c.keptAfterDeletion)) {
      const [r] = await env.admin.sql.unsafe<{ n: number }[]>(
        `select count(*)::int as n from public.${JSON.stringify(col.tableName)} where ${JSON.stringify(col.columnName)} = $1`, [a.userId]);
      expect({ col: `${col.tableName}.${col.columnName}`, n: r!.n }).toEqual({ col: `${col.tableName}.${col.columnName}`, n: 0 });
    }

    // No raw identifier anywhere: name, handle, bio and chat words appear in no table at all.
    for (const v of [m.name, m.handle, m.bio, m.chat]) expect({ v, tables: await tablesHolding(v) }).toEqual({ v, tables: [] });

    // The Take stays public as "former user": its words, with no author.
    const [take] = await env.admin.sql<{ authorId: string | null; formerUser: boolean; text: string }[]>`
      select author_id, former_user, body as text from public.takes where id = ${takeId}`;
    expect(take).toEqual({ authorId: null, formerUser: true, text: takeText });
    const pub = (await (await caller(env).raw("GET", `/takes/${takeId}`)).json()) as { take: { author: unknown; formerUser: boolean } };
    expect(pub.take).toMatchObject({ author: null, formerUser: true });

    // The request is closed as done; the friend's follow went with the account.
    const [req] = await env.admin.sql<{ status: string }[]>`select status from public.data_requests where user_id = ${a.userId} and type = 'delete'`;
    expect(req?.status).toBe("done");
    expect((await friend.client.call("getMe")).id).toBe(friend.userId);
  });

  it("without keepTakes, the Takes are deleted too", async () => {
    const a = await signIn(env);
    const [placeId] = await seedPlaces(env, 1);
    const text = marker("gone");
    const tk = await a.raw("POST", "/takes", { placeId, overall: 3.5, text });
    expect(tk.status).toBe(201);
    expect((await a.raw("POST", "/me/account-deletion", { confirm: "DELETE" })).status).toBe(202);
    await env.admin.sql`update public.users set deleted_at = now() - interval '1 second' where id = ${a.userId}`;
    await jobHandlers["system.retention_sweep"]!(env.deps, { id: 0, kind: "system.retention_sweep", payload: {}, attempts: 1, maxAttempts: 3 });
    expect(await env.admin.sql`select 1 from public.users where id = ${a.userId}`).toHaveLength(0);
    expect(await tablesHolding(text)).toEqual([]);
  });
});
