import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

/** Fresh demo rows before the flows: take the old ones out, apply the b21 migration, seed again. */
export default function globalSetup() {
  if (process.env.ADMIN_E2E_SKIP_SEED === "1") return;
  const cwd = fileURLToPath(new URL("..", import.meta.url));
  execFileSync("bash", ["scripts/db-apply.sh"], { cwd, stdio: "inherit" });
  execFileSync("pnpm", ["exec", "tsx", "scripts/seed.ts", "--remove"], { cwd, stdio: "inherit" });
  execFileSync("pnpm", ["exec", "tsx", "scripts/seed.ts"], { cwd, stdio: "inherit" });
}
