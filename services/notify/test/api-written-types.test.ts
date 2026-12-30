import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { isKnownType } from "../src/catalogue";
import { hasTemplate } from "../src/templates";

/**
 * Every notification type apps/api writes must be one notify knows. Otherwise notify marks the row
 * `failed` ("unknown type") and the person never hears it (item U2 of plan/G3-PARTS: the lock prompt).
 *
 * The scan reads the API's source for the places that write a `notifications` row: a direct
 * `insert into public.notifications`, `notifyMembers`, `notifyAll`, `notify` and `queueNotification`.
 */

const SRC = join(__dirname, "../../../apps/api/src");

function sourceFiles(dir: string): string[] {
  const out: string[] = [];
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) {
      if (name !== "test" && name !== "node_modules") out.push(...sourceFiles(p));
    } else if (name.endsWith(".ts") && !name.endsWith(".test.ts")) out.push(p);
  }
  return out;
}

const NAME = /["']([a-z]+(?:_[a-z]+)+)["']/g;
/** Words that sit in the same statements but are channels or states, not types. */
const NOT_TYPES = new Set(["in_app"]);

/** Every type name the API's source writes, with the files that write it. */
export function typesWrittenByApi(): Map<string, Set<string>> {
  const found = new Map<string, Set<string>>();
  const add = (type: string, file: string) => {
    if (NOT_TYPES.has(type)) return;
    (found.get(type) ?? found.set(type, new Set()).get(type)!).add(file.slice(SRC.length + 1));
  };
  for (const file of sourceFiles(SRC)) {
    const text = readFileSync(file, "utf8");
    // A direct insert: the type is a quoted name inside that statement (also in a `changed ? "a" : "b"`).
    for (const m of text.matchAll(/insert into public\.notifications[^`]*/g)) {
      for (const l of m[0].matchAll(NAME)) add(l[1]!, file);
    }
    // The helpers take the type as a quoted argument: `notifyAll(tx, ids, "type", { ... })`. Object
    // arguments are cut out first, so a payload value such as `what: ["plus_ones"]` is not read as a type.
    for (const m of text.matchAll(/\b(?:notifyMembers|notifyAll|notify)\(([^\n]*)/g)) {
      let args = m[1]!;
      for (let prev = ""; prev !== args; ) {
        prev = args;
        args = args.replace(/\{[^{}]*\}/g, "");
      }
      for (const l of args.matchAll(NAME)) add(l[1]!, file);
    }
    for (const m of text.matchAll(/queueNotification\([^\n]*?\btype:\s*["']([a-z_]+)["']/g)) add(m[1]!, file);
  }
  return found;
}

/**
 * Types the API writes that notify does not know yet. Each belongs to another module (B30
 * takes and moderation) and needs its own catalogue row and words; this part (plg3n1)
 * only covers the group loop. The list must only shrink: a new type that is not here fails the test.
 */
const OPEN_GAPS = new Set([
  "take_comment",
  "take_comment_reply",
  "take_reply",
  "moderation_notice",
]);

describe("every type the API writes is known to notify", () => {
  const written = typesWrittenByApi();

  it("the scan finds the group loop's two types and the older plan types (so it cannot pass by finding nothing)", () => {
    for (const t of ["plan_lock_prompt", "plan_place_changed", "plan_locked", "plan_invite", "plan_cancelled", "squareup_request", "review_nudge"]) {
      expect(written.has(t), t).toBe(true);
    }
  });

  it("the scan finds the two re-pick types (plg3s2b: the ask and its answer)", () => {
    for (const t of ["plan_repick_ask", "plan_repick_answer"]) expect(written.has(t), t).toBe(true);
  });

  it("the lock prompt, the place change and the two re-pick types are known, with words", () => {
    for (const t of ["plan_lock_prompt", "plan_place_changed", "plan_repick_ask", "plan_repick_answer"]) {
      expect(isKnownType(t), t).toBe(true);
      expect(hasTemplate(t), t).toBe(true);
    }
  });

  it("no type is written that notify does not know, apart from the listed gaps", () => {
    const unknown = [...written.keys()].filter((t) => !isKnownType(t) && !OPEN_GAPS.has(t)).sort();
    expect(unknown, `unknown to notify (add a catalogue row and words): ${unknown.join(", ")}`).toEqual([]);
  });

  it("every party notice the server writes is known, with words, and no party type may be a gap again", () => {
    const party = [...written.keys()].filter((t) => t.startsWith("party_")).sort();
    // The scan finds them all, so this cannot pass by finding nothing.
    expect(party).toEqual(["party_accepted", "party_cancelled", "party_declined", "party_join_request", "party_message", "party_reminder", "party_rsvp", "party_updated"]);
    for (const t of party) {
      expect(isKnownType(t), t).toBe(true);
      expect(hasTemplate(t), t).toBe(true);
    }
    expect([...OPEN_GAPS].filter((t) => t.startsWith("party_"))).toEqual([]);
  });

  it("a party type written anywhere in the parties module or by the database is known, however it is written", () => {
    const names = new Set<string>();
    for (const file of sourceFiles(join(SRC, "modules/parties"))) {
      for (const m of readFileSync(file, "utf8").matchAll(/["'](party_[a-z_]+)["']/g)) names.add(m[1]!);
    }
    const dir = join(__dirname, "../../../supabase/migrations");
    for (const f of readdirSync(dir)) {
      for (const m of readFileSync(join(dir, f), "utf8").matchAll(/insert into public\.notifications[^;]*/g)) {
        for (const n of m[0].matchAll(/'(party_[a-z_]+)'/g)) names.add(n[1]!);
      }
    }
    // Tables and fields, not notices.
    for (const t of ["party_details", "party_update", "party_rsvps"]) names.delete(t);
    expect(names.has("party_cancelled")).toBe(true);
    expect([...names].filter((t) => !isKnownType(t))).toEqual([]);
  });

  it("the listed gaps are still gaps (remove a type from the list when notify learns it)", () => {
    for (const t of OPEN_GAPS) {
      expect(isKnownType(t), `${t} is known now: take it off OPEN_GAPS`).toBe(false);
      expect(written.has(t), `${t} is no longer written by the API: take it off OPEN_GAPS`).toBe(true);
    }
  });
});
