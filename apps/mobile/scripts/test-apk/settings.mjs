// The three addresses a test APK is built with. A phone can only reach a public https address, so
// anything else stops the build before it starts. Values are read from the environment and never stored.

export const SETTING_NAMES = ["EXPO_PUBLIC_API_URL", "EXPO_PUBLIC_WEB_URL", "EXPO_PUBLIC_PRIVACY_URL"];

/** True for addresses that mean "the build machine itself": localhost, 127.x, ::1, 0.0.0.0 and friends. */
export function isLoopbackHost(hostname) {
  const h = String(hostname).toLowerCase().replace(/^\[|\]$/g, "").replace(/\.$/, "");
  if (h === "localhost" || h.endsWith(".localhost")) return true;
  if (h === "::" || h === "::1") return true;
  if (/^(127|0)\.\d+\.\d+\.\d+$/.test(h)) return true;
  // IPv4 inside IPv6, e.g. ::ffff:7f00:1 (the URL parser turns ::ffff:127.0.0.1 into this form).
  const mapped = /^::ffff:([0-9a-f]{1,4}):[0-9a-f]{1,4}$/.exec(h);
  if (mapped) {
    const firstOctet = parseInt(mapped[1], 16) >> 8;
    return firstOctet === 127 || firstOctet === 0;
  }
  return false;
}

/** A plain-words problem with one setting, or null when it is fine. */
export function settingProblem(name, value) {
  const v = typeof value === "string" ? value.trim() : "";
  if (!v) return `${name} is not set. Set it to the public https address of the matching service.`;
  let url;
  try {
    url = new URL(v);
  } catch {
    return `${name} is not a full web address. Start it with https://.`;
  }
  if (url.protocol !== "https:") {
    return `${name} must start with https://. Android blocks plain http in a release build, so the app could not reach it.`;
  }
  if (url.username || url.password) {
    return `${name} must not contain a user name or password. Leave logins out of the address.`;
  }
  if (isLoopbackHost(url.hostname)) {
    return `${name} points at the build machine itself (localhost or 127.x). A phone cannot reach that. Use a public https address or a tunnel.`;
  }
  return null;
}

/**
 * Check all three settings.
 * Returns `values` (trimmed, to hand to the build), `problems` (plain sentences) and `hosts`
 * (host name per good setting, safe to print).
 */
export function checkSettings(env) {
  const values = {};
  const hosts = {};
  const problems = [];
  for (const name of SETTING_NAMES) {
    const problem = settingProblem(name, env[name]);
    if (problem) {
      problems.push(problem);
    } else {
      values[name] = env[name].trim();
      hosts[name] = new URL(values[name]).host;
    }
  }
  return { ok: problems.length === 0, values, hosts, problems };
}
