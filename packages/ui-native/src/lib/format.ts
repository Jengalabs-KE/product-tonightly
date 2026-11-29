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

function hash(name: string): number {
  let h = 0x811c9dc5;
  for (const ch of name) {
    h ^= ch.codePointAt(0)!;
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  h ^= h >>> 15;
  h = Math.imul(h, 0x2c1b3c6d) >>> 0;
  h ^= h >>> 12;
  return h >>> 0;
}

/** The same name always gets the same colour. */
export function avatarColor(name: string): string {
  return AVATAR_COLORS[hash(name) % AVATAR_COLORS.length]!;
}

/** Colours for faces shown side by side: each keeps its own colour unless it matches its neighbour, then steps on. */
export function stackColors(people: Array<{ name: string; color?: string }>): string[] {
  const out: string[] = [];
  for (const p of people) {
    let c = p.color ?? avatarColor(p.name);
    if (!p.color && out.length && out[out.length - 1] === c) {
      const i = AVATAR_COLORS.indexOf(c as (typeof AVATAR_COLORS)[number]);
      c = AVATAR_COLORS[(i + 1) % AVATAR_COLORS.length]!;
    }
    out.push(c);
  }
  return out;
}
