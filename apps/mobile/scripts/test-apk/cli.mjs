// Entry point: `pnpm build:android:test-apk`. Wires the real files, commands and clock into main.mjs.
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { copyFileSync, mkdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { runTestApk } from "./main.mjs";

const kind = (p) => {
  try {
    return statSync(p);
  } catch {
    return null;
  }
};

/** The real file system, as main.mjs expects it. */
export const realFs = {
  isDir: (p) => kind(p)?.isDirectory() ?? false,
  isFile: (p) => kind(p)?.isFile() ?? false,
  readText: (p) => readFileSync(p, "utf8"),
  mkdirp: (p) => void mkdirSync(p, { recursive: true }),
  writeText: (p, text) => writeFileSync(p, text),
  copy: (from, to) => copyFileSync(from, to),
  size: (p) => statSync(p).size,
  sha256: (p) => createHash("sha256").update(readFileSync(p)).digest("hex"),
};

/** The real command runner. `capture` keeps the output; otherwise the build shows its output as it goes. */
export function realRun(cmd, args, { cwd, env, capture }) {
  const r = spawnSync(cmd, args, { cwd, env, encoding: "utf8", stdio: capture ? "pipe" : "inherit" });
  return { status: r.status, stdout: r.stdout ?? "", stderr: r.stderr ?? "", error: r.error };
}

const here = dirname(fileURLToPath(import.meta.url));

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const mobileDir = resolve(here, "../..");
  const code = runTestApk({
    argv: process.argv.slice(2),
    env: process.env,
    mobileDir,
    repoRoot: resolve(mobileDir, "../.."),
    fs: realFs,
    run: realRun,
    now: () => new Date(),
    log: (line) => console.log(line),
  });
  process.exit(code);
}
