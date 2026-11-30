import { execFileSync } from "node:child_process";
import { randomInt } from "node:crypto";
import { writeFileSync } from "node:fs";
import { PHONE_COUNTER } from "./phone-counter";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

/** Builds the isolated test database once per run (set TEST_DB_REUSE=1 to skip). */
export default function setup(): void {
  writeFileSync(PHONE_COUNTER, String(randomInt(0, 100_000)));
  if (process.env.TEST_DB_REUSE === "1") return;
  const script = resolve(dirname(fileURLToPath(import.meta.url)), "../scripts/test-db.sh");
  execFileSync("bash", [script], { stdio: "inherit" });
}
