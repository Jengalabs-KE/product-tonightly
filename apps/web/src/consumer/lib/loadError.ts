// The words of an error on a page that finds things to do: what did not load, then what is safe (design fix spec rule 8).
// Reading a page changes nothing that is saved, so the second line is true whatever went wrong.
export const loadErrorWords = (what: string): { title: string; body: string } => ({
  title: `We couldn't load ${what}`,
  body: "Your plans and saved places are safe.",
});

/** The page's name in that sentence, from its address. */
export function pageName(path: string): string {
  if (path === "/") return "Today";
  if (path.startsWith("/places/")) return "this place";
  if (path.startsWith("/events/")) return "this event";
  if (path === "/events") return "the events";
  if (path === "/explore") return "Explore";
  if (path === "/search") return "your search";
  if (path === "/map") return "the map";
  return "this page";
}
