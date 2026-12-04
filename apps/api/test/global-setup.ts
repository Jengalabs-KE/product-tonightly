import { execFileSync } from "node:child_process";
import { randomInt } from "node:crypto";
import { writeFileSync } from "node:fs";
import { PHONE_COUNTER } from "./phone-counter";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

export type SetupDecision = "reuse" | "build" | "refuse" | "refuse-check" | "refuse-name";

/**
 * What the existence check found:
 * true or false: the database is there or not.
 * "no-container": the database container is not running (the script reports that itself).
 * "failed": the check broke for another reason (error or time-out).
 * null: no check was needed.
 */
export type ExistsResult = boolean | "no-container" | "failed" | null;

const CHECK_TIMEOUT_MS = 30_000;
const DEFAULT_DB = "tonightly_api_test";

/** Decides what the setup does. */
export function decideSetup(env: Record<string, string | undefined>, exists: ExistsResult): SetupDecision {
  if (env.TEST_DB_NAME === "") return "refuse-name";
  if (env.TEST_DB_REUSE === "1") return "reuse";
  if (env.TEST_DB_FROM_TEMPLATE === "1") return "build";
  if (env.TEST_DB_REBUILD === "1") return "build";
  if (exists === true) return "refuse";
  if (exists === "failed") return "refuse-check";
  return "build";
}

export function refusalMessage(db: string): string {
  return [
    `The test database "${db}" already exists, so nothing was dropped.`,
    "Choose one:",
    "  TEST_DB_REUSE=1    use the database as it is.",
    "  TEST_DB_REBUILD=1  rebuild it. This drops it for anyone else using it.",
  ].join("\n");
}

export function checkFailedMessage(db: string): string {
  return [
    `The test database "${db}" could not be checked, so nothing was dropped.`,
    "The check failed or timed out. Try again, or choose one on purpose:",
    "  TEST_DB_REUSE=1    use the database as it is.",
    "  TEST_DB_REBUILD=1  rebuild it. This drops it for anyone else using it.",
  ].join("\n");
}

export function emptyNameMessage(): string {
  return "TEST_DB_NAME is set but empty, so nothing was dropped. Unset it to use the default, or give it a name.";
}

/** True or false if the database exists; "no-container" if it is not running; "failed" otherwise. */
export function databaseExists(db: string): boolean | "no-container" | "failed" {
  const container = process.env.SUPABASE_DB_CONTAINER ?? "supabase_db_tonightly";
  try {
    execFileSync("docker", ["inspect", container], {
      stdio: ["ignore", "ignore", "ignore"],
      timeout: CHECK_TIMEOUT_MS,
    });
  } catch (error) {
    // Only a plain non-zero exit is the script's own "container missing" test; a time-out is a failed check.
    const e = error as { status?: number | null; code?: string; signal?: string | null };
    return typeof e.status === "number" && !e.signal && e.code !== "ETIMEDOUT" ? "no-container" : "failed";
  }
  try {
    const out = execFileSync(
      "docker",
      [
        "exec",
        container,
        "psql",
        "-X",
        "-tA",
        "-U",
        "supabase_admin",
        "-d",
        "postgres",
        "-c",
        `select 1 from pg_database where datname = '${db.replace(/'/g, "''")}'`,
      ],
      { stdio: ["ignore", "pipe", "ignore"], encoding: "utf8", timeout: CHECK_TIMEOUT_MS },
    );
    return out.trim() === "1";
  } catch {
    return "failed";
  }
}

type SetupDeps = {
  exists: (db: string) => boolean | "no-container" | "failed";
  runScript: (db: string) => void;
};

function runTestDbScript(db: string): void {
  const script = resolve(dirname(fileURLToPath(import.meta.url)), "../scripts/test-db.sh");
  execFileSync("bash", [script], { stdio: "inherit", env: { ...process.env, TEST_DB_NAME: db } });
}

/**
 * Builds the named test database, safely: an existing database is never dropped unless
 * TEST_DB_REBUILD=1. TEST_DB_REUSE=1 uses it as it is. Shared by every API test setup.
 */
export function setupDatabase(
  db: string,
  env: Record<string, string | undefined> = process.env,
  deps: SetupDeps = { exists: databaseExists, runScript: runTestDbScript },
): void {
  const named = { ...env, TEST_DB_NAME: env.TEST_DB_NAME === "" ? "" : db };
  const needsCheck =
    named.TEST_DB_NAME !== "" &&
    env.TEST_DB_REUSE !== "1" &&
    env.TEST_DB_FROM_TEMPLATE !== "1" &&
    env.TEST_DB_REBUILD !== "1";
  const decision = decideSetup(named, needsCheck ? deps.exists(db) : null);
  if (decision === "reuse") return;
  if (decision === "refuse-name") throw new Error(emptyNameMessage());
  if (decision === "refuse") throw new Error(refusalMessage(db));
  if (decision === "refuse-check") throw new Error(checkFailedMessage(db));
  deps.runScript(db);
}

export default function setup(): void {
  writeFileSync(PHONE_COUNTER, String(randomInt(0, 100_000)));
  const env = process.env;
  setupDatabase(env.TEST_DB_NAME ?? DEFAULT_DB, env);
}
