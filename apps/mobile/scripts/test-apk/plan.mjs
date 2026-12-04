// The build steps, the APK's place before and after, and its name. Pure: nothing here runs anything.
import { join } from "node:path";

/** Where Gradle puts the release APK, under apps/mobile. */
export const BUILT_APK = ["android", "app", "build", "outputs", "apk", "release", "app-release.apk"];

/** Folder for finished test APKs under apps/mobile. The script keeps it out of git itself (see main.mjs). */
export const OUT_DIR_NAME = "dist-apk";

/** One CPU architecture (a modern phone) and a few workers keep the build small and the machine usable. */
export const GRADLE_ARGS = ["assembleRelease", "-PreactNativeArchitectures=arm64-v8a", "--max-workers=3"];

const pad = (n) => String(n).padStart(2, "0");

/** `plansy-TEST-<version>-<yyyymmdd>.apk`, on the machine's local date. */
export function outputName(version, date) {
  if (!/^[0-9A-Za-z][0-9A-Za-z.+-]*$/.test(version)) {
    throw new Error(`The app version "${version}" in app.json is not usable in a file name.`);
  }
  const day = `${date.getFullYear()}${pad(date.getMonth() + 1)}${pad(date.getDate())}`;
  return `plansy-TEST-${version}-${day}.apk`;
}

/** The commands, in order. `where` is a short label for the folder each one runs in. */
export function buildSteps({ repoRoot, mobileDir }) {
  return [
    { label: "Install packages", where: "repo root", cwd: repoRoot, cmd: "pnpm", args: ["install", "--frozen-lockfile"] },
    { label: "Build the packages the app imports", where: "repo root", cwd: repoRoot, cmd: "pnpm", args: ["--filter", "@tonightly/mobile^...", "build"] },
    {
      label: "Generate the Android project",
      where: "apps/mobile",
      cwd: mobileDir,
      cmd: "pnpm",
      args: ["exec", "expo", "prebuild", "--platform", "android", "--clean", "--no-install"],
    },
    { label: "Build the APK", where: "apps/mobile/android", cwd: join(mobileDir, "android"), cmd: "./gradlew", args: GRADLE_ARGS },
  ];
}

/** A command as a person would type it. Arguments with unusual characters are single-quoted. */
export function formatCommand(step) {
  const quote = (a) => (/^[A-Za-z0-9_\-./:=@+]+$/.test(a) ? a : `'${a.replaceAll("'", "'\\''")}'`);
  return [step.cmd, ...step.args].map(quote).join(" ");
}
