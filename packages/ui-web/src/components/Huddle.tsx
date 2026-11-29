import { useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from "react";
import { cx } from "../lib/util";
import type { ArtKind } from "../art/svg";
import { Illustration } from "./Art";
import { Icon, type IconName } from "./Icon";
import { Text } from "./Text";

export type Vote = "in" | "maybe" | "pass";

const OPTIONS: Array<{ v: Vote; label: string; icon: IconName }> = [
  { v: "in", label: "In", icon: "heart" },
  { v: "maybe", label: "Maybe", icon: "hand-palm" },
  { v: "pass", label: "Pass", icon: "x" },
];

/** In (Flare, heart), Maybe (Glow, palm), Pass (ink). A radio group: arrow keys move, Space picks. */
export function HuddleVote({ value, onChange, placeName }: { value: Vote | null; onChange?: (v: Vote) => void; placeName: string }) {
  const refs = useRef<Array<HTMLButtonElement | null>>([]);
  const current = value ? OPTIONS.findIndex((o) => o.v === value) : 0;
  const onKeyDown = (e: KeyboardEvent) => {
    const step = e.key === "ArrowRight" || e.key === "ArrowDown" ? 1 : e.key === "ArrowLeft" || e.key === "ArrowUp" ? -1 : 0;
    if (!step) return;
    e.preventDefault();
    // From no vote, the first arrow picks the focused option's neighbour in that direction, starting from In.
    const to = value === null ? (step > 0 ? 0 : OPTIONS.length - 1) : (current + step + OPTIONS.length) % OPTIONS.length;
    onChange?.(OPTIONS[to]!.v);
    refs.current[to]?.focus();
  };
  return (
    <div className="tn-hud" role="radiogroup" aria-label={`Your vote for ${placeName}`} onKeyDown={onKeyDown}>
      {OPTIONS.map((o, i) => {
        const on = value === o.v;
        return (
          <button key={o.v} ref={(el) => { refs.current[i] = el; }} type="button" role="radio" aria-checked={on}
            tabIndex={i === current ? 0 : -1} className={cx("tn-hud-opt", `tn-hud-${o.v}`)} onClick={() => onChange?.(o.v)}>
            <Icon name={o.icon} weight={on && o.v === "in" ? "fill" : "regular"} size={18} />
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

/** Pass / Maybe / In round buttons under the swipe card; In is the largest. */
export function RoundVoteButtons({ onVote, placeName }: { onVote?: (v: Vote) => void; placeName: string }) {
  return (
    <div className="tn-col" style={{ alignItems: "center", gap: 8 }}>
      <div className="tn-row" style={{ gap: 22 }}>
        <button type="button" className="tn-round" aria-label={`Pass on ${placeName}`} onClick={() => onVote?.("pass")}><Icon name="x" weight="bold" size={28} /></button>
        <button type="button" className="tn-round tn-round-maybe" aria-label={`Maybe ${placeName}`} onClick={() => onVote?.("maybe")}><Icon name="hand-palm" weight="bold" size={24} /></button>
        <button type="button" className="tn-round tn-round-in" aria-label={`In for ${placeName}`} onClick={() => onVote?.("in")}><Icon name="heart" weight="fill" size={34} /></button>
      </div>
      <div className="tn-round-labels tn-t-caption tn-c-muted" aria-hidden><span>Pass</span><span>Maybe</span><span>In</span></div>
    </div>
  );
}

export type Reason = { icon: IconName; text: string; tone?: "success" | "primary" | "warning" };

export type SwipeCardProps = {
  name: string;
  meta: string;
  rating?: number;
  art: ArtKind;
  artVariant?: number;
  badge?: ReactNode;
  /** Why it fits the crew. */
  reasons: Reason[];
  /** Called when the card is swiped past 30% or a vote key is pressed. */
  onVote?: (v: Vote) => void;
  /** Force the IN / PASS stamp (gallery). */
  stamp?: "in" | "pass" | null;
};

/** The top card of the Huddle swipe stack. Drag left to pass, right for in; arrow keys do the same. */
export function SwipeCard({ name, meta, rating, art, artVariant, badge, reasons, onVote, stamp }: SwipeCardProps) {
  const [dx, setDx] = useState(0);
  const start = useRef<number | null>(null);
  const width = useRef(320);
  const shown = stamp ?? (dx > width.current * 0.3 ? "in" : dx < -width.current * 0.3 ? "pass" : null);
  const end = () => {
    if (start.current === null) return;
    start.current = null;
    if (Math.abs(dx) > width.current * 0.3) onVote?.(dx > 0 ? "in" : "pass");
    setDx(0);
  };
  const handlers = {
    onPointerDown: (e: PointerEvent<HTMLDivElement>) => {
      start.current = e.clientX;
      width.current = e.currentTarget.offsetWidth || 320;
      e.currentTarget.setPointerCapture?.(e.pointerId);
    },
    onPointerMove: (e: PointerEvent<HTMLDivElement>) => start.current !== null && setDx(e.clientX - start.current),
    onPointerUp: end,
    onPointerCancel: end,
    onKeyDown: (e: KeyboardEvent) => {
      const v: Vote | null = e.key === "ArrowRight" ? "in" : e.key === "ArrowLeft" ? "pass" : e.key === "ArrowUp" ? "maybe" : null;
      if (v) { e.preventDefault(); onVote?.(v); }
    },
  };
  return (
    <div className="tn-swipe">
      <div className="tn-card tn-swipe-ghost" style={{ transform: "rotate(-4deg)", opacity: 0.5 }} aria-hidden />
      <div className="tn-card tn-swipe-ghost" style={{ inset: "8px 8px auto", height: "96%", transform: "rotate(3deg)", opacity: 0.8 }} aria-hidden />
      <div className="tn-card tn-swipe-top tn-focus" tabIndex={0} role="group"
        aria-label={`${name}. ${meta}. Swipe or press right arrow for In, left for Pass, up for Maybe.`}
        style={{ transform: `translateX(${dx}px) rotate(${-1.5 + dx / 20}deg)`, transition: start.current === null ? "transform 240ms cubic-bezier(.2,0,0,1)" : "none" }}
        {...handlers}>
        <Illustration kind={art} variant={artVariant} style={{ height: "60%" }} topLeft={badge} />
        {shown ? (
          <div className={cx("tn-swipe-stamp", `tn-swipe-stamp-${shown}`)} aria-hidden>{shown === "in" ? "IN" : "PASS"}</div>
        ) : null}
        <div style={{ padding: "16px 18px" }}>
          <div className="tn-row" style={{ justifyContent: "space-between" }}>
            <Text variant="title-2" as="h3">{name}</Text>
            {rating !== undefined ? (
              <span className="tn-t-label tn-row" style={{ gap: 4 }}><Icon name="star" weight="fill" size={16} className="tn-c-glow" />{rating.toFixed(1)}<span className="tn-sr"> stars</span></span>
            ) : null}
          </div>
          <Text variant="caption" color="muted" as="p" style={{ marginTop: 2 }}>{meta}</Text>
          <ul className="tn-reasons" style={{ listStyle: "none", padding: 0 }} aria-label="Why it fits">
            {reasons.map((r) => (
              <li key={r.text} className="tn-reason">
                <Icon name={r.icon} weight="fill" size={16} className={r.tone === "primary" ? "tn-c-primary" : r.tone === "warning" ? "tn-c-warning" : "tn-c-success"} />
                {r.text}
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
}
