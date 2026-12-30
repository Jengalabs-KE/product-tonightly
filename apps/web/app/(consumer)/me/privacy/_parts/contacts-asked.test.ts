// Finding friends from contacts is not built, so no page of the website asks a yes for it. The question's words
// stay in one place for the day it opens; only Me > Privacy reads them, and it keeps the question shut
// (privacy-soon.test.tsx).
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { expect, it } from "vitest";

const WEB = join(__dirname, "../../../../..");
const files = (dir: string): string[] => readdirSync(dir).flatMap((n) => {
  const p = join(dir, n);
  if (statSync(p).isDirectory()) return n === "node_modules" || n.startsWith(".") ? [] : files(p);
  return /\.tsx?$/.test(n) && !/\.test\.tsx?$/.test(n) ? [p] : [];
});

it("no other page of the website asks for contacts", () => {
  const all = [...files(join(WEB, "app")), ...files(join(WEB, "src"))];
  expect(all.length).toBeGreaterThan(100);
  const asks = all.filter((f) => /\bC_CON\b|Find friends from your contacts\?|type: "contacts"/.test(readFileSync(f, "utf8"))).map((f) => relative(WEB, f)).sort();
  expect(asks).toEqual(["src/consumer/me/consentFlow.ts", "src/consumer/session/onboarding.ts"]);
});
