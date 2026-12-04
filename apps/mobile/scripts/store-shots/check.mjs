/**
 * The output check: after a run, every expected file must exist with exactly the declared pixel size
 * and no alpha channel, and the Google Play size limits must hold. Returns the problems (empty when
 * all is well); the runner exits non-zero if there is any.
 */
import { readFile, stat } from "node:fs/promises";
import { join } from "node:path";
import { STORE_RULES } from "./config.mjs";
import { checkPng } from "./png.mjs";

/**
 * @param {string} outDir
 * @param {Array<{ device: string, path: string, width: number, height: number }>} files  from expectedFiles()
 * @returns {Promise<string[]>}
 */
export async function verifyOutputs(outDir, files) {
  const problems = [];
  for (const f of files) {
    const file = join(outDir, f.path);
    const s = await stat(file).catch(() => null);
    if (!s || !s.isFile()) {
      problems.push(`${f.path}: missing`);
      continue;
    }
    const rule = STORE_RULES[f.device];
    if (rule?.maxBytes && s.size > rule.maxBytes) problems.push(`${f.path}: ${s.size} bytes, over the ${rule.maxBytes} byte limit`);
    for (const p of checkPng(await readFile(file), f)) problems.push(`${f.path}: ${p}`);
  }
  return problems;
}
