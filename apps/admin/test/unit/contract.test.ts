import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { adminActions, canRun, errorCodeFromSqlState, type AdminActionName } from "../../src/contract/admin.ts";
import { buildCall, runSqlAction, type SqlRunner } from "../../src/server/api/local.ts";
import { COLUMNS, FORBIDDEN_COLUMNS, FORBIDDEN_TABLES } from "../../src/lib/columns.ts";

const uuid = "00000000-0000-4000-8000-0000000b2101";

describe("the admin contract", () => {
  it("checks inputs before anything is sent", () => {
    const decide = adminActions["queue.decide"].input;
    expect(decide.safeParse({ itemId: uuid, decision: "publish" }).success).toBe(true);
    expect(decide.safeParse({ itemId: uuid, decision: "reject" }).success).toBe(false);
    expect(decide.safeParse({ itemId: uuid, decision: "reject", reason: "no" }).success).toBe(false);
    expect(decide.safeParse({ itemId: uuid, decision: "merge" }).success).toBe(false);
    expect(decide.safeParse({ itemId: uuid, decision: "edit_publish", edits: {} }).success).toBe(false);
    expect(decide.safeParse({ itemId: "1; drop table", decision: "publish" }).success).toBe(false);
    expect(adminActions["pause.set"].input.safeParse({ scope: "all", target: "x", reason: "Incident" }).success).toBe(false);
    expect(adminActions["takedown.act"].input.safeParse({ requestId: uuid, action: "hide", optoutPattern: "x.example" }).success).toBe(false);
    expect(adminActions["source.update"].input.safeParse({ sourceId: uuid, changes: {}, reason: "Nothing" }).success).toBe(false);
    expect(adminActions["source.update"].input.safeParse({ sourceId: uuid, changes: { listing_status: "live" }, reason: "Sneaky" }).success).toBe(false);
    expect(adminActions["source.update"].input.safeParse({ sourceId: uuid, changes: { paused: true }, reason: "Vendor terms" }).success).toBe(true);
  });

  it("a takedown can name a thing to do, and the console reads and keeps it (pex20)", () => {
    const targets = adminActions["takedown.targets"].input;
    expect(targets.safeParse({ requestId: uuid, targets: [{ table: "activities", id: uuid }] }).success).toBe(true);
    expect(targets.safeParse({ requestId: uuid, targets: [{ table: "places", id: uuid }, { table: "events", id: uuid }] }).success).toBe(true);
    expect(targets.safeParse({ requestId: uuid, targets: [{ table: "users", id: uuid }] }).success).toBe(false);
    const root = join(import.meta.dirname, "../..");
    const data = readFileSync(join(root, "src/server/data.ts"), "utf8");
    const detail = data.slice(data.indexOf("export async function takedownDetail"), data.indexOf("// X7 Agents"));
    expect(detail).toContain('from("activities").select(COLUMNS.activities_brief)');
    expect(detail).toMatch(/return \{ t, targets, places, events, activities,/);
    expect(detail).toMatch(/return \{ places: places\.list, events: events\.list, activities: activities\.list, cut \}/);
    expect(COLUMNS.activities_brief).not.toContain("*");
    const picker = readFileSync(join(root, "app/(console)/takedowns/[id]/TargetPicker.tsx"), "utf8");
    expect(picker).toContain('"places" | "events" | "activities"');
    const page = readFileSync(join(root, "app/(console)/takedowns/[id]/page.tsx"), "utf8");
    expect(page).toContain("d.activities.map");
    expect(page).toContain("found.activities.map");
  });

  it("a takedown can name an album photo, and the console keeps it when the listings are saved (pt41)", () => {
    const targets = adminActions["takedown.targets"].input;
    expect(targets.safeParse({ requestId: uuid, targets: [{ table: "plan_album_photos", id: uuid }] }).success).toBe(true);
    expect(targets.safeParse({ requestId: uuid, targets: [{ table: "plan_album_messages", id: uuid }] }).success).toBe(false);
    const root = join(import.meta.dirname, "../..");
    const picker = readFileSync(join(root, "app/(console)/takedowns/[id]/TargetPicker.tsx"), "utf8");
    expect(picker).toContain('"plan_album_photos"');
    const page = readFileSync(join(root, "app/(console)/takedowns/[id]/page.tsx"), "utf8");
    expect(page).toContain('"plan_album_photos"');
  });

  it("own data: an item takedown names one kind, and the own review-text switch needs a longer reason (ps209)", () => {
    const own = adminActions["own.takedown"].input;
    expect(own.safeParse({ sourceId: uuid, kind: "place", itemId: uuid, reason: "Venue asked" }).success).toBe(true);
    expect(own.safeParse({ sourceId: uuid, kind: "review", itemId: uuid, reason: "Venue asked" }).success).toBe(false);
    expect(own.safeParse({ sourceId: uuid, kind: "trend", itemId: "x", reason: "Venue asked" }).success).toBe(false);
    expect(canRun("own.takedown", ["curator"])).toBe(true);
    expect(canRun("own.takedown", ["moderator"])).toBe(false);
    const sw = adminActions["switch.set"].input;
    expect(sw.safeParse({ scope: "global", key: "own_review_text", on: true, reason: "Too short" }).success).toBe(false);
    expect(sw.safeParse({ scope: "global", key: "own_review_text", on: true, reason: "Founder's dated plan agreed" }).success).toBe(true);
    expect(sw.safeParse({ scope: "global", key: "vendor_sources", on: false, reason: "Short" }).success).toBe(true);
  });

  it("only founders can run the founder's switches", () => {
    for (const name of ["budget.cap", "source.purge", "switch.set", "staff.set", "staff.add"] as AdminActionName[]) {
      expect(canRun(name, ["ops", "curator", "moderator"])).toBe(false);
      expect(canRun(name, ["founder"])).toBe(true);
    }
    expect(canRun("report.decide", ["curator", "ops"])).toBe(false);
    expect(canRun("booking.resolve", ["curator"])).toBe(false);
  });

  it("maps database refusals to plain codes", () => {
    expect(errorCodeFromSqlState("42501")).toBe("forbidden");
    expect(errorCodeFromSqlState("P0002")).toBe("not_found");
    expect(errorCodeFromSqlState("55000")).toBe("conflict");
    expect(errorCodeFromSqlState("22023")).toBe("invalid");
    expect(errorCodeFromSqlState("XX000")).toBe("unavailable");
  });
});

describe("the stand-in for the API's admin module", () => {
  it("builds one fixed call per action, actor first, values as parameters", () => {
    const c = buildCall("queue.decide", { itemId: uuid, decision: "edit_publish", edits: { title: "x'); drop" } });
    expect(c.text).toBe("select private.admin_queue_decide($1::uuid, $2, $3, $4::jsonb, $5, $6) as result");
    expect(c.values).toEqual([uuid, "edit_publish", '{"title":"x\'); drop"}', null, null]);
  });

  it("runs as the service role inside a savepoint and rolls back a refusal", async () => {
    const seen: string[] = [];
    const db: SqlRunner = {
      async query(text) {
        seen.push(text);
        if (text.startsWith("select private.")) throw Object.assign(new Error("not allowed for this staff role"), { code: "42501" });
        return { rows: [] };
      },
    };
    const r = await runSqlAction(db, uuid, "queue.take", { itemId: uuid });
    expect(r).toEqual({ ok: false, error: { code: "forbidden", message: "not allowed for this staff role" } });
    expect(seen).toEqual([
      "begin", "savepoint admin_action", "set local role service_role",
      "select private.admin_queue_take($1::uuid, $2) as result",
      "rollback to savepoint admin_action", "reset role", "rollback",
    ]);
  });

  it("does not show raw database errors to staff", async () => {
    const db: SqlRunner = {
      async query(text) {
        if (text.startsWith("select private.")) throw Object.assign(new Error('relation "secret_table" does not exist'), { code: "42P01" });
        return { rows: [] };
      },
    };
    const prev = process.env.NODE_ENV;
    (process.env as Record<string, string>).NODE_ENV = "development";
    const r = await runSqlAction(db, uuid, "queue.take", { itemId: uuid });
    (process.env as Record<string, string | undefined>).NODE_ENV = prev;
    expect(r.ok).toBe(false);
    expect(!r.ok && r.error.message).not.toContain("secret_table");
  });
});

describe("no sensitive data is read", () => {
  const root = join(import.meta.dirname, "../..");
  const files: string[] = [];
  const walk = (dir: string) => {
    for (const f of readdirSync(dir)) {
      if (["node_modules", ".next", "test", "e2e", "test-results", "scripts"].includes(f)) continue;
      const p = join(dir, f);
      if (statSync(p).isDirectory()) walk(p);
      else if (/\.(ts|tsx)$/.test(f)) files.push(p);
    }
  };
  walk(join(root, "app"));
  walk(join(root, "src"));

  it("no column list names a sealed or sensitive column", () => {
    for (const [table, cols] of Object.entries(COLUMNS)) {
      const names = cols.split(",").map((c) => c.trim());
      for (const bad of FORBIDDEN_COLUMNS) expect(names, `${table} reads ${bad}`).not.toContain(bad);
    }
  });

  it("no screen or read asks for every column, a sensitive table or a sealed column", () => {
    expect(files.length).toBeGreaterThan(20);
    for (const f of files) {
      if (f.endsWith("columns.ts")) continue;
      const src = readFileSync(f, "utf8");
      expect(src, f).not.toMatch(/\.select\(\s*["'`]\*["'`]/);
      for (const t of FORBIDDEN_TABLES) expect(src, `${f} reads ${t}`).not.toMatch(new RegExp(`from\\(["'\`]${t}["'\`]\\)`));
      for (const c of FORBIDDEN_COLUMNS.filter((x) => x !== "email")) {
        expect(src, `${f} names ${c}`).not.toMatch(new RegExp(`\\.select\\([^)]*\\b${c}\\b`));
      }
    }
  });

  it("the console never holds the service key", () => {
    for (const f of files) expect(readFileSync(f, "utf8"), f).not.toMatch(/SERVICE_ROLE_KEY|service_role_key/);
  });
});
