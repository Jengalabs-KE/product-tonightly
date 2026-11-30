/**
 * Which files on the phone the app may delete (pure, so node tests can check it). See media.ts.
 */

/** True when `uri` is inside `cache` (the app's cache folder), whatever form the phone gives it in. */
export function inCache(uri: string, cache: string | null | undefined): boolean {
  if (!cache || !uri) return false;
  const plain = (u: string) => {
    let p = u.replace(/^file:\/\//, "");
    try {
      p = decodeURI(p);
    } catch {
      // Keep it as given.
    }
    return p.replace(/^\/private\//, "/");
  };
  const dir = plain(cache).replace(/\/?$/, "/");
  const path = plain(uri);
  return path.startsWith(dir) && !path.slice(dir.length).split("/").includes("..");
}
