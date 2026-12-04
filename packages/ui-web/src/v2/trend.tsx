import type { ReactNode } from "react";
import type { ExploreReason } from "../explore/model";
import { Icon, Photo, Skeleton, Tag, Text, type IconName, type TagKind } from "./base";
import { ErrorState, OfflineBar, Segmented } from "./controls";
import type { ExploreCardBuzz, ExploreCardWarning } from "./exploreCard";
import { EmptyState, SectionHeader } from "./structure";
import { tokens } from "./tokens";
import {
  TREND_WINDOWS, lineReasons, onePill, spokenLine, trendOnListText, trendWindowWords, warnsOffReasons,
  type OnePill, type OnePillSource, type TrendWindow,
} from "./trendRules";

/* Trending parts on v2 tokens (docs/product/21, plan section 4c, build-plan row pbp54): the trend pill and line, the
 * window switch, the one pill of the one-tag rule, the ranked row and the list with its states. The app passes
 * ready sentences and stored counts; the kit decides nothing about trending and prints no number it was not given.
 * The words and rules are in trendRules.ts (the same file in both kits). packages/ui-native has the same parts with
 * the same props. Styles: the .tr- block in v2.css. */

const PILL_ICON: Record<OnePillSource, IconName | undefined> = {
  warning: undefined,
  "selling-fast": "ticket",
  "good-for": "thumbs-up",
  trend: "trend-up",
  buzz: "fire",
};

/** The pill's look: the neutral Cobalt tag, amber for a warning, glass on a photo. Never Jacaranda, never an ad look. */
const pillKind = (source: OnePillSource, onPhoto?: boolean): TagKind => (onPhoto ? "glass" : source === "warning" ? "warning" : "pri");

/* ---------------- the pills ---------------- */

export type OnePillTagProps = {
  /** onePill(...), or null: then nothing is drawn. */
  pill: OnePill | null | undefined;
  /** On a photo: the kit's glass tag look. */
  onPhoto?: boolean;
  testID?: string;
};

/** The one pill a card or row draws. Screen readers hear the full sentence. */
export function OnePillTag({ pill, onPhoto, testID }: OnePillTagProps) {
  if (!pill || !pill.text) return null;
  return (
    <span className="tr-pill" role="img" aria-label={pill.spoken} data-pill={pill.source} data-testid={testID}>
      <Tag kind={pillKind(pill.source, onPhoto)} icon={PILL_ICON[pill.source]}>{pill.text}</Tag>
    </span>
  );
}

export type TrendPillProps = {
  /** The window of the list the item is on. Anything else draws nothing. */
  window: TrendWindow | null | undefined;
  onPhoto?: boolean;
  testID?: string;
};

/** "Trending tonight": reason code `trend.on_list` as a pill. For a card the one-tag rule picked it for. */
export function TrendPill({ window, onPhoto, testID }: TrendPillProps) {
  const text = trendOnListText(window);
  return text ? <OnePillTag pill={{ source: "trend", text, spoken: text }} onPhoto={onPhoto} testID={testID} /> : null;
}

export type TrendLineProps = {
  /** The line, built in code from stored counts: "Trending tonight · 6 crews booked here this week". */
  text: string | null | undefined;
  /** Opens the "Why it's trending" sheet. */
  onOpen: () => void;
  testID?: string;
};

/** The place or event page line under the title, when the item trends. A tap opens the sheet. */
export function TrendLine({ text, onOpen, testID }: TrendLineProps) {
  const line = typeof text === "string" ? text.trim() : "";
  if (!line) return null;
  return (
    <button type="button" className="tr-line t-footnote" data-testid={testID} onClick={onOpen} aria-haspopup="dialog" aria-label={`${line} Why it's trending`}>
      <Icon name="trend-up" size={15} />
      <span>{line}</span>
      <Icon name="caret-right" size={13} />
    </button>
  );
}

/* ---------------- the window switch ---------------- */

export type TrendWindowSwitchProps = {
  value: TrendWindow;
  onChange: (window: TrendWindow) => void;
  /** The spoken name of the switch. */
  label?: string;
};

/** Now · Tonight · Weekend: the kit's segmented control. Each segment takes taps on 44 by 44. */
export function TrendWindowSwitch({ value, onChange, label = "Trending window" }: TrendWindowSwitchProps) {
  return <Segmented label={label} value={value} onChange={onChange} options={TREND_WINDOWS.map((w) => ({ value: w.value, label: w.label }))} />;
}

/* ---------------- the ranked row ---------------- */

export type TrendRowProps = {
  /** Who is looking, for personal reasons (friends, taste, distance). Left out counts as a shared screen with personalisation off. */
  shared?: boolean;
  personalised?: boolean;
  locationOn?: boolean;
  /** Place on the list, from 1. */
  rank: number;
  title: string;
  /** Photo address, or null: a plain tile. */
  photo?: string | null;
  /** One ready line under the name: "Rooftop grill · Westlands". */
  meta?: string;
  /** The inputs of the one-tag rule. The trend pill is skipped here: the list already says it. */
  warning?: ExploreCardWarning;
  unconfirmed?: boolean;
  buzz?: ExploreCardBuzz | null;
  goodFor?: { text: string; spoken?: string } | null;
  /** Reasons in order. The row draws at most 2, and only those the audience may see. */
  reasons?: readonly ExploreReason[];
  onPress?: () => void;
  /** Opens the "Why it's trending" sheet. */
  onWhy?: () => void;
  testID?: string;
};

const PHOTO = 64;

/** One row of a Trending list: number, photo, name, one pill, the why-line. */
export function TrendRow({ rank, title, photo, meta, warning, unconfirmed, buzz, goodFor, reasons, shared, personalised, locationOn, onPress, onWhy, testID }: TrendRowProps) {
  const pill = onePill({ warning, unconfirmed, buzz, goodFor }, { skipTrend: true });
  const lines = lineReasons(reasons, { shared, personalised, locationOn, warned: warnsOffReasons(warning), trendTab: true, pill });
  const number = Number.isInteger(rank) && rank >= 1 ? String(rank) : "";
  const label = spokenLine([number ? `Number ${number}` : "", title, meta, pill?.spoken, ...lines.map((r) => r.text)]);
  const body = (
    <>
      <span className="tr-rank">{number ? <Text variant="title-3">{number}</Text> : null}</span>
      <Photo uri={photo} width={PHOTO} height={PHOTO} radius={tokens.radius.md} quiet />
      <span className="tr-body">
        <Text variant="headline" lines={1}>{title}</Text>
        {meta ? <Text variant="footnote" color="2" lines={1}>{meta}</Text> : null}
        {pill ? <OnePillTag pill={pill} testID="trend-row-pill" /> : null}
        {lines.length ? <Text variant="footnote" color="muted" lines={2}>{lines.map((r) => r.text).join(" · ")}</Text> : null}
      </span>
    </>
  );
  return (
    <div className={onWhy ? "tr-row tr-has-why" : "tr-row"} data-testid={testID ?? "trend-row"}>
      {onPress ? (
        <button type="button" className="tr-main" aria-label={label} onClick={onPress}>{body}</button>
      ) : (
        <div className="tr-main" role="group" aria-label={label}>{body}</div>
      )}
      {onWhy ? (
        <button type="button" className="tr-why" aria-label={`Why is ${title} trending?`} aria-haspopup="dialog" onClick={onWhy}>
          <Icon name="info" size={22} />
        </button>
      ) : null}
    </div>
  );
}

/* ---------------- the list and its states ---------------- */

export type TrendListItem = Omit<TrendRowProps, "rank" | "shared" | "personalised" | "locationOn" | "testID" | "onPress" | "onWhy"> & { id: string };

export type TrendListState = "loading" | "full" | "thin" | "empty" | "error";

export type TrendListProps = {
  /** Who is looking, for every row. Left out counts as a shared screen with personalisation off. */
  shared?: boolean;
  personalised?: boolean;
  locationOn?: boolean;
  /** The state the screen is in. The screen decides it: the kit does not count rows to guess. */
  state: TrendListState;
  window: TrendWindow;
  items?: readonly TrendListItem[];
  /** The city, from the request. Used only in the empty line, and left out when not given. */
  city?: string;
  /** Set when the list on screen was saved earlier: the time it was saved ("6:12pm"). Draws the offline bar. */
  offlineAt?: string;
  /** Draws under its own title: "On tonight" when thin, "New this week" when empty. The screen builds it. */
  more?: ReactNode;
  onOpen?: (id: string) => void;
  onWhy?: (id: string) => void;
  onRetry?: () => void;
};

const SKELETON_ROWS = 4;

function RowSkeleton() {
  return (
    <div className="tr-row tr-skel" aria-hidden="true">
      <span className="tr-rank" />
      <Skeleton width={PHOTO} height={PHOTO} radius={tokens.radius.md} />
      <span className="tr-body">
        <Skeleton width="55%" height={14} />
        <Skeleton width="30%" height={12} />
        <Skeleton width="80%" height={12} />
      </span>
    </div>
  );
}

/** A Trending window's list in each state: loading, full, thin, empty, error. Offline marks the saved list with its time. */
export function TrendList({ state, window, items = [], city, offlineAt, more, onOpen, onWhy, onRetry, shared, personalised, locationOn }: TrendListProps) {
  const words = trendWindowWords(window) ?? "now";
  const offline = offlineAt ? <OfflineBar text={`You're offline. Showing the list saved at ${offlineAt}.`} onRetry={onRetry} /> : null;

  if (state === "loading") {
    return (
      <div data-testid="trend-list" role="progressbar" aria-label="Loading what's trending" aria-busy="true">
        {Array.from({ length: SKELETON_ROWS }, (_, i) => <RowSkeleton key={i} />)}
      </div>
    );
  }
  if (state === "error") {
    return (
      <div data-testid="trend-list">
        <ErrorState title="Couldn't load what's trending" body="Check your connection and try again." actions={["Try again"]} onAction={onRetry ? () => onRetry() : undefined} />
      </div>
    );
  }
  const rows = (
    <div role="group" aria-label={`Trending ${words}`}>
      {items.map((item, i) => {
        const { id, ...row } = item;
        return (
          <TrendRow key={id} {...row} rank={i + 1} shared={shared} personalised={personalised} locationOn={locationOn}
            onPress={onOpen ? () => onOpen(id) : undefined} onWhy={onWhy ? () => onWhy(id) : undefined} />
        );
      })}
    </div>
  );
  const moreTitle = state === "empty" ? "New this week" : `On ${words}`;
  return (
    <div data-testid="trend-list">
      {offline}
      {state === "empty" || items.length === 0 ? (
        <EmptyState icon="trend-up" title={city ? `Nothing is trending in ${city} yet` : "Nothing is trending yet"} body="Check back later. We only show what real people are doing." compact />
      ) : rows}
      {state === "thin" && items.length > 0 ? (
        <div className="tr-note"><Text variant="footnote" color="muted">{`That's all that's trending ${words}.`}</Text></div>
      ) : null}
      {more && (state === "thin" || state === "empty") ? (
        <div>
          <SectionHeader title={moreTitle} />
          {more}
        </div>
      ) : null}
    </div>
  );
}

/** Every state of the list, for stories and tests. */
export const TREND_LIST_STATES: readonly TrendListState[] = ["loading", "full", "thin", "empty", "error"];
