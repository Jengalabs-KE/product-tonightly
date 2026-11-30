import { readFileSync } from "node:fs";

/** The last 6-digit code the mock SMS provider logged. */
export function lastCode(log) {
  const lines = readFileSync(log, "utf8").trim().split("\n").reverse();
  for (const l of lines) {
    if (!l.includes("mock sms")) continue;
    const m = /\b(\d{6})\b/.exec(JSON.parse(l).body ?? "");
    if (m) return m[1];
  }
  throw new Error("no code in the API log");
}
