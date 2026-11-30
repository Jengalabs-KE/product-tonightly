// Links that come from listing data (websites, ticket pages) are shown only if they are plain web
// addresses. Anything else (data:, intent:, javascript:, a bare "www.x.com") is dropped.
export function safeHttpUrl(raw: string | null | undefined): string | null {
  if (!raw) return null;
  try {
    const u = new URL(raw.trim());
    return u.protocol === "https:" || u.protocol === "http:" ? u.toString() : null;
  } catch {
    return null;
  }
}
