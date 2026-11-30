import type { FeedItem } from "./types.js";

/**
 * Mix rules (docs/product/05), applied page by page to candidates the database has already scored.
 * Each page of `page` cards respects every maximum, and meets every minimum the candidates allow:
 *
 * - For You: at least 2 new-to-you places, at most 2 events, at most 1 list, at least 1 new place
 *   (exploration slot), at least 1 card from outside the person's top 3 categories, and categories
 *   in proportion to the person's interest weights.
 * - Friends: one author fills at most 3 of every 10 cards.
 * - Nearby: at least 1 new place in every 10 (exploration slot).
 * - This weekend: categories in proportion to interest weights, at least 1 from outside the top 3.
 *
 * Within those rules the higher score always goes first. Deterministic: ties break on ID.
 */
export interface MixRules {
  page: number;
  minNewToYou?: number;
  maxEvents?: number;
  maxLists?: number;
  minNewPlaces?: number;
  minOutsideTop3?: number;
  maxPerAuthor?: number;
  /** Spread categories by the weights carried in `mix.cat_weight`. */
  proportional?: boolean;
}

type Need = "newToYou" | "newPlace" | "outside";

const has: Record<Need, (i: FeedItem) => boolean> = {
  newToYou: (i) => i.kind === "place" && i.mix.new_to_viewer === true,
  newPlace: (i) => i.kind === "place" && i.mix.new_place === true,
  outside: (i) => i.mix.outside_top3 === true,
};

function byScore(a: FeedItem, b: FeedItem): number {
  return b.score - a.score || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
}

/** Order candidates into pages under the rules, page after page. Flat form of `applyMixPages`. */
export function applyMix(candidates: FeedItem[], rules: MixRules, maxPages = 50): FeedItem[] {
  return applyMixPages(candidates, rules, maxPages).flat();
}

/**
 * Order candidates into pages under the rules. A page is shorter than `page` only when what is
 * left would break a maximum (one friend's fifth Take waits for the next page).
 */
export function applyMixPages(candidates: FeedItem[], rules: MixRules, maxPages = 50): FeedItem[][] {
  const pool = [...candidates].sort(byScore);
  const out: FeedItem[][] = [];
  const size = Math.max(1, Math.floor(rules.page));
  const weights = new Map<string, number>();
  if (rules.proportional) {
    for (const i of pool) {
      const w = Number((i.mix as Record<string, unknown>).cat_weight ?? 0);
      const cat = i.mix.category ?? "other";
      if (w > 0) weights.set(cat, Math.max(weights.get(cat) ?? 0, w));
    }
  }
  const totalW = [...weights.values()].reduce((s, w) => s + w, 0);

  for (let p = 0; p < maxPages && pool.length > 0; p++) {
    const page: FeedItem[] = [];
    const count = { event: 0, list: 0 };
    const authors = new Map<string, number>();
    const cats = new Map<string, number>();
    const needs: Record<Need, number> = {
      newToYou: rules.minNewToYou ?? 0,
      newPlace: rules.minNewPlaces ?? 0,
      outside: rules.minOutsideTop3 ?? 0,
    };
    // A minimum nobody left in the pool can meet is dropped for this page.
    for (const n of Object.keys(needs) as Need[]) if (!pool.some(has[n])) needs[n] = 0;

    while (page.length < size) {
      const slotsLeft = size - page.length;
      const allowed = pool.filter((i) => {
        if (i.kind === "event" && rules.maxEvents !== undefined && count.event >= rules.maxEvents) return false;
        if (i.kind === "list" && rules.maxLists !== undefined && count.list >= rules.maxLists) return false;
        const a = i.mix.author;
        if (a && rules.maxPerAuthor !== undefined && (authors.get(a) ?? 0) >= rules.maxPerAuthor) return false;
        return true;
      });
      if (allowed.length === 0) break;
      const unmet = (Object.keys(needs) as Need[]).filter((n) => needs[n] > 0);
      const unmetTotal = unmet.reduce((s, n) => s + needs[n], 0);
      const adjusted = (i: FeedItem): number => {
        if (!rules.proportional || totalW === 0) return i.score;
        const cat = i.mix.category ?? "other";
        const target = (size * (weights.get(cat) ?? 0)) / totalW;
        const have = cats.get(cat) ?? 0;
        // Under its share: a small lift; over it: a small push down. Never more than 0.15.
        return i.score + Math.max(-0.15, Math.min(0.15, 0.15 * (target - have) / Math.max(1, target)));
      };
      const ranked = [...allowed].sort((a, b) => adjusted(b) - adjusted(a) || byScore(a, b));
      let pick: FeedItem | undefined;
      if (unmetTotal >= slotsLeft) {
        // Every remaining slot is needed for a minimum: take the best card that meets one.
        pick = ranked.find((i) => unmet.some((n) => has[n](i)));
      }
      pick ??= ranked[0];
      if (!pick) break;
      page.push(pick);
      pool.splice(pool.indexOf(pick), 1);
      if (pick.kind === "event") count.event++;
      if (pick.kind === "list") count.list++;
      if (pick.mix.author) authors.set(pick.mix.author, (authors.get(pick.mix.author) ?? 0) + 1);
      const cat = pick.mix.category ?? "other";
      cats.set(cat, (cats.get(cat) ?? 0) + 1);
      for (const n of unmet) if (has[n](pick)) needs[n] = Math.max(0, needs[n] - 1);
      for (const n of Object.keys(needs) as Need[]) if (needs[n] > 0 && !pool.some(has[n])) needs[n] = 0;
    }
    if (page.length === 0) break;
    // Within a page, show the best first.
    out.push(page.sort(byScore));
  }
  return out;
}

/** Sold-out events go last; everything else keeps its order (Events tonight, This weekend). */
export function soldOutLast(items: FeedItem[]): FeedItem[] {
  return [...items.filter((i) => !i.mix.sold_out), ...items.filter((i) => i.mix.sold_out)];
}

/** Check one page against the maximums (used by tests and by the API's own guard). */
export function pageBreaksMaximums(page: FeedItem[], rules: MixRules): string[] {
  const out: string[] = [];
  const events = page.filter((i) => i.kind === "event").length;
  const lists = page.filter((i) => i.kind === "list").length;
  if (rules.maxEvents !== undefined && events > rules.maxEvents) out.push(`events ${events} > ${rules.maxEvents}`);
  if (rules.maxLists !== undefined && lists > rules.maxLists) out.push(`lists ${lists} > ${rules.maxLists}`);
  if (rules.maxPerAuthor !== undefined) {
    const by = new Map<string, number>();
    for (const i of page) if (i.mix.author) by.set(i.mix.author, (by.get(i.mix.author) ?? 0) + 1);
    for (const [a, n] of by) if (n > rules.maxPerAuthor) out.push(`author ${a} ${n} > ${rules.maxPerAuthor}`);
  }
  return out;
}
