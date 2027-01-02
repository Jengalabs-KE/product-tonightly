import { formatTime } from "./format.ts";

type Row = Record<string, unknown>;
const sourceKey = (v: Row) => ((Array.isArray(v.sources) ? v.sources[0] : v.sources) as { key?: unknown } | null | undefined)?.key;

/**
 * pxl6r: may the address be shown, and who says so? The same rule as private.place_website_shown: the venue or staff typed
 * it, or somebody opened it and marked it. `values` are the place's website values, `check` is its mark.
 */
export function websiteWord(
  website: unknown, values: readonly Row[], check: Row | null | undefined, who: (id: unknown) => string,
): { state: "none" | "typed" | "checked" | "not checked"; words: string } {
  if (typeof website !== "string" || !website) return { state: "none", words: "No web address." };
  const typed = values.find((v) => v.is_current && v.value === website && ["venue", "staff"].includes(String(sourceKey(v))));
  if (typed) return { state: "typed", words: sourceKey(typed) === "venue" ? "The venue gave it. It is shown." : "Staff typed it. It is shown." };
  if (check && check.url === website) {
    const by = check.checked_by_kind === "program" ? "a program" : who(check.checked_by);
    return { state: "checked", words: `Checked by ${by}, ${formatTime(check.checked_at as string)}: ${String(check.how ?? "")}. It is shown.` };
  }
  return { state: "not checked", words: "Nobody has opened it and found it to be this place's own. It is shown nowhere." };
}

const RULE_WORDS: Record<string, string> = {
  historic_site: "one source calls it a historic site and nothing else says so",
  home_name: "its name says homes or an estate",
  school_name: "its name says a school",
};

/** Why the reader's rule hid a place, in words; null when it did not. The same test as private.place_rule_hidden. */
export function hiddenByRule(hide: Row | null | undefined, category: unknown): string | null {
  if (!hide || hide.state !== "hidden" || category !== "other") return null;
  const why = RULE_WORDS[String(hide.rule)] ?? "a rule says so";
  return hide.word ? `${why} (“${String(hide.word)}”)` : why;
}
