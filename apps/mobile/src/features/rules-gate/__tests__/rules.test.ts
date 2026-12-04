// @vitest-environment node
/**
 * The sheet says only what docs/legal/04-community-rules.md says, and the phone's memory of a yes
 * is per account and per rules version.
 */
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { memoryKv } from "@/src/shell/kv.web";
import { allRulePieces, itemText, readAccepted, RULES_ITEMS, RULES_VERSION, rulesKey, writeAccepted } from "../rules";

const doc = readFileSync(fileURLToPath(new URL("../../../../../../docs/legal/04-community-rules.md", import.meta.url)), "utf8");
// The document marks some words in bold; the sheet shows plain words.
const plainDoc = doc.replace(/\*\*/g, "");

describe("the sheet's words come from the community rules document", () => {
  it.each(allRulePieces())("is in the document, word for word: %s", (piece) => {
    expect(plainDoc).toContain(piece);
  });

  it("has no blank or link placeholder from the draft, and no markup", () => {
    for (const piece of allRulePieces()) expect(piece).not.toMatch(/[[\]*_`#]/);
  });

  it("lists every rule as one item and joins an item's parts with one space", () => {
    expect(RULES_ITEMS.length).toBeGreaterThan(5);
    expect(new Set(RULES_ITEMS.map((i) => i.id)).size).toBe(RULES_ITEMS.length);
    expect(itemText({ parts: ["A.", "B."] })).toBe("A. B.");
  });
});

describe("what the phone remembers", () => {
  it("keeps one yes per account", async () => {
    const kv = memoryKv();
    expect(await readAccepted(kv, "user-a")).toBe(false);
    expect(await writeAccepted(kv, "user-a")).toBe(true);
    expect(await readAccepted(kv, "user-a")).toBe(true);
    expect(await readAccepted(kv, "user-b")).toBe(false);
    expect(rulesKey("user-a")).not.toBe(rulesKey("user-b"));
  });

  it("a yes to another version of the rules does not count", async () => {
    const kv = memoryKv({ [rulesKey("user-a")]: String(RULES_VERSION - 1) });
    expect(await readAccepted(kv, "user-a")).toBe(false);
    await writeAccepted(kv, "user-a", RULES_VERSION);
    expect(await readAccepted(kv, "user-a")).toBe(true);
    expect(await readAccepted(kv, "user-a", RULES_VERSION + 1)).toBe(false);
  });

  it("a phone that cannot read or write says no, never yes", async () => {
    const broken = {
      get: async () => {
        throw new Error("keychain locked");
      },
      set: async () => {
        throw new Error("keychain locked");
      },
      remove: async () => undefined,
    };
    expect(await readAccepted(broken, "user-a")).toBe(false);
    expect(await writeAccepted(broken, "user-a")).toBe(false);
  });

  it("stores no name, phone number or message, only the version", async () => {
    const kv = memoryKv();
    await writeAccepted(kv, "user-a");
    expect(Object.values(kv.data)).toEqual([String(RULES_VERSION)]);
  });
});
