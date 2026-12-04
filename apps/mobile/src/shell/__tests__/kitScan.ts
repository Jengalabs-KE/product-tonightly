/**
 * The kit-only scan (FIX-SPEC pdes03, plskin review finding 3). Importing this file runs no tests: each screen group
 * calls `scanFolders` with its own folders from its own test.
 *
 *   const found = scanFolders(["features/plan"], { root: SRC });
 *   expect(found).toEqual([]);
 *
 * It flags, in .ts and .tsx files outside __tests__:
 *   v1-import  an import of the old kit ("@tonightly/ui-native" rather than "@tonightly/ui-native/v2")
 *   hex        a hand-written colour (#abc, #aabbcc, rgb(), rgba(), hsl())
 *   font       a raw type size (fontSize or lineHeight written as a number)
 *   radius     a raw radius (borderRadius and its corners written as a number)
 *   spacing    padding, margin or gap written as a number off the scale 0 4 8 12 16 20 24 32 40 48 64
 * Comments are ignored. A file may be excused from a rule only by name, with the reason (see SHELL_EXCEPTIONS).
 */
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative, sep } from "node:path";

export type ScanRule = "v1-import" | "hex" | "font" | "radius" | "spacing";
export type ScanFinding = { file: string; line: number; rule: ScanRule; text: string };
/** File (relative to the scan root, with "/") → the rules it is excused from, and why. */
export type ScanExceptions = Record<string, { rules: ScanRule[]; reason: string }>;

/** The spacing scale (FIX-SPEC system rules). */
export const SPACING_SCALE = [0, 4, 8, 12, 16, 20, 24, 32, 40, 48, 64] as const;

/** Shell files that may not follow a rule, by name, each with its reason. */
export const SHELL_EXCEPTIONS: ScanExceptions = {
  "shell/AppTheme.tsx": { rules: ["v1-import"], reason: "the bridge: it mounts the old kit's theme so screens not yet on kit v2 still draw" },
  "shell/DevKit.tsx": { rules: ["v1-import"], reason: "dev builds only: it shows the old kit's gallery for the Mac check, and goes with the old kit" },
  "shell/brand.tsx": { rules: ["hex"], reason: "the Plansy mark's fixed colours (brand/), which do not follow the theme" },
};

const SPACING_KEY = /\b(padding|margin)(Top|Bottom|Left|Right|Horizontal|Vertical|Start|End)?\s*:\s*(-?\d+(?:\.\d+)?)\b|\b(gap|rowGap|columnGap)\s*:\s*(-?\d+(?:\.\d+)?)\b/g;
const RULES: Array<{ rule: ScanRule; test: (line: string) => boolean }> = [
  { rule: "v1-import", test: (l) => /from\s+["']@tonightly\/ui-native["']/.test(l) || /import\(["']@tonightly\/ui-native["']\)/.test(l) },
  { rule: "hex", test: (l) => /["'`]#[0-9a-fA-F]{3,8}\b|#[0-9a-fA-F]{6}\b|\b(rgba?|hsla?)\(/.test(l) },
  { rule: "font", test: (l) => /\b(fontSize|lineHeight)\s*:\s*\d/.test(l) },
  { rule: "radius", test: (l) => /\bborder(Top|Bottom)?(Left|Right|Start|End)?Radius\s*:\s*\d/.test(l) },
  {
    rule: "spacing",
    test: (l) => {
      for (const m of l.matchAll(SPACING_KEY)) {
        const n = Math.abs(Number(m[3] ?? m[5]));
        if (!(SPACING_SCALE as readonly number[]).includes(n)) return true;
      }
      return false;
    },
  },
];

/** The code of a file with comments blanked out (line numbers kept). */
export function stripComments(src: string): string {
  const noBlocks = src.replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, " "));
  return noBlocks.split("\n").map((l) => l.replace(/(^|[^:"'`\\])\/\/.*$/, "$1")).join("\n");
}

/** Findings in one file's source. */
export function scanSource(src: string, file = "<source>"): ScanFinding[] {
  const out: ScanFinding[] = [];
  stripComments(src).split("\n").forEach((line, i) => {
    for (const r of RULES) if (r.test(line)) out.push({ file, line: i + 1, rule: r.rule, text: line.trim() });
  });
  return out;
}

function walk(dir: string): string[] {
  return readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    if (statSync(p).isDirectory()) return n === "__tests__" || n === "node_modules" ? [] : walk(p);
    return /\.tsx?$/.test(n) && !/\.d\.ts$/.test(n) ? [p] : [];
  });
}

/** The files a scan of these folders reads, relative to `root` with "/". */
export function scannedFiles(folders: string[], root: string): string[] {
  return folders.flatMap((f) => walk(join(root, f))).map((p) => relative(root, p).split(sep).join("/"));
}

/** Findings in every file under the folders (relative to `root`, e.g. apps/mobile/src), less the named exceptions. */
export function scanFolders(folders: string[], { root, exceptions = {} }: { root: string; exceptions?: ScanExceptions }): ScanFinding[] {
  return scannedFiles(folders, root).flatMap((file) => {
    const excused = exceptions[file]?.rules ?? [];
    return scanSource(readFileSync(join(root, file), "utf8"), file).filter((f) => !excused.includes(f.rule));
  });
}
