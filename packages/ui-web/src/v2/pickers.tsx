import { useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from "react";
import { Icon, Text, type IconName } from "./base";
import { Field, Notice } from "./controls";
import { Sheet } from "./structure";

/* The day picker and the area picker (UI plan row pui36). Two sheets that Explore opens: "Pick a day" on the time
 * switch, and "Westlands · change" under the large title (UI plan 2.1 steps 1 and 3, E20 and E21).
 * They fetch nothing. The screen passes in the days, the areas and whether location is on, and gets one call back
 * when a choice is made. Each sheet is a short list of radio rows in the kit's grouped look; the chosen row has a
 * tick. A past day is refused with a reason, never hidden. "All of the city" is always there. With location off,
 * "Near me" says why and how to turn it on. Names and props match the phone kit (a test checks it).
 * Keyboard: Tab enters a list once, the arrow keys, Home and End move between rows, Enter or Space chooses, Esc closes.
 * Styles are inline from the kit's colour and space variables, so these two sheets add nothing to v2.css. */

/* ---------------- shared words and types ---------------- */

export type PickerDay = {
  /** The city date, e.g. "2026-12-05". The screen works the days out in city time. */
  date: string;
  /** The day as it reads, e.g. "Sat 5 Dec". */
  label: string;
  /** A second line, e.g. "Today" or "Tomorrow". */
  hint?: string;
  /** Already over. It stays in the list with a reason, and a click on it is refused. */
  past?: boolean;
};

export type PickerArea = {
  id: string;
  name: string;
  /** A second line, e.g. "14 things on tonight". */
  hint?: string;
};

/** What the person chose: near them, one area, or the whole city. */
export type AreaChoice = { kind: "near" } | { kind: "area"; id: string } | { kind: "city" };

/**
 * Where location stands. "on": allowed, Near me works. "ask": not asked yet, a click on Near me goes to the screen, which
 * shows the consent card. "off": refused or switched off, so Near me says why and how to turn it on.
 */
export type LocationPermission = "on" | "ask" | "off";

/** Under this many areas there is no search field; from one more it appears. */
export const AREA_SEARCH_AFTER = 8;

export const PICKER_COPY = {
  dayTitle: "Pick a day",
  areaTitle: "Pick an area",
  pastHint: "Already passed",
  pastReason: "That day has passed. Pick today or a later day.",
  noDays: "No days to pick yet.",
  nearMe: "Near me",
  nearOn: "Closest to where you are",
  nearAsk: "Plansy asks you first",
  nearOff: "Location is off",
  offTitle: "Location is off, so Near me has nothing to go on",
  offHow: "Turn it on in your phone's Settings, under Plansy, then Location. Or pick an area.",
  turnOn: "Turn on",
  allOf: (city?: string) => (city ? `All of ${city}` : "All of the city"),
  allHint: "Everything, wherever it is",
  areasHeader: "Areas",
  searchLabel: "Search areas",
  noAreas: "No areas to pick yet.",
  noMatch: (q: string) => `No area called “${q}”.`,
} as const;

/* ---------------- one radio row, and the list that moves focus between rows ---------------- */

type RowProps = {
  title: string;
  sub?: string;
  icon?: IconName;
  selected: boolean;
  /** Greyed and refused, but still reachable so a person can hear why. */
  off?: boolean;
  testID: string;
  onPress: () => void;
};

type GroupProps = {
  label: string;
  /** Which row takes the tab stop to begin with (the chosen one, or the first that can be chosen). */
  start: number;
  rows: RowProps[];
};

/** The corner rounding the card gives its first and last rows (the card itself does not clip, so focus rings show). */
function corners(i: number, n: number): CSSProperties {
  const r = "var(--radius-md)";
  return { borderRadius: `${i === 0 ? r : "0"} ${i === 0 ? r : "0"} ${i === n - 1 ? r : "0"} ${i === n - 1 ? r : "0"}` };
}

/** The inset grouped card of radio rows. One tab stop; the arrow keys, Home and End move the focus. */
function Group({ label, start, rows }: GroupProps) {
  const refs = useRef<Array<HTMLButtonElement | null>>([]);
  const [stop, setStop] = useState(start);
  const n = rows.length;
  const tabStop = Math.min(stop, n - 1);
  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const at = refs.current.findIndex((el) => el === document.activeElement);
    if (at < 0) return;
    const to = e.key === "ArrowDown" || e.key === "ArrowRight" ? (at + 1) % n : e.key === "ArrowUp" || e.key === "ArrowLeft" ? (at - 1 + n) % n : e.key === "Home" ? 0 : e.key === "End" ? n - 1 : -1;
    if (to < 0) return;
    e.preventDefault();
    refs.current[to]?.focus();
  };
  return (
    <div role="radiogroup" aria-label={label} onKeyDown={onKey} style={{ margin: "0 var(--gutter)", background: "var(--sheet-row)", borderRadius: "var(--radius-md)" }}>
      {rows.map((r, i) => {
        const muted = r.off ? "var(--text-muted)" : "var(--text)";
        const tick = r.selected ? "var(--primary-text)" : "var(--text-2)";
        return (
          <button key={r.testID} ref={(el) => { refs.current[i] = el; }} type="button" role="radio" data-id={r.testID} aria-checked={r.selected} aria-disabled={r.off || undefined}
            aria-label={r.sub ? `${r.title}, ${r.sub}` : r.title} tabIndex={i === tabStop ? 0 : -1} onFocus={() => setStop(i)} onClick={r.onPress}
            style={{ display: "flex", alignItems: "center", gap: "var(--space-3)", width: "100%", minHeight: "calc(var(--space-cell-min) + 8px)", padding: "var(--space-2) var(--space-4)", textAlign: "left", position: "relative", ...corners(i, n) }}>
            {i > 0 ? <span aria-hidden style={{ position: "absolute", top: 0, right: 0, left: "var(--space-4)", height: "0.5px", background: "var(--hair)" }} /> : null}
            {r.icon ? <span aria-hidden style={{ display: "inline-flex", color: r.off ? "var(--text-muted)" : tick }}><Icon name={r.icon} size={20} /></span> : null}
            <span style={{ flex: 1, minWidth: 0, display: "grid" }}>
              <Text variant="body-lg" weight={r.selected ? 600 : undefined} style={{ color: muted }}>{r.title}</Text>
              {r.sub ? <Text variant="footnote" color="muted">{r.sub}</Text> : null}
            </span>
            {r.selected ? <span aria-hidden style={{ display: "inline-flex", color: "var(--primary-text)" }}><Icon name="check" size={20} /></span> : null}
          </button>
        );
      })}
    </div>
  );
}

const indent = (children: ReactNode) => <div style={{ margin: "0 var(--gutter)" }}>{children}</div>;
const stack: CSSProperties = { display: "grid", gap: "var(--space-3)", paddingBottom: "var(--space-4)" };
const pad: CSSProperties = { padding: "0 var(--gutter)" };

/* ---------------- day picker ---------------- */

export type DayPickerSheetProps = {
  open: boolean;
  onClose: () => void;
  /** The days to offer, in order, past ones included. */
  days: readonly PickerDay[];
  /** The day chosen now (its `date`), if any. */
  value?: string | null;
  /** Called with the day's `date` after a click on a day that has not passed. */
  onPick: (date: string) => void;
  /** Said when a past day is clicked. */
  pastReason?: string;
  title?: string;
  /** Draw in place instead of over the page (stories, tests). */
  inline?: boolean;
  /** Start with this past day already refused (stories, tests). */
  initialRefused?: string | null;
};

export function DayPickerSheet({ open, onClose, days, value = null, onPick, pastReason = PICKER_COPY.pastReason, title = PICKER_COPY.dayTitle, inline, initialRefused = null }: DayPickerSheetProps) {
  const [refused, setRefused] = useState<string | null>(initialRefused);
  // Shut, the sheet forgets a refusal (set while drawing, so it is gone before the next open).
  if (!open && refused !== null) setRefused(null);
  const shown = refused ? days.find((d) => d.date === refused && d.past) : undefined;
  const chosen = days.findIndex((d) => !d.past && d.date === value);
  const first = days.findIndex((d) => !d.past);
  const rows: RowProps[] = days.map((d) => ({
    testID: `day-${d.date}`, title: d.label, sub: d.past ? PICKER_COPY.pastHint : d.hint, selected: !d.past && d.date === value, off: d.past,
    onPress: () => {
      if (d.past) { setRefused(d.date); return; }
      setRefused(null);
      onPick(d.date);
    },
  }));
  return (
    <Sheet open={open} title={title} onClose={onClose} detent="large" grouped inline={inline} emptyText={PICKER_COPY.noDays}>
      {days.length === 0 ? null : (
        <div style={stack}>
          {shown ? indent(<Notice tone="warning" title={`${shown.label} is over`}>{pastReason}</Notice>) : null}
          <Group label={title} start={chosen >= 0 ? chosen : Math.max(first, 0)} rows={rows} />
        </div>
      )}
    </Sheet>
  );
}

/* ---------------- area picker ---------------- */

export type AreaPickerSheetProps = {
  open: boolean;
  onClose: () => void;
  /** The areas to offer, in order. */
  areas: readonly PickerArea[];
  /** What is chosen now. */
  value?: AreaChoice | null;
  /** Called with the choice after a click (not for Near me while location is off). */
  onPick: (choice: AreaChoice) => void;
  /** Where location stands (see LocationPermission). */
  location: LocationPermission;
  /** Called when the person clicks Turn on, while location is off. */
  onTurnOn?: () => void;
  /** The city's name, so the last choice reads "All of Nairobi". */
  city?: string;
  /** How to turn location on, in the words of this phone or browser. */
  howToTurnOn?: string;
  title?: string;
  /** Draw in place instead of over the page (stories, tests). */
  inline?: boolean;
  /** Start with this search typed in (stories, tests). */
  initialQuery?: string;
};

export function AreaPickerSheet({ open, onClose, areas, value = null, onPick, location, onTurnOn, city, howToTurnOn = PICKER_COPY.offHow, title = PICKER_COPY.areaTitle, inline, initialQuery = "" }: AreaPickerSheetProps) {
  const [query, setQuery] = useState(initialQuery);
  // Shut, the sheet forgets what was typed.
  if (!open && query !== initialQuery) setQuery(initialQuery);
  const q = query.trim().toLowerCase();
  const searchable = areas.length > AREA_SEARCH_AFTER;
  const list = useMemo(() => (searchable && q ? areas.filter((a) => a.name.toLowerCase().includes(q)) : areas), [areas, q, searchable]);
  const off = location === "off";
  const where: RowProps[] = [
    {
      testID: "area-near", icon: "navigation-arrow", title: PICKER_COPY.nearMe, sub: off ? PICKER_COPY.nearOff : location === "ask" ? PICKER_COPY.nearAsk : PICKER_COPY.nearOn,
      selected: !off && value?.kind === "near", off,
      onPress: () => { if (!off) onPick({ kind: "near" }); },
    },
    { testID: "area-city", icon: "globe-hemisphere-east", title: PICKER_COPY.allOf(city), sub: PICKER_COPY.allHint, selected: value?.kind === "city", onPress: () => onPick({ kind: "city" }) },
  ];
  const rows: RowProps[] = list.map((a) => ({
    testID: `area-${a.id}`, title: a.name, sub: a.hint, selected: value?.kind === "area" && value.id === a.id, onPress: () => onPick({ kind: "area", id: a.id }),
  }));
  const chosenArea = rows.findIndex((r) => r.selected);
  const whereStart = value?.kind === "city" ? 1 : off ? 1 : 0;
  return (
    <Sheet open={open} title={title} onClose={onClose} detent="large" grouped inline={inline}>
      <div style={stack}>
        <Group label="Where" start={whereStart} rows={where} />
        {off ? indent(<Notice tone="info" icon="map-pin" title={PICKER_COPY.offTitle} action={onTurnOn ? PICKER_COPY.turnOn : undefined} onAction={onTurnOn}>{howToTurnOn}</Notice>) : null}
        {areas.length === 0 ? (
          <Text variant="body" color="muted" as="p" style={pad}>{PICKER_COPY.noAreas}</Text>
        ) : (
          <>
            <Text variant="footnote" color="muted" weight={600} as="h3" style={pad}>{PICKER_COPY.areasHeader}</Text>
            {searchable ? (
              <div style={pad}>
                <Field label={PICKER_COPY.searchLabel} hideLabel icon="magnifying-glass" placeholder={PICKER_COPY.searchLabel} type="search" autoComplete="off" value={query} onChange={(e) => setQuery(e.target.value)} />
              </div>
            ) : null}
            {rows.length === 0 ? (
              <Text variant="body" color="muted" as="p" style={pad}>{PICKER_COPY.noMatch(query.trim())}</Text>
            ) : (
              <Group label={PICKER_COPY.areasHeader} start={Math.max(chosenArea, 0)} rows={rows} />
            )}
          </>
        )}
      </div>
    </Sheet>
  );
}
