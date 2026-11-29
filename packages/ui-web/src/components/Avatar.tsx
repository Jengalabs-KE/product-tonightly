import { cx } from "../lib/util";
import { avatarColor, initialOf, stackColors } from "../lib/format";
import { Icon } from "./Icon";

export type Person = { name: string; color?: string; voted?: boolean; away?: boolean };

export type AvatarProps = {
  name: string;
  size?: number;
  color?: string;
  /** Small green tick: this person has voted. */
  voted?: boolean;
  /** Faded: not voted or not coming yet. */
  dim?: boolean;
  /** Hide from screen readers when a nearby label already names the person. */
  decorative?: boolean;
};

export function Avatar({ name, size = 32, color, voted, dim, decorative }: AvatarProps) {
  const label = `${name}${voted ? ", voted" : ""}`;
  return (
    <span
      className={cx("tn-av", dim && "tn-av-dim")}
      style={{ width: size, height: size, background: color ?? avatarColor(name), fontSize: Math.round(size * 0.42) }}
      {...(decorative ? { "aria-hidden": true } : { role: "img", "aria-label": label })}
    >
      {initialOf(name)}
      {voted ? (
        <span className="tn-av-st" aria-hidden><Icon name="check" weight="bold" size={9} /></span>
      ) : null}
    </span>
  );
}

/** Overlapping faces. Shows up to `max`, then "+N". The group is read as one sentence. */
export function AvatarStack({ people, size = 28, max = 5, label }: { people: Person[]; size?: number; max?: number; label?: string }) {
  const shown = people.slice(0, max);
  const colors = stackColors(shown);
  const more = people.length - shown.length;
  const names = people.map((p) => p.name);
  const spoken = label ?? (names.length <= 3 ? names.join(", ") : `${names.slice(0, 2).join(", ")} and ${names.length - 2} more`);
  return (
    <span className="tn-avs" role="img" aria-label={spoken}>
      {shown.map((p, i) => (
        <Avatar key={p.name} name={p.name} color={colors[i]} size={size} dim={p.away} decorative />
      ))}
      {more > 0 ? (
        <span className="tn-av tn-av-more" style={{ width: size, height: size, fontSize: Math.round(size * 0.38) }} aria-hidden>+{more}</span>
      ) : null}
    </span>
  );
}
