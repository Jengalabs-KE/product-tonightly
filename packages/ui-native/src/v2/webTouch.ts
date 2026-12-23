/**
 * Browser build only: spread into a gesture's config so a finger that starts on the part can still scroll the page up
 * and down. `touchAction` on the detector alone is not enough, because a gesture's own config wipes it. The library's
 * types leave the option out, hence `object`. The phone apps ignore it.
 */
export const SCROLLS_PAGE: object = { touchAction: "pan-y" };
