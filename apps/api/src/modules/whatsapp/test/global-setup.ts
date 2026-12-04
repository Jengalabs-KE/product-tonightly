import { randomInt } from "node:crypto";
import { writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setupDatabase } from "../../../../test/global-setup";

/**
 * Builds B22's own test database (tonightly_b22) on the shared local Postgres server, the same way
 * B09's tests build theirs: the shared `postgres` database is never touched. It uses the same safe
 * setup as the other API tests: an existing tonightly_b22 is not dropped unless TEST_DB_REBUILD=1,
 * and TEST_DB_REUSE=1 uses it as it is.
 */
export default function setup(): void {
  writeFileSync(join(tmpdir(), "tonightly-api-phones-tonightly_b22"), String(randomInt(0, 100_000)));
  setupDatabase("tonightly_b22");
}
