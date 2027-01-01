import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from "react";
import { flushSync } from "react-dom";
import { canAnimate, prefersStill, Speed, SPRINGS, springPath } from "../lib/spring";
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

/** Past this share of the card's width it is a vote: exactly where the IN / PASS stamp comes up. */
const VOTE_AT = 0.3;
const tilt = (dx: number) => `translateX(${dx.toFixed(1)}px) rotate(${(-1.5 + dx / 20).toFixed(2)}deg)`;
const AT_REST = tilt(0);
const offsetOf = (el: HTMLElement) => {
  const t = getComputedStyle(el).transform;
  return t && t !== "none" ? new DOMMatrixReadOnly(t).m41 : 0;
};

/** The top card of the Huddle swipe stack. Drag left to pass, right for in; arrow keys do the same.
 *  It follows the finger, leaves or springs back at the finger's speed, and a new touch catches it (design/MOTION.md). */
export function SwipeCard({ name, meta, rating, art, artVariant, badge, reasons, onVote, stamp }: SwipeCardProps) {
  const card = useRef<HTMLDivElement>(null);
  const [side, setSide] = useState<"in" | "pass" | null>(null);
  const shown = stamp ?? side;
  const drag = useRef<{ id: number; start: number; from: number; dx: number; speed: Speed } | null>(null);
  const playing = useRef<Animation | null>(null);
  // The vote of a card on its way out. It is cast when the card has left, or sooner if anything else happens.
  const pending = useRef<(() => void) | null>(null);

  const sideOf = (el: HTMLElement, dx: number) => (Math.abs(dx) > (el.offsetWidth || 320) * VOTE_AT ? (dx > 0 ? "in" : "pass") : null);
  const stop = () => {
    playing.current?.cancel();
    playing.current = null;
  };
  const cast = () => {
    const vote = pending.current;
    pending.current = null;
    vote?.();
  };
  useEffect(() => {
    // A press anywhere else (a vote button, a tab) comes after this vote, not before it. A keyboard or a
    // screen reader presses with no pointerdown, so keys and clicks count too.
    const onAct = (e: Event) => {
      const at = e.target as Element;
      if (!pending.current || card.current?.contains(at)) return;
      // This card's own round button, while its place is still on the screen: the press is the vote for that place,
      // so the swipe's vote is dropped and the card comes back. From the start of the press, or the card could
      // leave before the click and the click would land on the next place.
      if (at.closest?.(".tn-round") && card.current?.parentElement?.parentElement?.contains(at)) {
        if (e instanceof KeyboardEvent && e.key !== "Enter" && e.key !== " ") return;
        pending.current = null;
        stop();
        card.current.style.transform = AT_REST;
        setSide(null);
        return;
      }
      cast();
    };
    // Phones often send no pagehide when the app is swiped away; this is the last thing they do send.
    const onHidden = () => {
      if (document.visibilityState === "hidden") cast();
    };
    const acts = ["pointerdown", "keydown", "click"];
    for (const a of acts) document.addEventListener(a, onAct, true);
    // A reload or a closed tab while the card is still leaving: the vote goes now.
    window.addEventListener("pagehide", cast);
    document.addEventListener("visibilitychange", onHidden);
    return () => {
      for (const a of acts) document.removeEventListener(a, onAct, true);
      window.removeEventListener("pagehide", cast);
      document.removeEventListener("visibilitychange", onHidden);
      cast();
    };
  }, []);

  const release = (el: HTMLElement, dx: number, v: number, voted: "in" | "pass" | null) => {
    const still = !canAnimate(el) || prefersStill();
    const home = () => {
      stop();
      el.style.transform = AT_REST;
      setSide(null);
    };
    if (!voted) {
      home();
      if (still) return;
      const path = springPath(dx, 0, v, SPRINGS.smooth);
      const back = el.animate(path.points.map((x) => ({ transform: tilt(x) })), { duration: path.duration });
      back.onfinish = stop;
      playing.current = back;
      return;
    }
    // The next card is drawn before this one comes back to the middle, so the old one is never seen there.
    pending.current = () => {
      flushSync(() => onVote?.(voted));
      home();
    };
    if (still) return cast();
    const path = springPath(dx, Math.sign(dx) * el.offsetWidth * 1.4, v, SPRINGS.smooth);
    const last = path.points.length - 1;
    const away = el.animate(path.points.map((x, i) => ({ transform: tilt(x), opacity: Math.min(1, 2 * (1 - i / last)) })), { duration: path.duration, fill: "forwards" });
    away.onfinish = cast;
    playing.current = away;
  };
  const end = (e: PointerEvent<HTMLDivElement>, letGo: boolean) => {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    drag.current = null;
    release(e.currentTarget, d.dx, d.speed.read(e.timeStamp), letGo ? sideOf(e.currentTarget, d.dx) : null);
  };
  const handlers = {
    onPointerDown: (e: PointerEvent<HTMLDivElement>) => {
      if (drag.current || e.button !== 0) return;
      const el = e.currentTarget;
      // Catches a card that is still moving, and takes back a vote that has not been cast.
      const from = playing.current ? offsetOf(el) : 0;
      pending.current = null;
      stop();
      el.style.transform = tilt(from);
      setSide(sideOf(el, from));
      el.setPointerCapture?.(e.pointerId);
      const speed = new Speed();
      speed.add(e.clientX, e.timeStamp);
      drag.current = { id: e.pointerId, start: e.clientX, from, dx: from, speed };
    },
    onPointerMove: (e: PointerEvent<HTMLDivElement>) => {
      const d = drag.current;
      if (!d || d.id !== e.pointerId) return;
      d.dx = d.from + e.clientX - d.start;
      d.speed.add(e.clientX, e.timeStamp);
      e.currentTarget.style.transform = tilt(d.dx);
      setSide(sideOf(e.currentTarget, d.dx));
    },
    onPointerUp: (e: PointerEvent<HTMLDivElement>) => end(e, true),
    // The browser took the touch (a page scroll): that is not a vote.
    onPointerCancel: (e: PointerEvent<HTMLDivElement>) => end(e, false),
    onKeyDown: (e: KeyboardEvent) => {
      const v: Vote | null = e.key === "ArrowRight" ? "in" : e.key === "ArrowLeft" ? "pass" : e.key === "ArrowUp" ? "maybe" : null;
      if (!v) return;
      e.preventDefault();
      // A key that is held down repeats itself: that is one vote, not one for every card that comes up.
      if (!e.repeat && !pending.current) onVote?.(v);
    },
  };
  return (
    <div className="tn-swipe">
      <div className="tn-card tn-swipe-ghost" style={{ transform: "rotate(-4deg)", opacity: 0.5 }} aria-hidden />
      <div className="tn-card tn-swipe-ghost" style={{ inset: "8px 8px auto", height: "96%", transform: "rotate(3deg)", opacity: 0.8 }} aria-hidden />
      <div ref={card} className="tn-card tn-swipe-top tn-focus" tabIndex={0} role="group"
        aria-label={`${name}. ${meta}. Swipe or press right arrow for In, left for Pass, up for Maybe.`}
        style={{ transform: AT_REST }}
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
