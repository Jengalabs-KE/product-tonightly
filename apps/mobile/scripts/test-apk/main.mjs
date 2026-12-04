// One command, one Android TEST APK. Everything outside the program (files, commands, clock, output)
// is handed in, so the tests run the whole flow without Java, an SDK or a build.
import { join } from "node:path";
import { OUT_DIR_NAME, BUILT_APK, buildSteps, formatCommand, outputName } from "./plan.mjs";
import { REQUIRED_JAVA, preflight } from "./preflight.mjs";
import { SETTING_NAMES, checkSettings } from "./settings.mjs";

export const USAGE = [
  "Usage: pnpm build:android:test-apk [--dry-run]",
  "",
  "  Makes an Android TEST APK for your own phone. Nothing is uploaded or published.",
  "  --dry-run   print the settings and commands, run nothing",
  "",
  `  Needs: ${SETTING_NAMES.join(", ")} (public https addresses), JDK ${REQUIRED_JAVA}, and ANDROID_HOME (the Android SDK folder).`,
];

export const BANNER = "Plansy Android TEST build. For your own test phone only. Signed with the debug key: never for a store or for other people.";

/** Read the command line. Returns { dryRun, help } or { error }. */
export function parseArgs(argv) {
  const out = { dryRun: false, help: false };
  for (const a of argv) {
    if (a === "--dry-run") out.dryRun = true;
    else if (a === "--help" || a === "-h") out.help = true;
    else if (a !== "--") return { error: `Unknown option: ${a}` };
  }
  return out;
}

function readVersion(fs, mobileDir) {
  const app = JSON.parse(fs.readText(join(mobileDir, "app.json")));
  const version = app?.expo?.version;
  if (typeof version !== "string" || !version) throw new Error("app.json has no expo.version.");
  return version;
}

const mb = (bytes) => `${(bytes / (1024 * 1024)).toFixed(1)} MB`;

/**
 * Run the whole thing and return the exit code (0 done, 1 refused or failed, 2 bad command line).
 * deps: argv, env, mobileDir, repoRoot, fs, run(cmd, args, { cwd, env, capture }), now(), log(line)
 */
export function runTestApk({ argv, env, mobileDir, repoRoot, fs, run, now, log }) {
  const args = parseArgs(argv);
  if (args.error) {
    log(args.error);
    USAGE.forEach(log);
    return 2;
  }
  if (args.help) {
    USAGE.forEach(log);
    return 0;
  }

  log(BANNER);
  log("");

  let fileName;
  try {
    fileName = outputName(readVersion(fs, mobileDir), now());
  } catch (e) {
    log(`Cannot name the APK: ${e.message}`);
    return 1;
  }
  const settings = checkSettings(env);
  const steps = buildSteps({ repoRoot, mobileDir });
  const outDir = join(mobileDir, OUT_DIR_NAME);
  const outFile = join(outDir, fileName);

  const printSettings = () => {
    log("Settings (read from your shell, never saved):");
    for (const name of SETTING_NAMES) log(`  ${name}: ${settings.hosts[name] ? `ok, host ${settings.hosts[name]}` : "PROBLEM"}`);
  };
  const printProblems = (title, problems) => {
    log(title);
    problems.forEach((p) => log(`  - ${p}`));
  };
  const printCommands = () => {
    log("Commands, in order:");
    steps.forEach((s, i) => log(`  ${i + 1}. [${s.where}] ${formatCommand(s)}`));
    log(`The finished APK is copied to ${join(OUT_DIR_NAME, fileName)}`);
  };

  if (args.dryRun) {
    log("DRY RUN: nothing is run.");
    printSettings();
    log(`Before building, a real run checks: \`java -version\` is JDK ${REQUIRED_JAVA}, and ANDROID_HOME is a folder.`);
    printCommands();
    if (!settings.ok) {
      log("");
      printProblems("These settings would stop a real run:", settings.problems);
      return 1;
    }
    return 0;
  }

  if (!settings.ok) {
    printProblems("Not started. These settings need fixing first (nothing was built):", settings.problems);
    return 1;
  }
  printSettings();

  const check = preflight({ env, run, isDir: (p) => fs.isDir(p) });
  if (!check.ok) {
    printProblems("Not started. This machine is missing something (nothing was built):", check.problems);
    return 1;
  }
  log(`Java ${REQUIRED_JAVA} and the Android SDK are there.`);

  const stepEnv = { ...env, ...settings.values, EXPO_NO_TELEMETRY: "1" };
  for (const [i, step] of steps.entries()) {
    log("");
    log(`Step ${i + 1} of ${steps.length}: ${step.label}`);
    log(`  [${step.where}] ${formatCommand(step)}`);
    const result = run(step.cmd, step.args, { cwd: step.cwd, env: stepEnv, capture: false });
    if (result.status !== 0) {
      log("");
      log(`Stopped: step ${i + 1} (${step.label}) failed${result.status === null ? " to start" : ` with exit code ${result.status}`}. No APK was made.`);
      return 1;
    }
  }

  const built = join(mobileDir, ...BUILT_APK);
  if (!fs.isFile(built)) {
    log("");
    log(`Stopped: the build finished but the APK is not at ${built}. No APK was made.`);
    return 1;
  }

  fs.mkdirp(outDir);
  // Keep every file in this folder out of git, without touching any ignore file outside this script.
  fs.writeText(join(outDir, ".gitignore"), "*\n");
  fs.copy(built, outFile);

  log("");
  log("Done. TEST APK ready:");
  log(`  Path:   ${outFile}`);
  log(`  Size:   ${mb(fs.size(outFile))} (${fs.size(outFile)} bytes)`);
  log(`  SHA-256: ${fs.sha256(outFile)}`);
  log("This is a test build: install it on your own phone only (see apps/mobile/README.md, Android test build).");
  return 0;
}
