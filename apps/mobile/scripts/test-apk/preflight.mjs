// What the build machine must have before anything is built: Java 17 and the Android SDK.
import { join } from "node:path";

export const REQUIRED_JAVA = 17;

/** The major Java version from `java -version` text (`version "17.0.9"` gives 17, `"1.8.0_292"` gives 8), or null. */
export function parseJavaMajor(text) {
  const m = /version "(\d+)(?:\.(\d+))?/.exec(String(text));
  if (!m) return null;
  const first = Number(m[1]);
  return first === 1 && m[2] !== undefined ? Number(m[2]) : first;
}

/** The Java that Gradle will use: JAVA_HOME when set, else the one on the PATH. */
export function javaCommand(env) {
  const home = env.JAVA_HOME?.trim();
  return home ? join(home, "bin", "java") : "java";
}

/**
 * Check Java and the Android SDK. Every missing item gets its own plain sentence.
 * `run(cmd, args, opts)` returns { status, stdout, stderr }; `isDir(path)` says whether a folder exists.
 */
export function preflight({ env, run, isDir }) {
  const problems = [];

  const java = run(javaCommand(env), ["-version"], { capture: true });
  const javaText = `${java.stdout ?? ""}\n${java.stderr ?? ""}`;
  if (java.status !== 0 || java.error) {
    problems.push(
      env.JAVA_HOME?.trim()
        ? `Java is missing: JAVA_HOME is set but there is no working Java inside it. Point JAVA_HOME at a JDK ${REQUIRED_JAVA} folder.`
        : `Java is missing. Install JDK ${REQUIRED_JAVA} and make sure \`java -version\` works (or set JAVA_HOME to it).`,
    );
  } else {
    const major = parseJavaMajor(javaText);
    if (major === null) {
      problems.push(`Java answered, but its version could not be read. This build needs JDK ${REQUIRED_JAVA}.`);
    } else if (major !== REQUIRED_JAVA) {
      problems.push(`Java ${major} was found, but this build needs JDK ${REQUIRED_JAVA}. Install JDK ${REQUIRED_JAVA} and point JAVA_HOME at it.`);
    }
  }

  const sdk = env.ANDROID_HOME?.trim();
  if (!sdk) {
    problems.push("ANDROID_HOME is not set. Set it to the Android SDK folder (Android Studio shows the path under Settings, Android SDK).");
  } else if (!isDir(sdk)) {
    problems.push(`ANDROID_HOME is set to ${sdk}, but that folder does not exist. Install the Android SDK there or fix the path.`);
  }

  return { ok: problems.length === 0, problems };
}
