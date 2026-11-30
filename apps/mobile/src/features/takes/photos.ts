/** Where the photos live (Supabase Storage, bucket `takes`); null until the app has a public base. */
export function photoUrl(path: string, base: string | undefined = process.env.EXPO_PUBLIC_TAKES_PHOTO_BASE): string | null {
  if (/^(file|blob|data|https?):/.test(path)) return path;
  return base ? `${base.replace(/\/$/, "")}/${path}` : null;
}
