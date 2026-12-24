/** Where the photos live (Supabase Storage, bucket `takes`); null until the app has a public base. */
export function photoUrl(path: string, base: string | undefined = process.env.EXPO_PUBLIC_TAKES_PHOTO_BASE): string | null {
  if (/^(file|blob|data|https?):/.test(path)) return path;
  return base ? `${base.replace(/\/$/, "")}/${path}` : null;
}

/**
 * What to show for a stored photo: the API's short-lived signed link (the bucket is private), else
 * the public base address when one is set, else null (nothing to draw).
 */
export function photoSrc(p: { path?: string; url?: string | null }, base: string | undefined = process.env.EXPO_PUBLIC_TAKES_PHOTO_BASE): string | null {
  return p.url ?? (p.path ? photoUrl(p.path, base) : null);
}
