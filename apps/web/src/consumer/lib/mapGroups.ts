// Which dots on a map are drawn as one. Dots whose tap areas (44 wide) would touch become one circle with a number,
// so every mark on the map can be hit. Pure: screen points in, groups out.
export type Spot = { id: string; x: number; y: number };
export type Group = { ids: string[]; x: number; y: number };

/** The room a finger needs, and so the least distance between two marks. */
export const TAP = 44;

/** Joins the two nearest marks until none is closer than `reach`. The same points give the same groups, in the order given. */
export function groupSpots(spots: readonly Spot[], reach = TAP): Group[] {
  const groups: Group[] = spots.map((s) => ({ ids: [s.id], x: s.x, y: s.y }));
  for (;;) {
    let best: [number, number] | null = null;
    let near = reach * reach;
    for (let i = 0; i < groups.length; i++) {
      for (let j = i + 1; j < groups.length; j++) {
        const d = (groups[i]!.x - groups[j]!.x) ** 2 + (groups[i]!.y - groups[j]!.y) ** 2;
        if (d < near) { near = d; best = [i, j]; }
      }
    }
    if (!best) return groups;
    const [a, b] = [groups[best[0]]!, groups[best[1]]!];
    const n = a.ids.length + b.ids.length;
    groups[best[0]] = {
      ids: [...a.ids, ...b.ids],
      x: (a.x * a.ids.length + b.x * b.ids.length) / n,
      y: (a.y * a.ids.length + b.y * b.ids.length) / n,
    };
    groups.splice(best[1], 1);
  }
}

/**
 * True when zooming in can not part them: at the closest the map goes they are still one circle, so their names are shown
 * instead. `closest`: how many times wider the map is drawn there than where these points were taken.
 */
export const neverParts = (spots: readonly Spot[], closest: number): boolean =>
  groupSpots(spots.map((s) => ({ id: s.id, x: s.x * closest, y: s.y * closest }))).length === 1;
