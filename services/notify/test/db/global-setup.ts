import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

/** Rebuilds tonightly_b24 from the migrations before the database tests (NOTIFY_DB_REUSE=1 skips it). */
export default function setup(): void {
  if (process.env.NOTIFY_DB_REUSE === "1") return;
  const script = fileURLToPath(new URL("../../scripts/db-create.sh", import.meta.url));
  execFileSync("bash", [script], { stdio: "inherit" });
}
