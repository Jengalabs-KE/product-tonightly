// Plain formatting helpers shared by ui-web and ui-native (keep the two copies identical).

/** "3h 12m", "12m", "under a minute", or "closed". Rounds minutes down so it never overstates time left. */
export function formatCountdown(msLeft: number): string {
  if (msLeft <= 0) return "closed";
  const totalMin = Math.floor(msLeft / 60000);
  if (totalMin < 1) return "under a minute";
  const d = Math.floor(totalMin / 1440);
  const h = Math.floor((totalMin % 1440) / 60);
  const m = totalMin % 60;
  if (d > 0) return h ? `${d}d ${h}h` : `${d}d`;
  if (h > 0) return m ? `${h}h ${m}m` : `${h}h`;
  return `${m}m`;
}

/** Spoken form for screen readers: "3 hours 12 minutes left". */
export function spokenCountdown(msLeft: number): string {
  if (msLeft <= 0) return "Closed";
  const totalMin = Math.floor(msLeft / 60000);
  if (totalMin < 1) return "Less than a minute left";
  const d = Math.floor(totalMin / 1440);
  const h = Math.floor((totalMin % 1440) / 60);
  const m = totalMin % 60;
  const part = (n: number, w: string) => (n ? `${n} ${w}${n === 1 ? "" : "s"}` : "");
  return [part(d, "day"), part(h, "hour"), d ? "" : part(m, "minute")].filter(Boolean).join(" ") + " left";
}

/** Minutes after midnight to "7:30pm". Values past 24h wrap ("1:00am"). */
export function formatClock(minutes: number): string {
  const m = ((Math.round(minutes) % 1440) + 1440) % 1440;
  const h24 = Math.floor(m / 60);
  const mm = m % 60;
  const suffix = h24 < 12 ? "am" : "pm";
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${h12}:${String(mm).padStart(2, "0")}${suffix}`;
}

/** Initial for an avatar: first letter of the first word, upper case. */
export function initialOf(name: string): string {
  const first = name.trim().split(/\s+/)[0] ?? "";
  return (Array.from(first)[0] ?? "?").toUpperCase();
}

/** Avatar colours. White initials pass AA on each (checked in the contrast test). */
export const AVATAR_COLORS = ["#5B2EDB", "#C8245F", "#0E7A50", "#B2490F", "#4A2A90", "#A35400", "#2A2140"] as const;

/** The same name always gets the same colour. */
export function avatarColor(name: string): string {
  let h = 0;
  for (const ch of name) h = (h * 31 + ch.codePointAt(0)!) >>> 0;
  return AVATAR_COLORS[h % AVATAR_COLORS.length]!;
}
