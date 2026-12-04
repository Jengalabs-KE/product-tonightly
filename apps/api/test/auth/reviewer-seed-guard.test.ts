/**
 * The demo seed's guard (scripts/seed-reviewer.ts, checkSeedTarget): staging and test only. These
 * cases need no database. The cases that call seedReviewer on a real database are at the end of
 * reviewer-seed.test.ts.
 */
import { describe, expect, it } from "vitest";
import { checkSeedTarget, STAGING_DATABASE } from "../../scripts/seed-reviewer";

const check = (env: string | undefined, database: string | undefined, confirm = false) => checkSeedTarget({ env, database, confirm });

describe("the demo seed guard", () => {
  it("allows staging on tonightly_staging with --confirm", () => {
    expect(check("staging", STAGING_DATABASE, true)).toEqual({ ok: true });
  });

  it("refuses staging on tonightly_staging without --confirm", () => {
    const v = check("staging", STAGING_DATABASE, false);
    expect(v.ok).toBe(false);
    if (!v.ok) expect(v.reason).toMatch(/--confirm/);
  });

  it("allows test on a database that ends in _test, with or without --confirm", () => {
    expect(check("test", "tonightly_api_test")).toEqual({ ok: true });
    expect(check("test", "tonightly_api_test", true)).toEqual({ ok: true });
    expect(check("test", "x_test")).toEqual({ ok: true });
  });

  it("refuses production, with or without --confirm, whatever the database is called", () => {
    for (const db of ["tonightly_staging", "tonightly_api_test", "postgres", "tonightly_prod"]) {
      for (const confirm of [false, true]) expect(check("production", db, confirm).ok, `${db} ${confirm}`).toBe(false);
    }
  });

  it("refuses when TONIGHTLY_ENV is unset or empty (it no longer defaults to local)", () => {
    for (const confirm of [false, true]) {
      expect(check(undefined, "tonightly_api_test", confirm).ok).toBe(false);
      expect(check("", "tonightly_staging", confirm).ok).toBe(false);
    }
  });

  it("refuses local and unknown values", () => {
    for (const env of ["local", "dev", "prod", "Staging", "TEST", "staging "]) {
      // "staging " is trimmed to staging, so give it a database that must still fail
      const db = env.trim() === "staging" ? "postgres" : "tonightly_api_test";
      for (const confirm of [false, true]) expect(check(env, db, confirm).ok, `${env} ${confirm}`).toBe(false);
    }
  });

  it("refuses an env and database that do not match", () => {
    for (const confirm of [false, true]) {
      expect(check("staging", "tonightly_api_test", confirm).ok).toBe(false);
      expect(check("test", "tonightly_staging", confirm).ok).toBe(false);
      expect(check("staging", "tonightly_staging_test", confirm).ok).toBe(false);
    }
  });

  it("refuses the shared postgres database in every env", () => {
    for (const env of ["staging", "test", "local", "production", undefined]) {
      for (const confirm of [false, true]) expect(check(env, "postgres", confirm).ok, `${env} ${confirm}`).toBe(false);
    }
  });

  it("refuses when the database name cannot be read", () => {
    expect(check("staging", undefined, true).ok).toBe(false);
    expect(check("test", undefined, true).ok).toBe(false);
  });
});
