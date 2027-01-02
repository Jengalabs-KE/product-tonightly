/**
 * A place on a page where something else stood less than a second ago takes no press. This file is the sum: what stood
 * where, and which parts of what stands there now have to wait. `Steady.tsx` measures and draws.
 */
export type Rect = { x: number; y: number; w: number; h: number };
export type Stood = Rect & { /** The same thing keeps its name when it is drawn anew; one without a name is itself only. */ id: unknown; /** Turned off: it opens nothing anyway. */ off?: boolean; /** Above the page: it does not scroll with it. */ fixed?: boolean };
/** What stood at one time. `until`: the last moment it was so. */
export type Look = { boxes: Stood[]; until: number; /** It has been on the screen. */ seen?: boolean };

const same = (a: number, b: number) => Math.abs(a - b) <= 1;
const sameBox = (a: Stood, b: Stood) => a.id === b.id && same(a.x, b.x) && same(a.y, b.y) && same(a.w, b.w) && same(a.h, b.h);
export const sameLook = (a: Stood[], b: Stood[]) => a.length === b.length && a.every((x, i) => sameBox(x, b[i]!));

function both(a: Rect, b: Rect): Rect | null {
  const x = Math.max(a.x, b.x);
  const y = Math.max(a.y, b.y);
  const w = Math.min(a.x + a.w, b.x + b.w) - x;
  const h = Math.min(a.y + a.h, b.y + b.h) - y;
  return w > 0.5 && h > 0.5 ? { x, y, w, h } : null;
}
/** `a` without the part that is in `b`: none to four pieces. */
function without(a: Rect, b: Rect): Rect[] {
  const m = both(a, b);
  if (!m) return [a];
  return [
    { x: a.x, y: a.y, w: a.w, h: m.y - a.y },
    { x: a.x, y: m.y + m.h, w: a.w, h: a.y + a.h - m.y - m.h },
    { x: a.x, y: m.y, w: m.x - a.x, h: m.h },
    { x: m.x + m.w, y: m.y, w: a.x + a.w - m.x - m.w, h: m.h },
  ].filter((r) => r.w > 0.5 && r.h > 0.5);
}
const inside = (a: Rect, b: Rect) => a.x >= b.x - 0.5 && a.y >= b.y - 0.5 && a.x + a.w <= b.x + b.w + 0.5 && a.y + a.h <= b.y + b.h + 0.5;

/**
 * The parts of what stands here now that take no press: where something else stood in one of the looks, and it itself
 * did not. So what stands still is never held, and what moved answers where it stood already.
 */
export function waits(now: Stood[], before: Look[]): Rect[] {
  const out: Rect[] = [];
  for (const look of before) for (const t of now) {
    if (t.off || t.fixed) continue;
    const own = look.boxes.filter((b) => b.id === t.id);
    for (const o of look.boxes) {
      if (o.id === t.id) continue;
      const hit = both(t, o);
      if (!hit) continue;
      for (const r of own.reduce<Rect[]>((list, b) => list.flatMap((x) => without(x, b)), [hit])) if (!out.some((x) => inside(r, x))) out.push(r);
    }
  }
  return out;
}
