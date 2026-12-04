import { useMemo, useState, type ReactNode } from "react";
import { Pressable, View } from "react-native";
import { Icon, Text, type IconName } from "./base";
import { Field, Notice } from "./controls";
import { useHaptics } from "./haptics";
import { Sheet } from "./structure";
import { tokens } from "./tokens";
import { useTheme } from "./theme";

/* The day picker and the area picker (UI plan row pui36). Two sheets that Explore opens: "Pick a day" on the time
 * switch, and "Westlands · change" under the large title (UI plan 2.1 steps 1 and 3, E20 and E21).
 * They fetch nothing. The screen passes in the days, the areas and whether location is on, and gets one call back
 * when a choice is made. Each sheet is a short list of radio rows in the kit's grouped look; the chosen row has a
 * tick. A past day is refused with a reason, never hidden. "All of the city" is always there. With location off,
 * "Near me" says why and how to turn it on. Names and props match the web kit (a test checks it). */

/* ---------------- shared words and types ---------------- */

export type PickerDay = {
  /** The city date, e.g. "2026-12-05". The screen works the days out in city time. */
  date: string;
  /** The day as it reads, e.g. "Sat 5 Dec". */
  label: string;
  /** A second line, e.g. "Today" or "Tomorrow". */
  hint?: string;
  /** Already over. It stays in the list with a reason, and a tap on it is refused. */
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
 * Where location stands. "on": allowed, Near me works. "ask": not asked yet, a tap on Near me goes to the screen, which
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

const space = tokens.space;
const HIT = space["cell-min"];

/* ---------------- one radio row ---------------- */

type RowProps = {
  title: string;
  sub?: string;
  icon?: IconName;
  selected: boolean;
  /** Greyed and refused, but still reachable so a person can hear why. */
  off?: boolean;
  first?: boolean;
  testID: string;
  onPress: () => void;
};

function Row({ title, sub, icon, selected, off, first, testID, onPress }: RowProps) {
  const c = useTheme().colors;
  return (
    <View style={{ borderTopWidth: first ? 0 : 0.5, borderTopColor: c.hair }}>
      <Pressable role="radio" testID={testID} aria-checked={selected} aria-disabled={off || undefined} aria-label={sub ? `${title}, ${sub}` : title} onPress={onPress}
        style={{ minHeight: HIT + 8, flexDirection: "row", alignItems: "center", gap: space[3], paddingHorizontal: space[4], paddingVertical: space[2] }}>
        {icon ? <Icon name={icon} size={20} color={off ? c["text-muted"] : selected ? c["primary-text"] : c["text-2"]} /> : null}
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text variant="body-lg" color={off ? "text-muted" : "text"} weight={selected ? 600 : undefined}>{title}</Text>
          {sub ? <Text variant="footnote" color="text-muted">{sub}</Text> : null}
        </View>
        {selected ? <Icon name="check" size={20} color={c["primary-text"]} /> : null}
      </Pressable>
    </View>
  );
}

/** The inset grouped card the rows sit in: the kit's list look, named as a radio group. */
function Group({ label, children }: { label: string; children: ReactNode }) {
  const c = useTheme().colors;
  return (
    <View role="radiogroup" aria-label={label} style={{ marginHorizontal: space.gutter, backgroundColor: c["sheet-row"], borderRadius: tokens.radius.md, overflow: "hidden" }}>
      {children}
    </View>
  );
}

/* ---------------- day picker ---------------- */

export type DayPickerSheetProps = {
  open: boolean;
  onClose: () => void;
  /** The days to offer, in order, past ones included. */
  days: readonly PickerDay[];
  /** The day chosen now (its `date`), if any. */
  value?: string | null;
  /** Called with the day's `date` after a tap on a day that has not passed. */
  onPick: (date: string) => void;
  /** Said when a past day is tapped. */
  pastReason?: string;
  title?: string;
  /** Draw in place instead of over the screen (stories, tests). */
  inline?: boolean;
  /** Start with this past day already refused (stories, tests). */
  initialRefused?: string | null;
};

export function DayPickerSheet({ open, onClose, days, value = null, onPick, pastReason = PICKER_COPY.pastReason, title = PICKER_COPY.dayTitle, inline, initialRefused = null }: DayPickerSheetProps) {
  const play = useHaptics();
  const [refused, setRefused] = useState<string | null>(initialRefused);
  // Shut, the sheet forgets a refusal (set while drawing, so it is gone before the next open).
  if (!open && refused !== null) setRefused(null);
  const shown = refused ? days.find((d) => d.date === refused && d.past) : undefined;
  return (
    <Sheet open={open} title={title} onClose={onClose} detent="large" grouped inline={inline} emptyText={PICKER_COPY.noDays}>
      {days.length === 0 ? null : (
        <View style={{ gap: space[3], paddingBottom: space[4] }}>
          {shown ? <View style={{ marginHorizontal: space.gutter }}><Notice tone="warning" title={`${shown.label} is over`}>{pastReason}</Notice></View> : null}
          <Group label={title}>
            {days.map((d, i) => (
              <Row key={d.date} first={i === 0} testID={`day-${d.date}`} title={d.label} sub={d.past ? PICKER_COPY.pastHint : d.hint}
                selected={!d.past && d.date === value} off={d.past}
                onPress={() => {
                  if (d.past) {
                    play("warning");
                    setRefused(d.date);
                    return;
                  }
                  setRefused(null);
                  play("selection");
                  onPick(d.date);
                }} />
            ))}
          </Group>
        </View>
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
  /** Called with the choice after a tap (not for Near me while location is off). */
  onPick: (choice: AreaChoice) => void;
  /** Where location stands (see LocationPermission). */
  location: LocationPermission;
  /** Called when the person taps Turn on, while location is off. */
  onTurnOn?: () => void;
  /** The city's name, so the last choice reads "All of Nairobi". */
  city?: string;
  /** How to turn location on, in the words of this phone or browser. */
  howToTurnOn?: string;
  title?: string;
  /** Draw in place instead of over the screen (stories, tests). */
  inline?: boolean;
  /** Start with this search typed in (stories, tests). */
  initialQuery?: string;
};

export function AreaPickerSheet({ open, onClose, areas, value = null, onPick, location, onTurnOn, city, howToTurnOn = PICKER_COPY.offHow, title = PICKER_COPY.areaTitle, inline, initialQuery = "" }: AreaPickerSheetProps) {
  const play = useHaptics();
  const [query, setQuery] = useState(initialQuery);
  // Shut, the sheet forgets what was typed.
  if (!open && query !== initialQuery) setQuery(initialQuery);
  const q = query.trim().toLowerCase();
  const searchable = areas.length > AREA_SEARCH_AFTER;
  const list = useMemo(() => (searchable && q ? areas.filter((a) => a.name.toLowerCase().includes(q)) : areas), [areas, q, searchable]);
  const off = location === "off";
  const pick = (choice: AreaChoice) => {
    play("selection");
    onPick(choice);
  };
  return (
    <Sheet open={open} title={title} onClose={onClose} detent="large" grouped inline={inline}>
      <View style={{ gap: space[3], paddingBottom: space[4] }}>
        <Group label="Where">
          <Row first testID="area-near" icon="navigation-arrow" title={PICKER_COPY.nearMe} sub={off ? PICKER_COPY.nearOff : location === "ask" ? PICKER_COPY.nearAsk : PICKER_COPY.nearOn}
            selected={!off && value?.kind === "near"} off={off}
            onPress={() => {
              if (off) { play("warning"); return; }
              pick({ kind: "near" });
            }} />
          <Row testID="area-city" icon="globe-hemisphere-east" title={PICKER_COPY.allOf(city)} sub={PICKER_COPY.allHint} selected={value?.kind === "city"} onPress={() => pick({ kind: "city" })} />
        </Group>
        {off ? (
          <View style={{ marginHorizontal: space.gutter }}>
            <Notice tone="info" icon="map-pin" title={PICKER_COPY.offTitle} action={onTurnOn ? PICKER_COPY.turnOn : undefined} onAction={onTurnOn}>{howToTurnOn}</Notice>
          </View>
        ) : null}
        {areas.length === 0 ? (
          <Text variant="body" color="text-muted" style={{ paddingHorizontal: space.gutter }}>{PICKER_COPY.noAreas}</Text>
        ) : (
          <>
            <Text variant="footnote" color="text-muted" weight={600} style={{ paddingHorizontal: space.gutter }}>{PICKER_COPY.areasHeader}</Text>
            {searchable ? (
              <View style={{ paddingHorizontal: space.gutter }}>
                <Field label={PICKER_COPY.searchLabel} hideLabel icon="magnifying-glass" placeholder={PICKER_COPY.searchLabel} value={query} onChangeText={setQuery} returnKeyType="search" autoCorrect={false} />
              </View>
            ) : null}
            {list.length === 0 ? (
              <Text variant="body" color="text-muted" style={{ paddingHorizontal: space.gutter }}>{PICKER_COPY.noMatch(query.trim())}</Text>
            ) : (
              <Group label={PICKER_COPY.areasHeader}>
                {list.map((a, i) => (
                  <Row key={a.id} first={i === 0} testID={`area-${a.id}`} title={a.name} sub={a.hint} selected={value?.kind === "area" && value.id === a.id} onPress={() => pick({ kind: "area", id: a.id })} />
                ))}
              </Group>
            )}
          </>
        )}
      </View>
    </Sheet>
  );
}
