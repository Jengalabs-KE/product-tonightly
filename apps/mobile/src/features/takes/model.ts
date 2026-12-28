/**
 * The Take composer's state and rules, without any screen (docs/product/06, B30's contract):
 * overall 1 to 5 in half steps, criteria by venue type (optional), tags (shared list, plus up to 5
 * typed ones), up to 2,000 characters, up to 6 photos, a voice draft, a safety-report mark.
 */
import { VIBE_TAGS } from "@tonightly/contracts";
import { photoSrc } from "./photos";
import type { CreateTakeBody, CriterionKey, Take, TakeDraft, UpdateTakeBody } from "../me/data/types";

export const MAX_TEXT = 2000;
export const MAX_TAGS = 15;
export const MAX_CUSTOM_TAGS = 5;
export const MAX_PHOTOS = 6;
export const MAX_VOICE_SECONDS = 60;
/** T31: a Take tags up to 3 dishes or drinks, each up to 60 characters (the API's limits). */
export const MAX_DISHES = 3;
export const MAX_DISH_CHARS = 60;

export type Photo = { localUri: string; path: string | null; state: "uploading" | "ready" | "failed" };

export interface TakeDraftState {
  overall: number | null;
  criteria: Partial<Record<CriterionKey, number>>;
  tags: string[];
  customTags: string[];
  /** T31: dishes or drinks this Take is about ("Mbuzi choma"). They count towards the place's "Popular here". */
  dishes: string[];
  text: string;
  photos: Photo[];
  isSafetyReport: boolean;
  /**
   * ps204: "I may share these photos, and the people who can be recognised in them agreed."
   * Off by default. Only then can the photos show on the place page, credited "From a Take".
   */
  photoConsent: boolean;
  /** The voice draft this Take came from (deleted with its audio on post). */
  voice: TakeDraft | null;
  language: string | null;
}

export const EMPTY: TakeDraftState = { overall: null, criteria: {}, tags: [], customTags: [], dishes: [], text: "", photos: [], isSafetyReport: false, photoConsent: false, voice: null, language: null };

/** What the overall stars say, in the brand voice. */
export function overallLabel(v: number | null): string {
  if (v === null) return "Tap the stars";
  const words: Record<string, string> = {
    "1": "Not for me", "1.5": "Not great", "2": "Meh", "2.5": "It was fine", "3": "Okay", "3.5": "Good", "4": "Really good", "4.5": "Loved it", "5": "Unreal",
  };
  return words[String(v)] ?? "";
}

/** Clamp to 1..5 and round to the nearest half step. */
export function halfStep(v: number): number {
  return Math.min(5, Math.max(1, Math.round(v * 2) / 2));
}

/** Tap on a star: the left half gives n - 0.5, the right half n. */
export function starTap(star: number, leftHalf: boolean): number {
  return halfStep(leftHalf ? star - 0.5 : star);
}

/** The stars under a finger at `x` points along a row of stars `size` wide with `gap` between them. */
export function starAt(x: number, size: number, gap: number): number {
  const slot = size + gap;
  const star = Math.min(5, Math.max(1, Math.floor(x / slot) + 1));
  return starTap(star, x - (star - 1) * slot < size / 2);
}

/** Cleans a typed tag the way B30 does: trimmed, one space, at most 40 characters. */
export function cleanCustomTag(raw: string): string {
  return raw.replace(/\s+/g, " ").trim().slice(0, 40);
}

/** A typed dish: one space, trimmed, at most 60 characters. */
export function cleanDish(raw: string): string {
  return raw.replace(/\s+/g, " ").trim().slice(0, MAX_DISH_CHARS);
}

/** Tag or untag a dish. The same dish in other letters counts as the same one. */
export function toggleDish(list: string[], raw: string): string[] {
  const v = cleanDish(raw);
  if (!v) return list;
  const k = v.toLowerCase();
  if (list.some((x) => x.toLowerCase() === k)) return list.filter((x) => x.toLowerCase() !== k);
  return list.length >= MAX_DISHES ? list : [...list, v];
}

export function toggle<T>(list: T[], v: T, max: number): T[] {
  if (list.includes(v)) return list.filter((x) => x !== v);
  return list.length >= max ? list : [...list, v];
}

/** Why the Post button is off, or null when the Take can go. */
export function blocker(d: TakeDraftState): string | null {
  if (d.overall === null) return "Pick your stars first.";
  if (d.text.trim().length > MAX_TEXT) return `Keep it under ${MAX_TEXT.toLocaleString("en-KE")} characters.`;
  if (d.photos.some((p) => p.state === "uploading")) return "Wait for your photos to finish.";
  return null;
}

/** The body for POST /takes. Photos that failed to upload are left out (the screen says so). */
export function createBody(d: TakeDraftState, target: { kind: "place" | "event"; id: string }, planId?: string): CreateTakeBody {
  const text = d.text.trim();
  const photos = d.photos.filter((p) => p.state === "ready" && p.path).map((p) => ({ path: p.path! }));
  return {
    ...(target.kind === "place" ? { placeId: target.id } : { eventId: target.id }),
    overall: d.overall!,
    ...(Object.keys(d.criteria).length ? { criteria: d.criteria } : {}),
    ...(text ? { text } : {}),
    ...(d.language ? { language: d.language } : {}),
    ...(d.tags.length ? { tags: d.tags } : {}),
    ...(d.customTags.length ? { customTags: d.customTags } : {}),
    ...(d.dishes.length ? { dishes: d.dishes } : {}),
    ...(photos.length ? { photos } : {}),
    // Sent only when ticked and there is a photo to share; the server's default is off.
    ...(photos.length && d.photoConsent ? { photoConsent: true } : {}),
    ...(planId ? { planId } : {}),
    ...(d.isSafetyReport ? { isSafetyReport: true } : {}),
    ...(d.voice ? { draftId: d.voice.id } : {}),
  };
}

/**
 * ps204: adding a photo unticks the consent box, so the author ticks again with the new picture in
 * view. Removing a photo only does not untick.
 */
export function withAddedPhotos(d: TakeDraftState, added: Photo[]): TakeDraftState {
  if (!added.length) return d;
  return { ...d, photos: [...d.photos, ...added], photoConsent: false };
}

/**
 * pxbill: a refused post names each cleared photo by its place in what was sent (`body.photos.1.path`). This
 * marks those on the form by path, as photos that can't be posted: the form may show others that were not sent.
 */
export function markCleared(d: TakeDraftState, sent: readonly { path: string }[] | undefined, issues: readonly { path: string }[] | undefined): TakeDraftState {
  const gone = new Set((issues ?? []).flatMap((i) => sent?.[Number(/^body\.photos\.(\d+)\.path$/.exec(i.path)?.[1])]?.path ?? []));
  return gone.size ? { ...d, photos: d.photos.map((p) => (p.path && gone.has(p.path) ? { ...p, state: "failed" as const } : p)) } : d;
}

/** A draft filled from a Take, to edit it. */
export function fromTake(t: Take): TakeDraftState {
  return {
    overall: t.overall,
    criteria: t.criteria as Partial<Record<CriterionKey, number>>,
    tags: t.tags,
    customTags: t.customTags,
    dishes: t.dishes ?? [],
    text: t.text ?? "",
    // localUri is what the thumbnail shows: the signed link (or public address), or its path when none.
    photos: t.photos.map((p) => ({ localUri: photoSrc(p) ?? p.path ?? p.id, path: p.path ?? null, state: "ready" as const })),
    isSafetyReport: t.isSafetyReport,
    photoConsent: t.photoConsent ?? false,
    voice: null,
    language: t.language,
  };
}

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/** Only what changed, for PATCH /takes/:id. Null when nothing did. */
export function updateBody(d: TakeDraftState, t: Take): UpdateTakeBody | null {
  const out: UpdateTakeBody = {};
  if (d.overall !== null && d.overall !== t.overall) out.overall = d.overall;
  if (!same(d.criteria, t.criteria)) out.criteria = d.criteria;
  const text = d.text.trim();
  if (text !== (t.text ?? "")) out.text = text ? text : null;
  if (!same(d.tags, t.tags)) out.tags = d.tags;
  if (!same(d.customTags, t.customTags)) out.customTags = d.customTags;
  if (!same(d.dishes, t.dishes ?? [])) out.dishes = d.dishes;
  const paths = d.photos.filter((p) => p.state === "ready" && p.path).map((p) => p.path!);
  if (!same(paths, t.photos.map((p) => p.path))) out.photos = paths.map((path) => ({ path, dishTag: t.photos.find((p) => p.path === path)?.dishTag ?? undefined }));
  if (d.isSafetyReport !== t.isSafetyReport) out.isSafetyReport = d.isSafetyReport;
  // A new photo path: always send the tick as it stands (the server starts new photos off), so an
  // unticked box means none of the Take's photos stay on the place page.
  const addedPhoto = paths.some((p) => !t.photos.some((o) => o.path === p));
  if (addedPhoto) out.photoConsent = d.photoConsent;
  // Otherwise withdrawing is always sent; giving it only matters with a photo to share.
  else if (d.photoConsent !== (t.photoConsent ?? false) && (!d.photoConsent || paths.length > 0)) out.photoConsent = d.photoConsent;
  return Object.keys(out).length ? out : null;
}

/** The four vibe tags (pt26), in the order the composer and Explore show them. */
export const VIBE_SLUGS: readonly string[] = VIBE_TAGS.map((v) => v.slug);
const VIBE_LABEL = new Map<string, string>(VIBE_TAGS.map((v) => [v.slug, v.label]));

/** A tag's label: a vibe tag by its vibe name ("Date night"), any other by the shared list's label. */
export function tagLabelOf(slug: string, listLabel?: string): string {
  return VIBE_LABEL.get(slug) ?? listLabel ?? slug;
}

type Groups = ReadonlyArray<{ group: string; tags: ReadonlyArray<{ slug: string }> }>;
const QUICK_ORDER = ["taste", "vibe", "music", "company", "service", "price", "portion"];

/**
 * The composer's first row of tags: the four vibe tags first (pt26), then what is already picked,
 * then a few from the groups people use most for a night out (prototype: "Delicious, Great music,
 * Big groups, Slow service, Pricey"), 8 offers in all. A vibe tag shows only when the shared list
 * has it, so a Take never sends a tag the server would refuse.
 */
export function quickTagSlugs(groups: Groups, picked: readonly string[]): string[] {
  const shared = new Set(groups.flatMap((g) => g.tags.map((t) => t.slug)));
  const vibes = VIBE_SLUGS.filter((s) => shared.has(s));
  const others = [...groups]
    .filter((g) => QUICK_ORDER.includes(g.group))
    .sort((a, b) => QUICK_ORDER.indexOf(a.group) - QUICK_ORDER.indexOf(b.group))
    .flatMap((g) => g.tags.filter((t) => !vibes.includes(t.slug)).slice(0, g.group === "taste" || g.group === "vibe" ? 2 : 1))
    .map((t) => t.slug)
    .slice(0, Math.max(0, 8 - vibes.length));
  // Vibes keep their place whether picked or not, so the row does not jump as they are tapped.
  return [...new Set([...vibes, ...picked, ...others])];
}

/**
 * Tilly's suggestions from a voice draft: offered, never applied on their own (docs/product/06
 * principle 3: the opinion and the stars are yours). Returns only what differs from the draft.
 */
export function suggestionsFrom(d: TakeDraftState): { overall: number | null; tags: string[] } {
  const s = d.voice?.suggested;
  if (!s) return { overall: null, tags: [] };
  return {
    overall: s.overall !== null && halfStep(s.overall) !== d.overall ? halfStep(s.overall) : null,
    tags: s.tags.filter((t) => !d.tags.includes(t)).slice(0, 5),
  };
}

// Who sees a Take follows the person's own setting. The web says the same words
// (apps/web/app/(consumer)/takes/_lib/compose.ts): change both together.
export type Audience = "everyone" | "friends" | "only_me";

/** Before posting. `null`: the setting has not been read, so only the default is named. */
export function whoSeesLine(a: Audience | null, kind: "place" | "event"): string {
  const stars = kind === "place" ? " Its stars still count in the place's rating, without your name." : "";
  if (a === "friends") return `Only friends can see this Take, with your name and photos: people you follow who follow you back.${stars}`;
  if (a === "only_me") return `Only you can see this Take, photos included.${stars}`;
  return `${a ? "Anyone" : "Unless you changed it, anyone"} can see this Take, with your name and photos.`;
}

/** After posting. `held`: our automatic check hid it until a person looks. */
export function postedLine(a: Audience | null, held: boolean): string {
  if (held) return "Your Take is saved. Our team checks it first. Only you see it until then.";
  if (a === "friends") return "Your Take is up. Only friends can see it.";
  if (a === "only_me") return "Your Take is saved. Only you can see it.";
  return `Your Take is up. ${a ? "Anyone" : "Unless you changed it, anyone"} can see it.`;
}
