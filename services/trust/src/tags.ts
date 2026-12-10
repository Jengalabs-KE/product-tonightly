import { hasAbusiveText } from "./abuse";
import { findEmails } from "./text";

/**
 * Custom tags (feature G3; docs/product/06, Tags): anyone may type their own; a new tag joins the
 * shared list after 10 different people use it and a moderator says yes.
 */
export interface CustomTag {
  slug: string;
  label: string;
}

export type TagProblem = "too_short" | "too_long" | "bad_characters" | "contact_details" | "not_allowed";

/** Cleans a typed tag. Returns the tag, or why it cannot be used. */
export function normaliseCustomTag(input: string): CustomTag | { problem: TagProblem } {
  const label = input.normalize("NFKC").replace(/\s+/g, " ").trim();
  if (label.length < 2) return { problem: "too_short" };
  if (label.length > 30) return { problem: "too_long" };
  if (!/^[\p{L}\p{N} &'’-]+$/u.test(label)) return { problem: "bad_characters" };
  // A tag is never a phone number, a handle or an address: runs of digits are refused.
  if (/\d{4,}/.test(label.replace(/[\s-]/g, "")) || findEmails(label).length) return { problem: "contact_details" };
  // Abusive and sexual words: refused outright (the words are never echoed back).
  if (hasAbusiveText(label)) return { problem: "not_allowed" };
  const slug = label
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/['’]/g, "")
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  if (slug.length < 2) return { problem: "bad_characters" };
  return { slug: slug.slice(0, 40).replace(/-+$/, ""), label: label.charAt(0).toUpperCase() + label.slice(1) };
}

export function isCustomTag(v: CustomTag | { problem: TagProblem }): v is CustomTag {
  return "slug" in v;
}
