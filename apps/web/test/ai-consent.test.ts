/**
 * C-AI on the web (DRAFT for the advocate): the Privacy screen carries the switch with the
 * drafted words and version, and the web Ask page reads our own listings only, so it sends nothing to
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
  // The C-AI body as drafted (the entry in docs/legal/07 is outside this part: see the hand-over).
  const body = "Tilly is an AI. To answer you, Plansy sends the words of your Ask, typed or spoken, to an AI provider, a company we pay to run it. We don't send your name or phone number. We keep your Asks for 90 days. If you say no, nothing you type or say is sent to an AI provider.";

  it("has an ai_chat switch that records the document's version", () => {
    expect(screen).toMatch(/type: "ai_chat", label: "Let Tilly use AI to answer you"/);
    expect(screen).toMatch(/AI_WORDING = "c-ai-1"/);
    expect(screen).toMatch(/wordingVersion = CONSENTS\.find\(\(c\) => c\.type === type\)\?\.wording \?\? WORDING/);
  });

  it("shows the drafted body and settings line, and does not name a provider", () => {
    const words = /const AI_WORDS = "(.+)";/.exec(screen)![1]!;
    expect(words.startsWith(body)).toBe(true);
    expect(words.slice(body.length).trim()).toBe("Off: Tilly answers from our own listings only.");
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
