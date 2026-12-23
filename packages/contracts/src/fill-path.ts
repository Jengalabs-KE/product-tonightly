// Kept apart from routes.ts on purpose. A screen that has its own route table (self-booking) needs only
// this from the client side, and importing it from routes.ts put the whole shared table on that
// page's first screen (/plans/[planId]/booking went over its 300 KB limit).
/** Fills ":name" segments of a path. */
export function fillPath(path: string, params: Record<string, string> | undefined): string {
  return path.replace(/:([A-Za-z]+)/g, (_, k: string) => {
    const v = params?.[k];
    if (v === undefined) throw new Error(`missing path parameter ${k}`);
    return encodeURIComponent(v);
  });
}
