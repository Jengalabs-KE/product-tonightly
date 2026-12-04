import { useEffect, useRef, useState, type ReactNode } from "react";
import { Linking, Pressable, View } from "react-native";
import { safeHref, type ExploreReason } from "../explore/model";
import { Button, Text } from "./base";
import { Chip, ChipRow, ErrorState, OfflineBar, Switch } from "./controls";
import { GroupedList, Sheet } from "./structure";
import { tokens } from "./tokens";
import {
  GOOD_FOR_MAX, GOOD_FOR_TAGS, GOOD_FOR_WHY_FOOTER, TREND_WHY_FOOTER, cleanPicks, goodForLabel, matchText, sheetReasons, togglePick, wholeCount,
  type GoodForTagKey,
} from "./trendRules";

/* The three sheets of the Trending and good-for work (docs/product/21, plan section 4c, build-plan row pbp54):
 * the good-for picker, "Why it's trending" and "Why good for…". Each draws what it is given: counts, sentences,
 * links and times come from stored rows, and the kit prints no number it was not handed. The words and rules are in
 * trendRules.ts (the same file in both kits). packages/ui-web has the same sheets with the same props
 * (onClick there, onPress here). */

/** The smallest tap target (44 by 44), from the tokens. */
const HIT = tokens.space["cell-min"];
const pad = { paddingHorizontal: tokens.space.gutter };

/** What a sheet is doing: its content is ready, still loading, or could not load. */
export type SheetState = "ready" | "loading" | "error";

const openUrl = (url: string) => {
  Linking.openURL(url).catch(() => undefined);
};

/** One source: its name and the time it was checked, with a link out when the link is a web link. */
function SourceLine({ source, checked, href }: { source?: string; checked?: string; href?: string }) {
  const name = typeof source === "string" ? source.trim() : "";
  const time = typeof checked === "string" ? checked.trim() : "";
  const url = safeHref(href);
  const text = [name, time ? `checked ${time}` : ""].filter(Boolean).join(" · ");
  if (!text && !url) return null;
  return (
    <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12 }}>
      <Text variant="footnote" color="text-muted" style={{ flex: 1 }}>{text}</Text>
      {url ? (
        <Pressable role="link" aria-label={name ? `Open source: ${name}` : "Open source"} onPress={() => openUrl(url)}
          style={{ minHeight: HIT, minWidth: HIT, alignItems: "flex-end", justifyContent: "center" }}>
          <Text variant="label" color="primary-text">Open source</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

/** The loading and error bodies shared by the "why" sheets. The loading look is the Sheet's own. */
function SheetError({ title, onRetry }: { title: string; onRetry?: () => void }) {
  return <ErrorState title={title} body="Check your connection and try again." actions={["Try again"]} onAction={onRetry ? () => onRetry() : undefined} />;
}

/* ---------------- the good-for picker ---------------- */

export type GoodForPickerProps = {
  open: boolean;
  /** Closes the sheet without applying. */
  onClose: () => void;
  /** The chosen tags (at most 2; anything else is cleaned away). */
  value: readonly GoodForTagKey[];
  /** Called with the new list after a tap. Never more than 2. */
  onChange: (keys: GoodForTagKey[]) => void;
  /** "Include likely": also match items that only may suit. */
  includeLikely: boolean;
  onIncludeLikely: (on: boolean) => void;
  /** How many items match now, from the app. Left out or not a whole number: the sheet says it is counting. */
  matchCount?: number | null;
  /** The count could not be worked out. */
  countError?: boolean;
  onRetryCount?: () => void;
  /** Applies the choice and closes. */
  onApply: (keys: GoodForTagKey[], includeLikely: boolean) => void;
  /** Shown with "Include likely" when nothing matches. */
  onAskTilly?: () => void;
  /** Draw in place instead of over the screen (stories, tests). */
  inline?: boolean;
};

/** A half sheet: the 10 tags, pick up to 2, "Include likely", and the match count before it closes. */
export function GoodForPicker({ open, onClose, value, onChange, includeLikely, onIncludeLikely, matchCount, countError, onRetryCount, onApply, onAskTilly, inline }: GoodForPickerProps) {
  const picked = cleanPicks(value);
  const full = picked.length >= GOOD_FOR_MAX;
  const count = countError ? null : wholeCount(matchCount);
  const ready = count !== null;
  const none = ready && count === 0;
  const label = ready && count > 0 ? `Show ${matchText(count)}` : none ? "No matches yet" : countError ? "Show results" : "Counting…";
  const canApply = (ready && count > 0) || !!countError;
  return (
    <Sheet open={open} title="Good for" onClose={onClose} inline={inline}>
      <View style={{ gap: 12, paddingTop: 8 }}>
        <View style={[pad, { gap: 2 }]}>
          <Text variant="footnote" color="text-muted">{full ? `You've picked ${GOOD_FOR_MAX}. Tap one to take it off.` : `Pick up to ${GOOD_FOR_MAX}.`}</Text>
        </View>
        <View style={pad}>
          <ChipRow label="Good for">
            {GOOD_FOR_TAGS.map((t) => {
              const on = picked.includes(t.key);
              return (
                <Chip key={t.key} testID={`gf-tag-${t.key}`} selected={on} check disabled={full && !on} onPress={() => onChange(togglePick(picked, t.key))}>{t.label}</Chip>
              );
            })}
          </ChipRow>
        </View>
        <View style={pad}>
          <Switch label="Include likely" description="Also show ones we think may suit. We haven't confirmed these yet." checked={includeLikely} onChange={onIncludeLikely} testID="gf-include-likely" />
        </View>
        <View accessible={false} aria-live="polite" style={[pad, { gap: 8 }]} testID="gf-count">
          {countError ? (
            <>
              <Text variant="body">We couldn't count the matches.</Text>
              {onRetryCount ? <Button kind="tinted" size="sm" onPress={onRetryCount}>Try again</Button> : null}
            </>
          ) : none ? (
            <>
              <Text variant="body">{picked.length > 1 ? "Nothing matches all of these yet." : "Nothing matches this yet."}</Text>
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
                {!includeLikely ? <Button kind="tinted" size="sm" onPress={() => onIncludeLikely(true)}>Include likely</Button> : null}
                {onAskTilly ? <Button kind="tinted" size="sm" icon="sparkle" onPress={onAskTilly}>Ask Tilly</Button> : null}
              </View>
            </>
          ) : ready ? (
            <Text variant="body" color="text-2">{`${matchText(count)} right now.`}</Text>
          ) : (
            <Text variant="body" color="text-2">Counting matches…</Text>
          )}
        </View>
        <View style={[pad, { gap: 4 }]}>
          <Button full disabled={!canApply} onPress={() => onApply(picked, includeLikely)}>{label}</Button>
          {picked.length ? <Button kind="plain" onPress={() => onChange([])}>Clear</Button> : null}
        </View>
      </View>
    </Sheet>
  );
}

/* ---------------- "Why it's trending" ---------------- */

/** One reason in the sheet: the sentence with its real count, and where it was counted. */
export type TrendWhyReason = ExploreReason & { source?: string; href?: string; checked?: string };

export type TrendWhySheetProps = {
  /** Who is looking, for personal reasons (friends, taste, distance). Left out counts as a shared screen with personalisation off. */
  shared?: boolean;
  personalised?: boolean;
  locationOn?: boolean;
  open: boolean;
  onClose: () => void;
  /** Every reason, in the trending order (the app sorts). The sheet drops those the audience may not see. */
  reasons?: readonly TrendWhyReason[];
  state?: SheetState;
  onRetry?: () => void;
  /** Set when the reasons were saved earlier: the time ("6:12pm"). Draws the offline bar. */
  offlineAt?: string;
  title?: string;
  inline?: boolean;
};

/** "Why it's trending": every reason with its count, source link and check time, and the footer that says it is real. */
export function TrendWhySheet({ open, onClose, reasons, state = "ready", onRetry, offlineAt, title = "Why it's trending", inline, shared, personalised, locationOn }: TrendWhySheetProps) {
  const shown = sheetReasons(reasons, { shared, personalised, locationOn });
  const rows: ReactNode[] = shown.map((r, i) => (
    <View key={`${i}|${r.code ?? r.text}`} style={{ paddingHorizontal: tokens.space.gutter, paddingVertical: 11, gap: 2 }} testID="trend-why-reason">
      <Text variant="body">{r.text}</Text>
      <SourceLine source={r.source} checked={r.checked} href={r.href} />
    </View>
  ));
  return (
    <Sheet open={open} title={title} onClose={onClose} inline={inline} grouped loading={state === "loading"}>
      {state === "error" ? (
        <SheetError title="Couldn't load the reasons" onRetry={onRetry} />
      ) : (
        <View style={{ gap: 12, paddingTop: 8 }}>
          {offlineAt ? <OfflineBar text={`You're offline. Showing what was saved at ${offlineAt}.`} onRetry={onRetry} /> : null}
          {rows.length ? <GroupedList inset={tokens.space.gutter}>{rows}</GroupedList> : <Text variant="body" color="text-2" style={pad}>No reasons to show yet.</Text>}
          <Text variant="footnote" color="text-muted" style={pad}>{TREND_WHY_FOOTER}</Text>
          <View style={pad}><Button kind="tinted" full onPress={onClose}>Done</Button></View>
        </View>
      )}
    </Sheet>
  );
}

/* ---------------- "Why good for…" ---------------- */

/** One line of evidence: one per family, with its source, link and date. */
export type GoodForEvidenceLine = { text: string; source?: string; href?: string; when?: string };

export type GoodForWhySheetProps = {
  open: boolean;
  onClose: () => void;
  /** The tag. A key that is not one of the ten draws nothing. */
  tag: GoodForTagKey;
  /** "likely" says so in the sheet: the tag is not confirmed. */
  level?: "fact" | "checked" | "strong" | "likely";
  /** One line per evidence family that has reached its floor, from the app. */
  lines?: readonly GoodForEvidenceLine[];
  state?: SheetState;
  onRetry?: () => void;
  offlineAt?: string;
  /** "Not right". Called once per tap that is allowed. Left out: no button. */
  onNotRight?: () => void;
  /**
   * Where the report is, owned by the app: "idle" (not sent), "sending" (button greyed), "sent" ("Thanks. We'll check
   * this."), "failed" (the button works again and the sheet says "Couldn't send. Try again."). Left out: the sheet
   * counts the first tap as sent (older screens), unless `reported` is set.
   */
  reportState?: "idle" | "sending" | "sent" | "failed";
  /** This person has already said "Not right" for this tag here. Same as `reportState="sent"`. */
  reported?: boolean;
  inline?: boolean;
};

/** "Why good for big groups?": one line per kind of proof with its links, and the one button "Not right". */
export function GoodForWhySheet({ open, onClose, tag, level, lines, state = "ready", onRetry, offlineAt, onNotRight, reportState, reported, inline }: GoodForWhySheetProps) {
  // A second tap before the screen has drawn again is ignored. With reportState the app clears the guard (idle or failed).
  const guard = useRef(false);
  const [localSent, setLocalSent] = useState<string | null>(null);
  useEffect(() => {
    if (reportState === "idle" || reportState === "failed") guard.current = false;
  }, [reportState]);
  const name = goodForLabel(tag);
  if (!name) return null;
  const controlled = reportState !== undefined;
  const sentNow = controlled ? reportState === "sent" : !!reported || localSent === tag;
  const sendingNow = reportState === "sending";
  const failed = reportState === "failed";
  const done = sentNow || sendingNow;
  const tap = () => {
    if (guard.current || done) return;
    guard.current = true;
    if (!controlled) setLocalSent(tag);
    onNotRight?.();
  };
  const evidence = (lines ?? []).filter((l) => l && typeof l.text === "string" && l.text.trim() !== "");
  const rows: ReactNode[] = evidence.map((l, i) => (
    <View key={`${i}|${l.text}`} style={{ paddingHorizontal: tokens.space.gutter, paddingVertical: 11, gap: 2 }} testID="gf-why-line">
      <Text variant="body">{l.text}</Text>
      <SourceLine source={l.source} checked={l.when} href={l.href} />
    </View>
  ));
  return (
    <Sheet open={open} title={level === "likely" ? `Why it may suit ${name.toLowerCase()}?` : `Why good for ${name.toLowerCase()}?`} onClose={onClose} inline={inline} grouped loading={state === "loading"}>
      {state === "error" ? (
        <SheetError title="Couldn't load the evidence" onRetry={onRetry} />
      ) : (
        <View style={{ gap: 12, paddingTop: 8 }}>
          {offlineAt ? <OfflineBar text={`You're offline. Showing what was saved at ${offlineAt}.`} onRetry={onRetry} /> : null}
          {level === "likely" ? <Text variant="body" color="text-2" style={pad}>May suit. We haven't confirmed this yet.</Text> : null}
          {rows.length ? <GroupedList inset={tokens.space.gutter}>{rows}</GroupedList> : <Text variant="body" color="text-2" style={pad}>No evidence to show yet.</Text>}
          <Text variant="footnote" color="text-muted" style={pad}>{GOOD_FOR_WHY_FOOTER}</Text>
          {onNotRight ? (
            <View style={[pad, { gap: 8 }]}>
              {failed ? <Text variant="footnote" color="text-2">Couldn't send. Try again.</Text> : null}
              <Button kind="tinted" full disabled={done} onPress={tap}>{sentNow ? "Thanks. We'll check this." : sendingNow ? "Sending…" : "Not right"}</Button>
            </View>
          ) : null}
        </View>
      )}
    </Sheet>
  );
}
