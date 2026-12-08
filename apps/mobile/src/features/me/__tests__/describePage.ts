/**
 * Reading a page the way a person (or a screen reader) meets it, for the light and dark snapshots (plskin-b2).
 * One line per element that says something: its role, test ID, spoken name, text and the colours it paints with.
 * Light and dark differ in the colour part; the words do not.
 */
const UUID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/g;
// "5 min ago", "2h ago", "Yesterday", "3 days ago", "Just now", "3 Dec": the fixtures are relative to the clock.
const WHEN = /\b(\d+ min ago|\d+h ago|Yesterday|\d+ days ago|Just now|Joined [A-Z][a-z]{2} \d{4}|\d{1,2} [A-Z][a-z]{2}\b)/g;

export function describePage(root: HTMLElement): string {
  const out: string[] = [];
  const walk = (el: Element, depth: number) => {
    const html = el as HTMLElement;
    const own = Array.from(el.childNodes).filter((n) => n.nodeType === 3).map((n) => n.textContent?.trim()).filter(Boolean).join(" ");
    const bits = [
      el.getAttribute("role") ? `role=${el.getAttribute("role")}` : "",
      el.getAttribute("data-testid") ? `id=${el.getAttribute("data-testid")}` : "",
      el.getAttribute("aria-label") ? `name="${el.getAttribute("aria-label")}"` : "",
      el.getAttribute("aria-selected") ? `selected=${el.getAttribute("aria-selected")}` : "",
      el.getAttribute("aria-checked") ? `checked=${el.getAttribute("aria-checked")}` : "",
      html.style?.backgroundColor ? `bg=${html.style.backgroundColor.replace(/\s+/g, "")}` : "",
      html.style?.color ? `ink=${html.style.color.replace(/\s+/g, "")}` : "",
      own ? `"${own}"` : "",
    ].filter(Boolean);
    const spoken = bits.length > 0;
    if (spoken) out.push(`${"  ".repeat(Math.min(depth, 12))}${bits.join(" ")}`.replace(UUID, "<id>").replace(WHEN, "<when>"));
    for (const child of Array.from(el.children)) walk(child, spoken ? depth + 1 : depth);
  };
  walk(root, 0);
  return out.join("\n");
}

/** The words of a page with the colour parts taken off: the same in light and dark. */
export const words = (page: string) => page.split("\n").map((l) => l.replace(/ (bg|ink)=[^ ]+/g, ""));
