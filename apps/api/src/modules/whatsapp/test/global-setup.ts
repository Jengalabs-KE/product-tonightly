import { execFileSync } from "node:child_process";
import { randomInt } from "node:crypto";
import { writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

/**
 * Builds B22's own test database (tonightly_b22) on the shared local Postgres server, the same way
 * B09's tests build theirs: the shared `postgres` database is never touched. TEST_DB_REUSE=1 skips it.
 */
export default function setup(): void {
  writeFileSync(join(tmpdir(), "tonightly-api-phones-tonightly_b22"), String(randomInt(0, 100_000)));
  if (process.env.TEST_DB_REUSE === "1") return;
  const script = resolve(dirname(fileURLToPath(import.meta.url)), "../../../../scripts/test-db.sh");
  execFileSync("bash", [script], { stdio: "inherit", env: { ...process.env, TEST_DB_NAME: "tonightly_b22" } });
}
