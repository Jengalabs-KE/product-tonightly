// The Android TEST APK script (scripts/test-apk): settings, preflight, dry run, naming and the full
// flow, with an injected environment, file system and command runner. No Java or SDK is needed.
// @vitest-environment node
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import { realFs } from "../scripts/test-apk/cli.mjs";
import { runTestApk } from "../scripts/test-apk/main.mjs";
import { BUILT_APK, GRADLE_ARGS, buildSteps, formatCommand, outputName } from "../scripts/test-apk/plan.mjs";
import { javaCommand, parseJavaMajor, preflight } from "../scripts/test-apk/preflight.mjs";
import { SETTING_NAMES, checkSettings, isLoopbackHost, settingProblem } from "../scripts/test-apk/settings.mjs";

const GOOD = {
  EXPO_PUBLIC_API_URL: "https://api.example.invalid",
  EXPO_PUBLIC_WEB_URL: "https://www.example.invalid",
  EXPO_PUBLIC_PRIVACY_URL: "https://www.example.invalid/privacy",
};
const MOBILE = "/work/apps/mobile";
const ROOT = "/work";
const JAVA17 = 'openjdk version "17.0.9" 2023-10-17\nOpenJDK Runtime Environment';
const DAY = new Date(2026, 11, 4); // 4 Dec 2026, local time

type Run = (cmd: string, args: string[], opts: { cwd?: string; env?: Record<string, string | undefined>; capture?: boolean }) => { status: number | null; stdout: string; stderr: string };

/** A runner that records every call and answers like a healthy machine unless told otherwise. */
function fakeRunner(opts: { java?: string; javaStatus?: number | null; failStep?: number } = {}) {
  const calls: { cmd: string; args: string[]; cwd?: string; env?: Record<string, string | undefined>; capture?: boolean }[] = [];
  let buildStep = 0;
  const run: Run = (cmd, args, o) => {
    calls.push({ cmd, args, ...o });
    if (o.capture) return { status: "javaStatus" in opts ? (opts.javaStatus as number | null) : 0, stdout: "", stderr: opts.java ?? JAVA17 };
    buildStep += 1;
    return { status: buildStep === opts.failStep ? 3 : 0, stdout: "", stderr: "" };
  };
  return { run, calls };
}

/** An in-memory file system. `files` maps path to text; `dirs` lists folders that exist. */
function fakeFs(files: Record<string, string> = {}, dirs: string[] = []) {
  const f: Record<string, string> = { [join(MOBILE, "app.json")]: JSON.stringify({ expo: { version: "0.0.1" } }), ...files };
  const d = new Set(dirs);
  const writes: string[] = [];
  const fs = {
    isDir: (p: string) => d.has(p),
    isFile: (p: string) => p in f,
    readText: (p: string) => f[p],
    mkdirp: (p: string) => void d.add(p),
    writeText: (p: string, t: string) => {
      f[p] = t;
      writes.push(p);
    },
    copy: (a: string, b: string) => {
      f[b] = f[a] ?? "";
      writes.push(b);
    },
    size: (p: string) => (f[p] ?? "").length,
    sha256: () => "a".repeat(64),
  };
  return { fs, files: f, writes };
}

const builtApk = join(MOBILE, ...BUILT_APK);

function go(argv: string[], env: Record<string, string | undefined>, runner = fakeRunner(), fsx = fakeFs({ [builtApk]: "apk-bytes" }, ["/sdk"])) {
  const lines: string[] = [];
  const code = runTestApk({ argv, env, mobileDir: MOBILE, repoRoot: ROOT, fs: fsx.fs, run: runner.run, now: () => DAY, log: (l: string) => lines.push(l) });
  return { code, text: lines.join("\n"), runner, fsx };
}
const HEALTHY = { ...GOOD, ANDROID_HOME: "/sdk" };

describe("address cases stop the script before any build step", () => {
  it("accepts public https addresses", () => {
    expect(checkSettings(GOOD).ok).toBe(true);
    expect((checkSettings(GOOD).hosts as Record<string, string>).EXPO_PUBLIC_API_URL).toBe("api.example.invalid");
  });

  it.each([
    ["missing", undefined, /is not set/],
    ["blank", "   ", /is not set/],
    ["not an address", "api.example.invalid", /not a full web address/],
    ["http", "http://api.example.invalid", /must start with https/],
    ["ftp", "ftp://api.example.invalid", /must start with https/],
    ["localhost", "https://localhost:5185", /build machine itself/],
    ["a localhost subdomain", "https://app.localhost", /build machine itself/],
    ["localhost with a trailing dot", "https://localhost./", /build machine itself/],
    ["127.0.0.1", "https://127.0.0.1:5185", /build machine itself/],
    ["another 127.x address", "https://127.1.2.3", /build machine itself/],
    ["short loopback form", "https://127.1", /build machine itself/],
    ["hex loopback form", "https://0x7f.0.0.1", /build machine itself/],
    ["0.0.0.0", "https://0.0.0.0", /build machine itself/],
    ["IPv6 loopback", "https://[::1]", /build machine itself/],
    ["IPv6 unspecified", "https://[::]", /build machine itself/],
    ["IPv4 loopback inside IPv6", "https://[::ffff:127.0.0.1]", /build machine itself/],
    ["a password in the address", "https://name:secret@api.example.invalid", /user name or password/],
  ])("%s is refused", (_label, value, why) => {
    expect(settingProblem("EXPO_PUBLIC_API_URL", value as string | undefined)).toMatch(why);
  });

  it("does not call a public address loopback", () => {
    expect(isLoopbackHost("api.example.invalid")).toBe(false);
    expect(isLoopbackHost("192.0.2.10")).toBe(false);
    expect(isLoopbackHost("128.0.0.1")).toBe(false);
    expect(isLoopbackHost("[2001:db8::1]")).toBe(false);
  });

  it.each(SETTING_NAMES)("a bad %s: no command runs and nothing is written", (name) => {
    for (const bad of [undefined, "http://api.example.invalid", "https://127.0.0.1:5185", "https://localhost"]) {
      const r = go([], { ...HEALTHY, [name]: bad });
      expect(r.code).toBe(1);
      expect(r.runner.calls).toEqual([]);
      expect(r.fsx.writes).toEqual([]);
      expect(r.text).toContain(name);
      expect(r.text).toContain("nothing was built");
    }
  });

  it("names every bad setting at once", () => {
    const r = go([], { ANDROID_HOME: "/sdk" });
    expect(SETTING_NAMES.every((n) => r.text.includes(`${n} is not set`))).toBe(true);
  });
});

describe("preflight names what is missing and builds nothing", () => {
  it("reads Java versions", () => {
    expect(parseJavaMajor('openjdk version "17.0.9" 2023-10-17')).toBe(17);
    expect(parseJavaMajor('java version "1.8.0_292"')).toBe(8);
    expect(parseJavaMajor('openjdk version "21" 2023-09-19')).toBe(21);
    expect(parseJavaMajor("nothing useful")).toBeNull();
  });

  it("uses JAVA_HOME's java when set", () => {
    expect(javaCommand({})).toBe("java");
    expect(javaCommand({ JAVA_HOME: "/jdk" })).toBe(join("/jdk", "bin", "java"));
  });

  it("passes with Java 17 and an SDK folder", () => {
    const r = preflight({ env: { ANDROID_HOME: "/sdk" }, run: fakeRunner().run, isDir: (p: string) => p === "/sdk" });
    expect(r).toEqual({ ok: true, problems: [] });
  });

  it("says Java is missing when it will not start", () => {
    const r = go([], HEALTHY, fakeRunner({ javaStatus: null }));
    expect(r.code).toBe(1);
    expect(r.text).toMatch(/Java is missing\. Install JDK 17/);
    expect(r.runner.calls.every((c) => c.capture)).toBe(true);
    expect(r.fsx.writes).toEqual([]);
  });

  it("says when JAVA_HOME is set but empty of Java", () => {
    const r = go([], { ...HEALTHY, JAVA_HOME: "/nowhere" }, fakeRunner({ javaStatus: 127 }));
    expect(r.text).toMatch(/JAVA_HOME is set but there is no working Java/);
  });

  it("says which Java it found when it is not 17", () => {
    const r = go([], HEALTHY, fakeRunner({ java: 'openjdk version "21.0.1"' }));
    expect(r.code).toBe(1);
    expect(r.text).toMatch(/Java 21 was found, but this build needs JDK 17/);
    expect(r.runner.calls).toHaveLength(1); // only `java -version`, no build step
  });

  it("says ANDROID_HOME is not set", () => {
    const r = go([], GOOD);
    expect(r.code).toBe(1);
    expect(r.text).toMatch(/ANDROID_HOME is not set/);
    expect(r.runner.calls).toHaveLength(1);
  });

  it("says ANDROID_HOME is not a folder", () => {
    const r = go([], { ...GOOD, ANDROID_HOME: "/missing" });
    expect(r.code).toBe(1);
    expect(r.text).toMatch(/ANDROID_HOME is set to \/missing, but that folder does not exist/);
    expect(r.runner.calls).toHaveLength(1);
  });

  it("lists Java and the SDK together when both are missing", () => {
    const r = go([], GOOD, fakeRunner({ javaStatus: null }));
    expect(r.text).toMatch(/Java is missing/);
    expect(r.text).toMatch(/ANDROID_HOME is not set/);
    expect(r.runner.calls.every((c) => c.capture)).toBe(true);
  });
});

describe("--dry-run runs no command", () => {
  it("records no command and writes nothing, with good settings", () => {
    const r = go(["--dry-run"], HEALTHY);
    expect(r.code).toBe(0);
    expect(r.runner.calls).toEqual([]);
    expect(r.fsx.writes).toEqual([]);
  });

  it("prints every command and the setting names", () => {
    const r = go(["--dry-run"], HEALTHY);
    expect(r.text).toContain("DRY RUN");
    for (const n of SETTING_NAMES) expect(r.text).toContain(n);
    expect(r.text).toContain("pnpm install --frozen-lockfile");
    expect(r.text).toContain("pnpm --filter '@tonightly/mobile^...' build");
    expect(r.text).toContain("pnpm exec expo prebuild --platform android --clean --no-install");
    expect(r.text).toContain("./gradlew assembleRelease -PreactNativeArchitectures=arm64-v8a --max-workers=3");
    expect(r.text).toContain(join("dist-apk", "plansy-TEST-0.0.1-20261204.apk"));
  });

  it("never prints a setting's value, only its host", () => {
    const r = go(["--dry-run"], { ...HEALTHY, EXPO_PUBLIC_API_URL: "https://api.example.invalid/secret-path?token=abc" });
    expect(r.text).toContain("host api.example.invalid");
    expect(r.text).not.toContain("secret-path");
    expect(r.text).not.toContain("token=abc");
  });

  it("still runs nothing, and says so, when settings are bad", () => {
    const r = go(["--dry-run"], { ANDROID_HOME: "/sdk" });
    expect(r.code).toBe(1);
    expect(r.runner.calls).toEqual([]);
    expect(r.text).toMatch(/would stop a real run/);
  });
});

describe("the output file name says TEST", () => {
  it("is plansy-TEST-<version>-<yyyymmdd>.apk", () => {
    expect(outputName("0.0.1", DAY)).toBe("plansy-TEST-0.0.1-20261204.apk");
    expect(outputName("1.2.3-beta.1", new Date(2027, 0, 9))).toBe("plansy-TEST-1.2.3-beta.1-20270109.apk");
  });

  it("refuses a version that is not safe in a file name", () => {
    expect(() => outputName("../1", DAY)).toThrow(/not usable in a file name/);
    expect(() => outputName("", DAY)).toThrow();
  });

  it("reads the version from app.json and stops cleanly when it is missing", () => {
    const fsx = fakeFs({ [join(MOBILE, "app.json")]: JSON.stringify({ expo: {} }) });
    const r = go([], HEALTHY, fakeRunner(), fsx);
    expect(r.code).toBe(1);
    expect(r.text).toMatch(/no expo\.version/);
    expect(r.runner.calls).toEqual([]);
  });
});

describe("a full run", () => {
  it("runs the four steps in order, in the right folders, with the settings", () => {
    const r = go([], { ...HEALTHY, EXPO_PUBLIC_API_URL: ` ${GOOD.EXPO_PUBLIC_API_URL} ` });
    expect(r.code).toBe(0);
    const builds = r.runner.calls.filter((c) => !c.capture);
    expect(builds.map((c) => [c.cmd, ...c.args].join(" "))).toEqual([
      "pnpm install --frozen-lockfile",
      "pnpm --filter @tonightly/mobile^... build",
      "pnpm exec expo prebuild --platform android --clean --no-install",
      `./gradlew ${GRADLE_ARGS.join(" ")}`,
    ]);
    expect(builds.map((c) => c.cwd)).toEqual([ROOT, ROOT, MOBILE, join(MOBILE, "android")]);
    for (const b of builds) {
      expect(b.env?.EXPO_PUBLIC_API_URL).toBe(GOOD.EXPO_PUBLIC_API_URL); // trimmed
      expect(b.env?.EXPO_PUBLIC_WEB_URL).toBe(GOOD.EXPO_PUBLIC_WEB_URL);
      expect(b.env?.EXPO_PUBLIC_PRIVACY_URL).toBe(GOOD.EXPO_PUBLIC_PRIVACY_URL);
      expect(b.env?.EXPO_NO_TELEMETRY).toBe("1");
    }
  });

  it("builds for arm64 only, the release variant, with no key or signing option", () => {
    expect(GRADLE_ARGS).toEqual(["assembleRelease", "-PreactNativeArchitectures=arm64-v8a", "--max-workers=3"]);
    const all = buildSteps({ repoRoot: ROOT, mobileDir: MOBILE }).map(formatCommand).join("\n");
    expect(all).not.toMatch(/keystore|signing|storePassword|keyAlias/i);
  });

  it("copies the APK to dist-apk under a TEST name and prints path, size and SHA-256", () => {
    const r = go([], HEALTHY);
    const out = join(MOBILE, "dist-apk", "plansy-TEST-0.0.1-20261204.apk");
    expect(r.code).toBe(0);
    expect(r.fsx.files[out]).toBe("apk-bytes");
    expect(r.text).toContain(`Path:   ${out}`);
    expect(r.text).toContain("9 bytes");
    expect(r.text).toContain(`SHA-256: ${"a".repeat(64)}`);
    expect(r.text).toMatch(/TEST/);
  });

  it("keeps dist-apk out of git with a .gitignore inside it", () => {
    const r = go([], HEALTHY);
    expect(r.fsx.files[join(MOBILE, "dist-apk", ".gitignore")]).toBe("*\n");
  });

  it("stops at the step that fails and says which", () => {
    const r = go([], HEALTHY, fakeRunner({ failStep: 3 }));
    expect(r.code).toBe(1);
    expect(r.text).toMatch(/step 3 \(Generate the Android project\) failed with exit code 3/);
    expect(r.runner.calls.filter((c) => !c.capture)).toHaveLength(3);
    expect(r.fsx.writes).toEqual([]);
  });

  it("stops if the build ends without an APK", () => {
    const r = go([], HEALTHY, fakeRunner(), fakeFs({}, ["/sdk"]));
    expect(r.code).toBe(1);
    expect(r.text).toMatch(/APK is not at/);
    expect(r.fsx.writes).toEqual([]);
  });
});

describe("command line", () => {
  it("--help prints usage and runs nothing", () => {
    const r = go(["--help"], {});
    expect(r.code).toBe(0);
    expect(r.text).toContain("Usage:");
    expect(r.runner.calls).toEqual([]);
  });

  it("an unknown option stops with code 2", () => {
    const r = go(["--publish"], HEALTHY);
    expect(r.code).toBe(2);
    expect(r.runner.calls).toEqual([]);
  });

  it("ignores a bare -- from the package runner", () => {
    expect(go(["--", "--dry-run"], HEALTHY).code).toBe(0);
  });
});

describe("the real file system helpers", () => {
  const tmp = mkdtempSync(join(tmpdir(), "test-apk-test-"));
  afterAll(() => rmSync(tmp, { recursive: true, force: true }));

  it("copies a file and reports its size and SHA-256", () => {
    const a = join(tmp, "a.apk");
    writeFileSync(a, "abc");
    const dir = join(tmp, "out", "deeper");
    realFs.mkdirp(dir);
    const b = join(dir, "b.apk");
    realFs.copy(a, b);
    expect(readFileSync(b, "utf8")).toBe("abc");
    expect(realFs.size(b)).toBe(3);
    expect(realFs.sha256(b)).toBe("ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
    expect(realFs.isFile(b)).toBe(true);
    expect(realFs.isDir(dir)).toBe(true);
    expect(realFs.isDir(join(tmp, "nope"))).toBe(false);
    expect(realFs.isFile(join(tmp, "nope"))).toBe(false);
    mkdirSync(join(tmp, "x"), { recursive: true });
    expect(realFs.isFile(join(tmp, "x"))).toBe(false);
  });
});
