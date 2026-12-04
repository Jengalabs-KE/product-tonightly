/**
 * The community rules gate: what the sheet says, and how the phone remembers a yes.
 *
 * Every line the sheet shows is cut word for word from docs/legal/04-community-rules.md. A test
 * (rules.test.ts) reads that document and fails if a line here is not in it, so the sheet can
 * never promise or forbid anything the rules do not. When the document changes, change the lines
 * here and raise RULES_VERSION: everyone is asked again.
 */
import type { Kv } from "@/src/shell/kv";

/** Matches "Version: CR-1" in the rules document. Raise it when the rules change. */
export const RULES_VERSION = 1;

export const RULES_TITLE = "Plansy community rules";
export const RULES_INTRO = "Plansy works because people share honest views about real nights out. These rules keep it useful and safe.";
export const RULES_LABEL = "Not allowed";

/**
 * One item per rule. Each part is a piece of the document, word for word (markdown bold marks
 * left out); a part may start mid-sentence, so it is never reworded to make it fit.
 */
export const RULES_ITEMS: readonly { id: string; parts: readonly string[] }[] = [
  { id: "paid", parts: ["Do not post reviews you were paid, given free things or pressured to write."] },
  { id: "hate", parts: ["No hate speech, threats, harassment or bullying."] },
  { id: "doxxing", parts: ["No doxxing:", "do not post anyone's phone number, home address, number plate, or a photo that shows a person's face without their agreement."] },
  { id: "sexual", parts: ["No sexual content.", "Anything involving a child is removed at once and reported to the authorities."] },
  { id: "violence", parts: ["No content that encourages violence, crime or drink-spiking."] },
  { id: "selling", parts: ["No selling drugs, weapons or fake tickets."] },
  { id: "touting", parts: ["No ticket touting above face value through Plansy."] },
  { id: "copying", parts: ["Do not copy other people's photos, posters or reviews."] },
  { id: "parties", parts: ["Private party addresses are for invited guests only. Do not share them."] },
  { id: "spam", parts: ["Do not add people to plans or crews to spam them."] },
];

export const RULES_CLOSING = "Serious or repeated breaks can lead to account suspension or closure.";

export const itemText = (item: { parts: readonly string[] }): string => item.parts.join(" ");

/** Everything the sheet says, in order; the test checks each piece against the document. */
export const allRulePieces = (): string[] => [RULES_TITLE, RULES_INTRO, ...RULES_ITEMS.flatMap((i) => [...i.parts]), RULES_CLOSING];

/** One answer per account, so a second person on the same phone is asked on their own. */
export const rulesKey = (userId: string): string => `tonightly.rules.accepted.${userId}`;

/** True only when this account said yes to this exact version. Any failure to read means "ask". */
export async function readAccepted(store: Kv, userId: string, version: number = RULES_VERSION): Promise<boolean> {
  try {
    return (await store.get(rulesKey(userId))) === String(version);
  } catch {
    return false;
  }
}

/** Keeps the yes on the phone. False when the phone could not keep it. */
export async function writeAccepted(store: Kv, userId: string, version: number = RULES_VERSION): Promise<boolean> {
  try {
    await store.set(rulesKey(userId), String(version));
    return true;
  } catch {
    return false;
  }
}
