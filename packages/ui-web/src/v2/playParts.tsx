// Play and rewards for the web (decision 43): prototype v2's "Play and rewards" screens (streak, stamp-earned,
// challenges, crew-board, drop, reactions, feed-live, level) and the motions of motion.html, ported from
// design/prototype-v2/styles-game.css. Same parts and props as the native kit (onClick for onPress).
// Every colour is a token variable (v2.css, "play" block). Motion is CSS only and stops under
// prefers-reduced-motion or reduceMotion: every part reads correctly with it off.
import { useEffect, useState, type CSSProperties, type ReactNode } from "react";
import { Avatar, AvatarStack, Button, Icon, Photo, Skeleton, Tag, Text, type IconName } from "./base";
import { EmptyState, GroupedList } from "./structure";
import type { Person } from "./feed";
import {
  LEVELS, PLAY_COPY, REACTIONS, clamp01, confettiPieces, countdownText, levelProgress, motion, reactionLine, sortBoard,
  type BoardRow, type Challenge, type CrewStreak, type Drop, type FriendsOut, type LevelData, type Reaction, type ReactionKey,
  type StampEarnedData, type StampKind, type StreakWeek,
} from "./play";

const Busy = ({ label = "Loading", className, style, children }: { label?: string; className?: string; style?: CSSProperties; children: ReactNode }) => (
  <div role="progressbar" aria-label={label} aria-busy="true" className={["pl-busy", className].filter(Boolean).join(" ")} style={style}>{children}</div>
);
const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(" ");

/* ---------------- motion ---------------- */

/** prefers-reduced-motion; `override` forces it (stories, tests, an in-app switch). */
export function useReducedMotion(override?: boolean): boolean {
  const [system, setSystem] = useState(() => {
    try {
      return typeof window !== "undefined" && !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    } catch {
      return false;
    }
  });
  useEffect(() => {
    if (override !== undefined || typeof window === "undefined" || !window.matchMedia) return undefined;
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const on = (e: MediaQueryListEvent) => setSystem(e.matches);
    mq.addEventListener?.("change", on);
    return () => mq.removeEventListener?.("change", on);
  }, [override]);
  return override ?? system;
}

/**
 * Plays one of the 14 motions on its child when `trigger` changes (not on the first render). The key change
 * remounts the wrapper, which restarts its CSS animation; durations and easing come from the motion table.
 * Reduce Motion (the prop, or the browser setting in v2.css): a short fade instead.
 */
export function Pop({ motionId, trigger, reduceMotion, className, children }: { motionId: string; trigger: unknown; reduceMotion?: boolean; className?: string; children: ReactNode }) {
  const reduced = useReducedMotion(reduceMotion);
  const [first] = useState(() => trigger);
  const m = motion(motionId);
  const played = trigger !== first;
  const style = { "--pl-dur": `${reduced ? m.reduced.fadeMs : m.duration}ms` } as CSSProperties;
  return (
    <span key={String(trigger)} className={cx("pl-pop", played && (reduced ? "pl-fade" : m.pop ? "pl-bounce" : "pl-rise"), className)} style={style} data-motion={motionId}>
      {children}
    </span>
  );
}

/* ---------------- small parts ---------------- */

export type ProgressRingProps = { value: number; size?: number; stroke?: number; color?: string; track?: string; label: string; className?: string; children?: ReactNode };

/** Progress ring (XP, challenges, the level). `label` is spoken: "1 of 3 rooftops". */
export function ProgressRing({ value, size = 56, stroke = 6, color, track, label, className, children }: ProgressRingProps) {
  const r = (size - stroke) / 2;
  const len = 2 * Math.PI * r;
  const f = clamp01(value);
  return (
    <div role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(f * 100)} className={cx("pl-ring", className)} style={{ width: size, height: size }}>
      <svg viewBox={`0 0 ${size} ${size}`} width={size} height={size} aria-hidden>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" strokeWidth={stroke} style={{ stroke: track ?? "var(--fill-2)" }} />
        {f > 0 ? (
          <circle className="arc" cx={size / 2} cy={size / 2} r={r} fill="none" strokeWidth={stroke} strokeLinecap="round" style={{ stroke: color ?? "var(--primary)" }}
            strokeDasharray={len.toFixed(1)} strokeDashoffset={(len * (1 - f)).toFixed(1)} transform={`rotate(-90 ${size / 2} ${size / 2})`} />
        ) : null}
      </svg>
      <div className="in" aria-hidden>{children}</div>
    </div>
  );
}

/** The streak flame, the one warm icon in the app (warning-300 to error-300). Muted when paused or not started. */
export function Flame({ size = 20, muted, live }: { size?: number; muted?: boolean; live?: boolean }) {
  return <span className={cx("pl-flame", muted && "muted", live && "live")} style={{ fontSize: size }}><Icon name="fire" size={size} fill={!muted} /></span>;
}

export function XPChip({ children, glass }: { children: string; glass?: boolean }) {
  return <span className={cx("pl-xp", glass && "glass")} aria-label={children.replace(/^\+/, "plus ")}><Icon name="lightning" size={13} fill />{children}</span>;
}

/** A round Stamp: earned (prim), earned dark (ink) or still to earn (lock). */
export function StampBadge({ icon, size = 56, kind = "prim", label, shine }: { icon: IconName; size?: number; kind?: StampKind; label?: string; shine?: boolean }) {
  return (
    <span className={cx("pl-stamp", kind, shine && "shine")} style={{ width: size, height: size }} role={label ? "img" : undefined} aria-label={label} aria-hidden={label ? undefined : true}>
      <Icon name={icon} size={Math.round(size * 0.42)} fill />
    </span>
  );
}

/** A thin progress bar (challenges, streak steps). */
export function ProgressBar({ value, label }: { value: number; label?: string }) {
  const f = clamp01(value);
  return <div className="pl-bar" role="progressbar" aria-label={label ?? `${Math.round(f * 100)}%`} aria-valuenow={Math.round(f * 100)} aria-valuemin={0} aria-valuemax={100}><span style={{ width: `${Math.max(2, f * 100)}%` }} /></div>;
}

/** Weeks of a crew streak: flame for a week that counted, a dot for a missed week, a ring for this week. */
export function WeekDots({ weeks }: { weeks: StreakWeek[] }) {
  const counted = weeks.filter((w) => w.state === "done").length;
  return (
    <div className="pl-weeks" role="img" aria-label={`${counted} of the last ${weeks.length} weeks counted`} style={{ gridTemplateColumns: `repeat(${weeks.length}, 1fr)` }}>
      {weeks.map((w, i) => (
        <div key={`${w.label}-${i}`} className={cx("w", w.state)} aria-hidden>
          <span className="c">{w.state === "done" ? <Icon name="fire" size={16} fill /> : w.state === "now" ? <Icon name="hourglass-medium" size={15} /> : null}</span>
          <span className="l">{w.label}</span>
        </div>
      ))}
    </div>
  );
}

/** Brand-colour confetti, frozen mid-fall in shots, falling live. Twice only: "Everyone's in." and a new Stamp. Reduce Motion: none. */
export function Confetti({ count = 34, seed = 7, height = 330, reduceMotion }: { count?: number; seed?: number; height?: number; reduceMotion?: boolean }) {
  const reduced = useReducedMotion(reduceMotion);
  if (reduced) return null;
  return (
    <div className="pl-confetti" aria-hidden style={{ height }}>
      {confettiPieces(count, seed).map((p, i) => (
        <i key={i} className={`k${p.shape} c${p.colour}`} style={{ left: `${p.left}%`, top: `${p.top}%`, transform: `rotate(${p.rotate}deg)`, animationDelay: `${p.delay}ms` }} />
      ))}
    </div>
  );
}

/* ---------------- crew streak (streak) ---------------- */

export type StreakCardProps = { streak: CrewStreak | null; loading?: boolean; reduceMotion?: boolean; onPlan?: () => void };

export function StreakCard({ streak, loading, reduceMotion, onPlan }: StreakCardProps) {
  if (loading) {
    return <Busy label="Loading the streak" className="pl-hero"><Skeleton width={140} height={14} radius={7} /><Skeleton width={180} height={56} /><Skeleton height={44} /></Busy>;
  }
  if (!streak || streak.count === 0) {
    return <div className="pl-hero"><EmptyState compact icon="fire" title={streak ? `${streak.crew}: no streak yet` : "No streak yet"} body={PLAY_COPY.streakEmpty} action={onPlan ? "Start a plan" : undefined} onAction={onPlan} /></div>;
  }
  const paused = !!streak.paused;
  return (
    <div className="pl-hero" role="group" aria-label={`${streak.crew} streak: ${streak.count} ${streak.unit} in a row${paused ? ", paused" : ""}`}>
      <div className="pl-row top">
        <div>
          <Text variant="footnote" color="muted" as="div">{streak.crew} · {paused ? "paused" : "streak"}</Text>
          <div className="pl-row" style={{ marginTop: 6, gap: 8 }}>
            <Pop motionId="streak-grow" trigger={streak.count} reduceMotion={reduceMotion}><span className="t-display pl-big">{streak.count}</span></Pop>
            <span className="t-title-3" style={{ lineHeight: 1.1 }}>{streak.unit}<br />in a row</span>
          </div>
        </div>
        <div className={cx("pl-flame-wrap", paused && "muted")}><Flame size={64} muted={paused} live={!paused && !reduceMotion} /></div>
      </div>
      <div className="pl-row" style={{ marginTop: 12, gap: 8 }}>
        <AvatarStack people={streak.people} size={26} />
        <Text variant="footnote" color="2" className="grow">
          {paused ? `Paused by ${streak.paused!.by} till ${streak.paused!.until}` : `${streak.people.length} in the crew${streak.best ? ` · best streak ${streak.best.count} ${streak.unit} (${streak.best.when})` : ""}`}
        </Text>
      </div>
      <WeekDots weeks={streak.weeks} />
    </div>
  );
}

/* ---------------- Stamp earned (full-screen moment) ---------------- */

export type StampEarnedProps = {
  stamp: StampEarnedData | null;
  loading?: boolean;
  reduceMotion?: boolean;
  total?: { earned: number; of: number };
  onShare?: () => void;
  onSeeAll?: () => void;
};

function namesLine(people: Person[]): string {
  const n = people.map((p) => p.name);
  return n.length <= 2 ? n.join(" and ") : `${n.slice(0, -1).join(", ")} and ${n[n.length - 1]}`;
}

export function StampEarned({ stamp, loading, reduceMotion, total, onShare, onSeeAll }: StampEarnedProps) {
  const reduced = useReducedMotion(reduceMotion);
  if (loading) {
    return <Busy label="Loading your Stamp" className="pl-center" style={{ padding: "40px 0" }}><Skeleton width={132} height={132} radius={66} /><Skeleton width={200} height={28} radius={8} /><Skeleton width={260} height={14} radius={7} /></Busy>;
  }
  if (!stamp) return <EmptyState icon="seal-check" title="No new Stamps" body={PLAY_COPY.stampRule} action={onSeeAll ? "See your Stamps" : undefined} onAction={onSeeAll} />;
  return (
    <div className="pl-moment">
      <Confetti seed={11} reduceMotion={reduceMotion} />
      <div className="pl-center" style={{ paddingTop: 24 }}>
        <div className={cx("pl-stamp-stage", !reduced && "drop", reduced && "pl-fade")} style={{ "--pl-dur": `${reduced ? motion("stamp-earned").reduced.fadeMs : motion("stamp-earned").duration}ms` } as CSSProperties}>
          <span className="ring" aria-hidden />
          <StampBadge icon={stamp.icon} size={132} label={`${stamp.name} Stamp`} shine={!reduced} />
        </div>
        <div className="pl-row" style={{ gap: 6, marginTop: 18 }}><Tag kind="live" icon="seal-check">New Stamp</Tag><XPChip>{stamp.xp}</XPChip></div>
        <Text variant="display" as="h2" style={{ marginTop: 8 }}>{stamp.name}</Text>
        <Text variant="body" color="2" as="p" style={{ marginTop: 4, maxWidth: 300 }}>{stamp.detail}</Text>
      </div>
      {stamp.places.length ? (
        <ul className="pl-trio" aria-label="Places that earned it">
          {stamp.places.map((p) => (
            <li key={p.title}>
              <Photo uri={p.photo} height={78} radius={12}><span className="pl-tick" aria-hidden><Icon name="check" size={12} /></span></Photo>
              <Text variant="footnote" weight={600} lines={1} as="div" style={{ marginTop: 6 }}>{p.title}</Text>
              <Text variant="caption" color="muted" lines={1} as="div">{p.when} · {p.how}</Text>
            </li>
          ))}
        </ul>
      ) : null}
      <div style={{ marginTop: 14 }}>
        <GroupedList inset={16}>
          {stamp.next ? (
            <div className="li">
              <div className="grow" style={{ display: "grid", gap: 6 }}>
                <Text variant="body-lg" weight={600}>{stamp.next.name}</Text>
                <Text variant="footnote" color="muted">{stamp.next.done} of {stamp.next.of} {stamp.next.unit}</Text>
                <ProgressBar value={stamp.next.done / stamp.next.of} label={`${stamp.next.done} of ${stamp.next.of} ${stamp.next.unit}`} />
              </div>
              <StampBadge icon={stamp.next.icon} size={40} kind="lock" />
            </div>
          ) : null}
          {stamp.others?.length ? (
            <div className="li"><AvatarStack people={stamp.others} size={22} /><Text variant="footnote" color="2" className="grow">{namesLine(stamp.others)} {stamp.others.length === 1 ? "has" : "have"} this Stamp too</Text></div>
          ) : null}
        </GroupedList>
      </div>
      <Text variant="footnote" color="muted" as="p" className="pl-note center">{PLAY_COPY.stampRule}</Text>
      <div className="pl-actions">
        {onShare ? <Button full icon="export" onClick={onShare}>Share your Stamp</Button> : null}
        {onSeeAll ? <Button full kind="plain" onClick={onSeeAll}>{total ? `See all Stamps · ${total.earned} of ${total.of}` : "See all Stamps"}</Button> : null}
      </div>
    </div>
  );
}

/* ---------------- challenges ---------------- */

export type ChallengeCardProps = { challenge: Challenge | null; loading?: boolean; onClick?: () => void };

export function ChallengeCard({ challenge, loading, onClick }: ChallengeCardProps) {
  if (loading) return <Busy label="Loading the challenge" className="pl-pad"><Skeleton height={236} radius={24} /></Busy>;
  if (!challenge) return null;
  const ch = challenge;
  const onPhoto = !!ch.photo;
  return (
    <button type="button" className="pl-chbig" aria-label={`${ch.title}. ${ch.done} of ${ch.of} done. Reward: ${ch.reward.label}`} onClick={onClick}>
      <Photo uri={ch.photo} height={236} radius={24} scrim quiet>
        <div className="tl"><Tag kind="glass" icon="fire">This month's big one</Tag></div>
        {ch.xp ? <div className="tr"><XPChip glass>{ch.xp}</XPChip></div> : null}
        <div className="ov" style={{ bottom: 16 }}>
          <div className="pl-row" style={{ alignItems: "flex-end", justifyContent: "space-between", gap: 12 }}>
            <div className="grow">
              <Text variant="title-2" color={onPhoto ? "on-photo" : "text"} as="div">{ch.title}</Text>
              <Text variant="footnote" color={onPhoto ? "on-photo-2" : "muted"} as="div">{ch.sub} · {ch.done} of {ch.of} done</Text>
            </div>
            <ProgressRing value={ch.done / ch.of} size={58} label={`${ch.done} of ${ch.of}`} color={onPhoto ? "var(--on-photo)" : undefined} track={onPhoto ? "color-mix(in srgb, #fff 25%, transparent)" : undefined}>
              <Text variant="label" color={onPhoto ? "on-photo" : "text"}>{ch.done}/{ch.of}</Text>
            </ProgressRing>
          </div>
          <div className="pl-row" style={{ gap: 8, marginTop: 10 }}>
            <AvatarStack people={ch.friends} size={22} ring="transparent" />
            <Text variant="footnote" color={onPhoto ? "on-photo-2" : "muted"} lines={2} className="grow">{ch.joined} · reward: {ch.reward.label}</Text>
          </div>
        </div>
      </Photo>
    </button>
  );
}

export type ChallengeListProps = { challenges: Challenge[]; done?: Challenge[]; loading?: boolean; onClick?: (id: string) => void };

export function ChallengeList({ challenges, done = [], loading, onClick }: ChallengeListProps) {
  if (loading) return <Busy label="Loading challenges" className="pl-pad">{[0, 1, 2].map((i) => <Skeleton key={i} height={84} />)}</Busy>;
  if (!challenges.length && !done.length) return <EmptyState compact icon="flag-banner" title="Challenges" body={PLAY_COPY.challengesEmpty} />;
  return (
    <div className="pl-chlist">
      {challenges.length ? <Text variant="footnote" color="muted" as="h3" className="pl-head">Yours this month</Text> : null}
      {challenges.length ? (
        <GroupedList inset={80}>
          {challenges.map((ch) => (
            <button key={ch.id} type="button" className="li pl-ch" aria-label={`${ch.title}. ${ch.done} of ${ch.of}. Reward: ${ch.reward.label}`} onClick={() => onClick?.(ch.id)}>
              <Photo uri={ch.photo} width={52} height={52} radius={12} quiet><span className="ic" aria-hidden><Icon name={ch.icon} size={13} fill /></span></Photo>
              <div className="grow">
                <div className="pl-row between"><Text variant="body-lg" weight={600} lines={1}>{ch.title}</Text><Text variant="footnote" color="muted" style={{ whiteSpace: "nowrap" }}>{ch.done} of {ch.of}</Text></div>
                <Text variant="footnote" color="muted" lines={1} as="div">{ch.sub}</Text>
                <ProgressBar value={ch.done / ch.of} label={`${ch.title}: ${ch.done} of ${ch.of}`} />
                <div className="pl-row between" style={{ marginTop: 6 }}>
                  <span className="pl-reward"><Icon name={ch.reward.icon} size={14} fill />{ch.reward.label}</span>
                  <Text variant="caption" color="muted">{ch.joined}</Text>
                </div>
              </div>
            </button>
          ))}
        </GroupedList>
      ) : null}
      {done.length ? <Text variant="footnote" color="muted" as="h3" className="pl-head" style={{ marginTop: 16 }}>Done</Text> : null}
      {done.length ? (
        <GroupedList inset={16}>
          {done.map((ch) => (
            <div key={ch.id} className="li">
              <div className="grow">
                <Text variant="body-lg" as="div"><b className="w-600">{ch.title}</b> · {ch.sub}</Text>
                <Text variant="footnote" color="muted" as="div">{ch.done} of {ch.of}{ch.earned ? ` · earned ${ch.earned}` : ""}</Text>
              </div>
              <StampBadge icon={ch.reward.icon} size={36} label={ch.reward.label} />
            </div>
          ))}
        </GroupedList>
      ) : null}
      <Text variant="footnote" color="muted" as="p" className="pl-note">{PLAY_COPY.challengeRule}</Text>
    </div>
  );
}

/* ---------------- crew board ---------------- */

export type CrewBoardProps = { rows: BoardRow[]; loading?: boolean; reduceMotion?: boolean };
const moveText = (n: number) => (n > 0 ? `up ${n}` : n < 0 ? `down ${-n}` : "no change");

/** No shame: a drop is grey, never red, and nobody is called last. */
export function CrewBoard({ rows, loading, reduceMotion }: CrewBoardProps) {
  if (loading) return <Busy label="Loading the crew board" className="pl-pad"><Skeleton height={150} /><Skeleton height={60} /><Skeleton height={60} /></Busy>;
  const sorted = sortBoard(rows);
  if (!sorted.length || sorted.every((r) => r.xp === 0)) return <EmptyState compact icon="crown-simple" title="Crew board" body={PLAY_COPY.boardEmpty} />;
  const top = sorted.slice(0, 3);
  const podium = top.length === 3 ? [top[1]!, top[0]!, top[2]!] : top;
  const name = (r: BoardRow) => (r.me ? "You" : r.person.name);
  return (
    <div>
      <ol className="pl-podium" aria-label="Top of the board" style={{ gridTemplateColumns: podium.length === 3 ? "1fr 1.15fr 1fr" : `repeat(${podium.length}, 1fr)` }}>
        {podium.map((r) => {
          const place = sorted.indexOf(r) + 1;
          return (
            <li key={r.person.name} className={`p r${place}`} aria-label={`${place}. ${name(r)}, ${r.xp} XP`}>
              {place === 1 ? <span className="crown" aria-hidden><Icon name="crown-simple" size={26} fill /></span> : null}
              <span className="a"><Avatar person={r.person} size={place === 1 ? 72 : 56} /><span className="rk" aria-hidden>{place}</span></span>
              <Text variant="footnote" weight={600} as="div" style={{ marginTop: 8 }}>{name(r)}</Text>
              <Text variant="caption" color="muted" as="div">{r.xp} XP</Text>
              <div className="block" aria-hidden />
            </li>
          );
        })}
      </ol>
      <div style={{ marginTop: 16 }}>
        <GroupedList inset={86}>
          {sorted.map((r, i) => (
            <Pop key={r.person.name} motionId="rank-up" trigger={i} reduceMotion={reduceMotion} className="pl-block">
              <div className={cx("li pl-rank", r.me && "me")} aria-label={`${i + 1}. ${name(r)}, ${r.xp} XP, ${moveText(r.move)}`}>
                <span className="n">{i + 1}</span>
                <Avatar person={r.person} size={40} />
                <div className="grow">
                  <div className="pl-row" style={{ gap: 4 }}>
                    <Text variant="body-lg" weight={r.me ? 600 : undefined}>{name(r)}</Text>
                    {r.streak ? <><Flame size={14} /><Text variant="caption" color="muted">{r.streak}</Text></> : null}
                  </div>
                  <Text variant="footnote" color="muted" lines={1} as="div">{r.sub}</Text>
                </div>
                <div style={{ textAlign: "right" }}>
                  <Text variant="headline" as="div">{r.xp}</Text>
                  <span className={cx("pl-mv", r.move > 0 ? "up" : r.move < 0 ? "dn" : "eq")}><Icon name={r.move > 0 ? "caret-up" : r.move < 0 ? "caret-down" : "minus"} size={11} fill={r.move !== 0} />{r.move ? Math.abs(r.move) : null}</span>
                </div>
              </div>
            </Pop>
          ))}
        </GroupedList>
      </div>
      <Text variant="footnote" color="muted" as="p" className="pl-note">{PLAY_COPY.boardRule}</Text>
    </div>
  );
}

/* ---------------- Tonight's drop ---------------- */

export function WrappedDrop({ width = 76, height = 92, label = "5pm" }: { width?: number; height?: number; label?: string }) {
  return (
    <span className="pl-wrap" aria-hidden style={{ width, height }}>
      <span className="rib v" /><span className="rib h" /><span className="bow"><Icon name="gift" size={Math.min(22, Math.round(width / 3))} fill /></span>
      {label ? <span className="lbl">{label}</span> : null}
    </span>
  );
}

export type DropCardProps = {
  drop: Drop | null;
  loading?: boolean;
  variant?: "inline" | "full";
  reduceMotion?: boolean;
  onUnwrap?: () => void;
  onAddToPlan?: () => void;
  onSend?: () => void;
  onNotForMe?: () => void;
};

export function DropCard({ drop, loading, variant = "inline", reduceMotion, onUnwrap, onAddToPlan, onSend, onNotForMe }: DropCardProps) {
  if (loading) return <Busy label="Loading tonight's drop" className="pl-pad"><Skeleton height={variant === "full" ? 320 : 120} radius={24} /></Busy>;
  if (!drop) return <div className="pl-card"><EmptyState compact icon="gift" title="Tonight's drop" body={PLAY_COPY.dropEmpty} /></div>;
  if (drop.state === "wrapped" || !drop.pick) {
    return (
      <div className="pl-card pl-row" style={{ gap: 14 }}>
        <WrappedDrop />
        <div className="grow">
          <span className="pl-kicker"><Icon name="gift" size={13} fill />Tonight's drop</span>
          <Text variant="headline" as="div" style={{ marginTop: 2 }}>A surprise pick, just for you</Text>
          <Text variant="footnote" color="muted" as="div">{drop.when}{drop.streak ? ` · you've opened ${drop.streak} in a row` : ""}</Text>
          {drop.countdown ? (
            <div className="pl-count t-title-3" aria-label={`Opens in ${drop.countdown[0]} hours ${drop.countdown[1]} minutes`}>{countdownText(drop.countdown)}</div>
          ) : onUnwrap ? (
            <div style={{ marginTop: 8 }}><Button size="sm" onClick={onUnwrap}>Unwrap</Button></div>
          ) : null}
        </div>
      </div>
    );
  }
  const p = drop.pick;
  return (
    <Pop motionId="drop-reveal" trigger={drop.state} reduceMotion={reduceMotion} className="pl-block">
      <div className="pl-dropcard">
        <Photo uri={p.photo} height={variant === "full" ? 220 : 176} radius={0} scrim quiet>
          <div className="tl"><Tag kind="glass" icon="sparkle">Picked for you</Tag></div>
          <div className="ov">
            <Text variant="title-2" color={p.photo ? "on-photo" : "text"} as="div">{p.title}</Text>
            <Text variant="footnote" color={p.photo ? "on-photo-2" : "muted"} as="div">{p.meta}</Text>
          </div>
        </Photo>
        <div className="body">
          <div className="pl-row" style={{ gap: 8, alignItems: "flex-start" }}><span className="pl-tilly" aria-hidden><Icon name="sparkle" size={13} fill /></span><Text variant="body" color="2" className="grow">{p.why}</Text></div>
          {p.facts.length ? <div className="pl-row wrap" style={{ gap: 8 }}>{p.facts.map((f) => <Tag key={f}>{f}</Tag>)}</div> : null}
          {p.going ? <div className="pl-row" style={{ gap: 8 }}><AvatarStack people={p.going.people} size={22} /><Text variant="footnote" color="2" className="grow">{p.going.label}</Text></div> : null}
          {variant === "full" ? (
            <div style={{ display: "grid", gap: 6 }}>
              {onAddToPlan ? <Button full onClick={onAddToPlan}>Add to a plan</Button> : null}
              <div className="pl-row pl-btns" style={{ gap: 6 }}>
                {onSend ? <Button kind="tinted" icon="paper-plane-tilt" onClick={onSend}>Send to crew</Button> : null}
                {onNotForMe ? <Button kind="tinted" icon="x" onClick={onNotForMe}>Not for me</Button> : null}
              </div>
              <Text variant="footnote" color="muted" as="p">{PLAY_COPY.dropRule}</Text>
            </div>
          ) : null}
        </div>
      </div>
    </Pop>
  );
}

export function DropStreak({ days }: { days: number }) {
  return <span className="pl-dstreak" aria-label={`Drop opened ${days} days in a row`}><Icon name="gift" size={18} fill /><b>{days}</b><span>days</span></span>;
}

/* ---------------- reactions ---------------- */

export type ReactionBarProps = {
  reactions: Reaction[];
  onToggle?: (key: ReactionKey, on: boolean) => void;
  onWantToGo?: () => void;
  size?: "md" | "sm";
  loading?: boolean;
  reduceMotion?: boolean;
};

/** Yummy, Helpful, Found it. A tap fills the icon, pops it with a small burst and ticks the count. Real counts only. */
export function ReactionBar({ reactions, onToggle, onWantToGo, size = "md", loading, reduceMotion }: ReactionBarProps) {
  const reduced = useReducedMotion(reduceMotion);
  const [state, setState] = useState(reactions);
  const [burst, setBurst] = useState<{ key: ReactionKey; n: number } | null>(null);
  const [seen, setSeen] = useState(reactions);
  if (seen !== reactions) {
    setSeen(reactions);
    setState(reactions);
  }
  const h = size === "sm" ? 30 : 36;
  if (loading) return <Busy label="Loading reactions" className="pl-row" style={{ gap: 8 }}>{[72, 84, 84].map((w, i) => <Skeleton key={i} width={w} height={h} radius={h / 2} />)}</Busy>;
  return (
    <div className={cx("pl-reacts", size === "sm" && "sm")} role="group" aria-label="Reactions">
      {REACTIONS.map((def) => {
        const r = state.find((x) => x.key === def.key) ?? { key: def.key, count: 0 };
        const on = !!r.on;
        const bursting = !reduced && burst?.key === def.key;
        return (
          <button key={def.key} type="button" className={cx("pl-react", on && "on")} aria-pressed={on} aria-label={`${def.label}, ${r.count}`}
            onClick={() => {
              const next = !on;
              setState((s) => {
                const upd = { key: def.key, on: next, count: Math.max(0, r.count + (next ? 1 : -1)) };
                return s.some((x) => x.key === def.key) ? s.map((x) => (x.key === def.key ? upd : x)) : [...s, upd];
              });
              if (next) setBurst((b) => ({ key: def.key, n: (b?.n ?? 0) + 1 }));
              onToggle?.(def.key, next);
            }}>
            {bursting ? <span key={burst!.n} className="pts" aria-hidden>{Array.from({ length: 10 }, (_, i) => <b key={i} style={{ "--a": `${i * 36}deg` } as CSSProperties} className={`k${i % 4}`} />)}</span> : null}
            <Pop motionId="reaction-burst" trigger={burst?.key === def.key ? burst.n : 0} reduceMotion={reduceMotion}><Icon name={def.icon} size={size === "sm" ? 16 : 18} fill={on} /></Pop>
            <span>{def.label}</span>
            {r.count > 0 ? <b className="tnum">{r.count}</b> : null}
          </button>
        );
      })}
      {onWantToGo ? <button type="button" className="pl-react" aria-label="Want to go" onClick={onWantToGo}><Icon name="bookmark-simple" size={16} /><span>Want to go</span></button> : null}
    </div>
  );
}

export function ReactionSummary({ people, count, kind = "yummy" }: { people: Person[]; count: number; kind?: ReactionKey }) {
  if (count <= 0) return <Text variant="footnote" color="muted" as="p">{PLAY_COPY.reactionsEmpty}</Text>;
  return <div className="pl-row" style={{ gap: 8 }}>{people.length ? <AvatarStack people={people} size={24} /> : null}<Text variant="footnote" color="2" className="grow">{reactionLine(people[0]?.name, count, kind)}</Text></div>;
}

/* ---------------- live feed parts (feed-live) ---------------- */

export function NewFromFriendsPill({ count, people = [], onClick, reduceMotion }: { count: number; people?: Person[]; onClick?: () => void; reduceMotion?: boolean }) {
  if (count <= 0) return null;
  return (
    <Pop motionId="new-pill" trigger={count} reduceMotion={reduceMotion} className="pl-pillwrap">
      <button type="button" className="pl-newpill" aria-label={`${count} new from friends. Show`} onClick={onClick}>
        {people.length ? <AvatarStack people={people} size={22} max={3} ring="var(--primary)" /> : null}
        <span>{count} new from friends</span><Icon name="arrow-up" size={15} />
      </button>
    </Pop>
  );
}

export function FriendsOutCard({ data, loading, reduceMotion }: { data: FriendsOut | null; loading?: boolean; reduceMotion?: boolean }) {
  if (loading) return <Busy label="Loading friends out tonight" className="pl-pad"><Skeleton height={68} radius={16} /></Busy>;
  if (!data || data.count <= 0) return <div className="pl-card pl-row" style={{ gap: 12 }}><span className="pl-dot off" aria-hidden /><Text variant="body" color="muted" className="grow">{PLAY_COPY.friendsOutEmpty}</Text></div>;
  return (
    <div className="pl-card pl-row" style={{ gap: 12 }}>
      <span className={cx("pl-dot", !reduceMotion && "pulse")} aria-hidden />
      <div className="grow">
        <Pop motionId="count-tick" trigger={data.count} reduceMotion={reduceMotion}><Text variant="headline">{data.count} {data.count === 1 ? "friend" : "friends"} out tonight</Text></Pop>
        <Text variant="footnote" color="muted" lines={1} as="div">{data.areas} · only friends who share it</Text>
      </div>
      <AvatarStack people={data.people} size={26} max={4} />
    </div>
  );
}

export function FriendStreakCard({ person, title, sub, cheers, cheered, onCheer, loading }: { person: Person; title: string; sub: string; cheers: number; cheered?: boolean; onCheer?: () => void; loading?: boolean }) {
  if (loading) return <Busy label="Loading" className="pl-pad"><Skeleton height={72} radius={16} /></Busy>;
  return (
    <div className="pl-card pl-row" style={{ gap: 12 }}>
      <span className="pl-badged"><Avatar person={person} size={44} /><span className="b" aria-hidden><Icon name="fire" size={11} fill /></span></span>
      <div className="grow"><Text variant="headline" as="div">{title}</Text><Text variant="footnote" color="muted" as="div">{sub}</Text></div>
      <button type="button" className={cx("pl-cheer", cheered && "on")} aria-pressed={!!cheered} aria-label={`Cheer, ${cheers}`} onClick={onCheer}><Icon name="hands-clapping" size={16} fill={cheered} /><b>{cheers}</b></button>
    </div>
  );
}

export function ChallengeFeedCard({ challenge, note, onClick, loading }: { challenge: Challenge | null; note?: string; onClick?: () => void; loading?: boolean }) {
  if (loading) return <Busy label="Loading the challenge" className="pl-pad"><Skeleton height={84} radius={16} /></Busy>;
  if (!challenge) return null;
  return (
    <button type="button" className="pl-card pl-row pl-chcard" style={{ gap: 12 }} aria-label={`${challenge.title}. ${challenge.done} of ${challenge.of}`} onClick={onClick}>
      <ProgressRing value={challenge.done / challenge.of} size={56} label={`${challenge.done} of ${challenge.of}`}><span className="c-primary"><Icon name={challenge.icon} size={22} fill /></span></ProgressRing>
      <div className="grow">
        <Text variant="footnote" color="muted" as="div">Challenge · {challenge.done} of {challenge.of}</Text>
        <Text variant="headline" as="div">{challenge.title}</Text>
        {note ? <Text variant="footnote" color="2" as="div">{note}</Text> : null}
      </div>
      {challenge.xp ? <XPChip>{challenge.xp.replace(/ XP$/, "")}</XPChip> : null}
    </button>
  );
}

/* ---------------- level ---------------- */

export function LevelChip({ level, progress, streak, onClick }: { level: number; progress: number; streak?: number; onClick?: () => void }) {
  return (
    <button type="button" className="pl-lvlchip" aria-label={`Level ${level}${streak ? `, ${streak}-week streak` : ""}`} onClick={onClick}>
      <ProgressRing value={progress} size={30} stroke={4} label={`Level ${level}`}><span className="t-caption w-600">{level}</span></ProgressRing>
      {streak ? <span className="pl-row" style={{ gap: 2 }}><Flame size={15} /><b className="t-footnote">{streak}</b></span> : null}
    </button>
  );
}

export function LevelCard({ level, loading, reduceMotion }: { level: LevelData | null; loading?: boolean; reduceMotion?: boolean }) {
  if (loading) return <Busy label="Loading your level" className="pl-center"><Skeleton width={176} height={176} radius={88} /><Skeleton width={200} height={22} radius={8} /></Busy>;
  if (!level) return <EmptyState icon="lightning" title="No level yet" body="Your level starts with your first night out or Take in your area." />;
  const f = levelProgress(level);
  const now = LEVELS.findIndex((l) => level.level >= l.from && (l.to === null || level.level <= l.to));
  const max = Math.max(1, ...(level.week ?? []).map((d) => d.xp));
  const weekTotal = (level.week ?? []).reduce((a, d) => a + d.xp, 0);
  return (
    <div>
      <div className="pl-center">
        <Pop motionId="xp-fill" trigger={level.xp} reduceMotion={reduceMotion}>
          <ProgressRing value={f} size={176} stroke={14} className="big" label={`Level ${level.level}, ${level.xp} of ${level.nextAt} XP`}>
            <Text variant="footnote" color="muted">Level</Text>
            <span className="t-display-xl" style={{ lineHeight: "48px" }}>{level.level}</span>
            <Text variant="caption" color="muted">{level.xp.toLocaleString("en-GB")} / {level.nextAt.toLocaleString("en-GB")} XP</Text>
          </ProgressRing>
        </Pop>
        <Text variant="title-2" as="h2" style={{ marginTop: 14 }}>{level.title}</Text>
        <Text variant="body" color="2" as="p" style={{ marginTop: 2 }}>{Math.max(0, level.nextAt - level.xp)} XP to {level.nextTitle}{level.rank ? ` · ${level.rank}` : ""}</Text>
      </div>
      <ol className="pl-ladder" aria-label="Levels">
        {LEVELS.map((l, i) => {
          const st = i < now ? "done" : i === now ? "now" : "lock";
          return (
            <li key={l.name} className={st} aria-label={`${l.name}${st === "done" ? ", done" : st === "now" ? ", you are here" : ""}`}>
              <span className="d" aria-hidden>{st === "done" ? <Icon name="check" size={14} /> : st === "now" ? level.level : <Icon name="lock-simple" size={13} />}</span>
              <span aria-hidden>{l.name}</span>
            </li>
          );
        })}
      </ol>
      {level.week?.length ? (
        <div className="pl-week">
          <div className="pl-row between"><Text variant="headline">Last 7 days</Text><XPChip>{`+${weekTotal} XP`}</XPChip></div>
          <div className="bars" role="img" aria-label={`XP in the last 7 days: ${level.week.map((d) => `${d.day} ${d.xp}`).join(", ")}`}>
            {level.week.map((d, i) => (
              <div key={`${d.day}-${i}`} aria-hidden><span className={i === level.week!.length - 1 ? "now" : undefined} style={{ height: Math.max(4, (d.xp / max) * 80) }} /><b>{d.day}</b></div>
            ))}
          </div>
        </div>
      ) : null}
      <Text variant="footnote" color="muted" as="p" className="pl-note">{PLAY_COPY.levelRule}</Text>
    </div>
  );
}

export function PlayTip({ icon, title, body, children }: { icon: IconName; title: string; body: string; children?: ReactNode }) {
  return (
    <div className="pl-tip">
      <span className="ic" aria-hidden><Icon name={icon} size={19} fill /></span>
      <div className="grow"><Text variant="headline" as="div">{title}</Text><Text variant="footnote" color="2" as="div" style={{ marginTop: 2 }}>{body}</Text>{children}</div>
    </div>
  );
}
