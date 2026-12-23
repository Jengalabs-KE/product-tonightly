// The web app's `test` script. With no name: every test, then the first-screen check. With a name
// (`pnpm --filter @tonightly/web test <file>`): only that, and no build.
import { spawnSync } from "node:child_process";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

/** The commands to run, in order, for the words given after `test`. */
export function steps(args) {
  const named = args.filter((a) => a !== "--");
  return named.length ? [["vitest", "run", ...named]] : [["vitest", "run"], ["node", "scripts/first-screen-check.mjs"]];
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const cwd = join(dirname(fileURLToPath(import.meta.url)), "..");
  for (const [command, ...args] of steps(process.argv.slice(2))) {
    const { status } = spawnSync(command, args, { cwd, stdio: "inherit" });
    if (status !== 0) process.exit(status ?? 1);
  }
}
