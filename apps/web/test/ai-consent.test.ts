/**
 * C-AI on the web (docs/legal/07, DRAFT for the advocate): the Privacy screen carries the switch with the
 * document's words and version, and the web Ask page reads our own listings only, so it sends nothing to
 * an AI provider and needs no ask before it. If that page ever calls Tilly's routes, this test fails and
 * the ask must be added first.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const ROOT = join(import.meta.dirname, "..");
const read = (p: string) => readFileSync(join(ROOT, p), "utf8");

describe("web Privacy: Tilly and AI", () => {
  const screen = read("app/(consumer)/me/privacy/_parts/PrivacyScreen.tsx");
  const doc = readFileSync(join(ROOT, "../../docs/legal/07-consent-wording.md"), "utf8").replace(/\*\*/g, "");
  const section = doc.slice(doc.indexOf("## C-AI v1"), doc.indexOf("\n## C-NOT v1"));

  it("has an ai_chat switch that records the document's version", () => {
    expect(screen).toMatch(/type: "ai_chat", label: "Let Tilly use AI to answer you"/);
    expect(screen).toMatch(/AI_WORDING = "c-ai-1"/);
    expect(screen).toMatch(/wordingVersion = CONSENTS\.find\(\(c\) => c\.type === type\)\?\.wording \?\? WORDING/);
  });

  it("shows the document's body and settings line, and does not name a provider", () => {
    const body = /Body: (.+)/.exec(section)?.[1];
    expect(body).toBeTruthy();
    const words = /const AI_WORDS = "(.+)";/.exec(screen)![1]!;
    expect(words.startsWith(body!)).toBe(true);
    expect(words.slice(body!.length).trim()).toBe("Off: Tilly answers from our own listings only.");
    expect(words).not.toMatch(/anthropic|openai|gemini|claude|gpt|google|mistral|llama/i);
  });
});

describe("web Ask page: our own listings only", () => {
  const page = read("app/(consumer)/ask/page.tsx");
  it("calls only the listings routes, never Tilly's model routes", () => {
    const calls = [...page.matchAll(/api\.call\("(\w+)"/g)].map((m) => m[1]);
    expect(new Set(calls)).toEqual(new Set(["searchPlaces", "listEvents"]));
    expect(page).not.toMatch(/askQuota|startVoiceUpload|takeDraft|tillyPicks|askFeedback|\/ask\//);
  });
});
