import { execFileSync } from "node:child_process";
import { randomInt } from "node:crypto";
import { writeFileSync } from "node:fs";
import { PHONE_COUNTER } from "./phone-counter";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

export type SetupDecision = "reuse" | "build" | "refuse";

/**
 * Decides what the setup does. `exists` is whether the test database is already there:
 * true, false, or null when the check could not run (then the script runs and reports why).
 */
export function decideSetup(
  env: Record<string, string | undefined>,
  exists: boolean | null,
): SetupDecision {
  if (env.TEST_DB_REUSE === "1") return "reuse";
  if (env.TEST_DB_FROM_TEMPLATE === "1") return "build";
  if (env.TEST_DB_REBUILD === "1") return "build";
  if (exists === true) return "refuse";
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

/** True or false if the database exists; null if the check could not run. */
function databaseExists(db: string): boolean | null {
  const container = process.env.SUPABASE_DB_CONTAINER ?? "supabase_db_tonightly";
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
      { stdio: ["ignore", "pipe", "ignore"], encoding: "utf8" },
    );
    return out.trim() === "1";
  } catch {
    return null;
  }
}

/**
 * Builds the isolated test database once per run.
 * Safe by default: an existing database is never dropped unless TEST_DB_REBUILD=1.
 * TEST_DB_REUSE=1 uses it as it is.
 */
export default function setup(): void {
  writeFileSync(PHONE_COUNTER, String(randomInt(0, 100_000)));
  const env = process.env;
  const db = env.TEST_DB_NAME ?? "tonightly_api_test";
  const needsCheck =
    env.TEST_DB_REUSE !== "1" && env.TEST_DB_FROM_TEMPLATE !== "1" && env.TEST_DB_REBUILD !== "1";
  const decision = decideSetup(env, needsCheck ? databaseExists(db) : null);
  if (decision === "reuse") return;
  if (decision === "refuse") throw new Error(refusalMessage(db));
  const script = resolve(dirname(fileURLToPath(import.meta.url)), "../scripts/test-db.sh");
  execFileSync("bash", [script], { stdio: "inherit" });
}
