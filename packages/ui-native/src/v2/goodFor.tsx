import { useState } from "react";
import { Pressable, ScrollView, View } from "react-native";
import { Button, Icon, Text, type IconName } from "./base";
import { Sheet } from "./structure";
import { tokens } from "./tokens";
import { useTheme } from "./theme";

/* Good-for chips (Explore, UI plan 2.1 step 6): one scrolling row of 8 occasions under a small "Good for" label.
 * One tap filters, a second tap clears it; several can be on. The chosen look is the kit's one chip-selected
 * look (design/prototype-v2/KIT.md "Selected"): ink fill, light text and a tick. "Groups" first asks how many.
 * The kit decides nothing else: it reports the ids, the screen filters. */

export type GoodForId = "dates" | "groups" | "kids" | "after-work" | "sundowners" | "birthdays" | "outdoors" | "budget";
export type GoodForOption = { id: GoodForId; label: string };

/** The 8 occasions, in the order the row shows them. */
export const GOOD_FOR: readonly GoodForOption[] = [
  { id: "dates", label: "Dates" },
  { id: "groups", label: "Groups" },
  { id: "kids", label: "Kids" },
  { id: "after-work", label: "After work" },
  { id: "sundowners", label: "Sundowners" },
  { id: "birthdays", label: "Birthdays" },
  { id: "outdoors", label: "Outdoors" },
  { id: "budget", label: "On a budget" },
];

/** The Groups stepper: 2 to 20 people, starting at 4. */
export const GROUP_SIZE = { min: 2, max: 20, start: 4 } as const;

const clampSize = (n: number) => Math.min(GROUP_SIZE.max, Math.max(GROUP_SIZE.min, Math.round(n)));
const sizeOrNull = (n: number | null | undefined) => (typeof n === "number" && Number.isFinite(n) ? clampSize(n) : null);

/** The smallest tap target (44 by 44), from the tokens. */
const HIT = tokens.space["cell-min"];

export type GoodForChipsProps = {
  /** The chosen occasion ids. */
  value: readonly GoodForId[];
  /** Called with the new list after a tap (the tapped id added at the end, or taken out). */
  onChange: (ids: GoodForId[]) => void;
  /** How many people "Groups" is set to, if any. The chip then reads "Groups of 6". The screen must pass a whole
   * number from 2 to 20: any other number is clamped and rounded for display only (50 reads "Groups of 20")
   * and onGroupSize is not called, so the chip would show a number the screen does not hold. A value that is
   * not a finite number reads plain "Groups". */
  groupSize?: number | null;
  /** Called with the number when the person taps Done in the "How many of you?" sheet. */
  onGroupSize?: (n: number) => void;
  /** The small label over the row, and the row's name for screen readers. */
  label?: string;
  /** Draw the stepper sheet in place instead of over the screen (stories, tests). */
  inline?: boolean;
  /** Start with the stepper sheet open (stories, tests). */
  initialSheetOpen?: boolean;
};

export function GoodForChips({ value, onChange, groupSize, onGroupSize, label = "Good for", inline, initialSheetOpen = false }: GoodForChipsProps) {
  const theme = useTheme();
  const c = theme.colors;
  const size = sizeOrNull(groupSize);
  const [open, setOpen] = useState(initialSheetOpen);
  const [n, setN] = useState<number>(size ?? GROUP_SIZE.start);

  const tap = (id: GoodForId) => {
    const on = value.includes(id);
    if (id === "groups" && !on) {
      // Groups asks how many first; the chip turns on only with Done.
      setN(size ?? GROUP_SIZE.start);
      setOpen(true);
      return;
    }
    onChange(on ? value.filter((x) => x !== id) : [...value, id]);
  };

  const done = () => {
    setOpen(false);
    onGroupSize?.(n);
    onChange(value.includes("groups") ? [...value] : [...value, "groups"]);
  };

  return (
    <View role="group" aria-label={label} style={{ gap: 4 }}>
      <Text variant="footnote" color="text-muted" style={{ paddingHorizontal: tokens.space.gutter }}>{label}</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingHorizontal: tokens.space.gutter }}>
        {GOOD_FOR.map((o) => {
          const on = value.includes(o.id);
          const text = o.id === "groups" && on && size ? `Groups of ${size}` : o.label;
          return (
            <Pressable key={o.id} role="button" aria-selected={on} aria-label={text} testID={`good-for-${o.id}`} onPress={() => tap(o.id)}
              style={{ minHeight: HIT, minWidth: HIT, justifyContent: "center" }}>
              <View style={{ height: 34, paddingHorizontal: 14, borderRadius: tokens.radius.pill, flexDirection: "row", alignItems: "center", gap: 6, backgroundColor: on ? c.text : c.fill }}>
                {on ? <Icon name="check" size={16} color={c.bg} /> : null}
                <Text variant={on ? "label" : "body"} color={on ? "bg" : "text"}>{text}</Text>
              </View>
            </Pressable>
          );
        })}
      </ScrollView>
      <Sheet open={open} title="How many of you?" onClose={() => setOpen(false)} inline={inline}>
        <View style={{ alignItems: "center", gap: 20, paddingHorizontal: tokens.space.gutter, paddingTop: 16 }}>
          {/* A 44-high row holds the buttons whole (so every tap point is inside its parent); the 36 pill is drawn behind them. */}
          <View role="group" aria-label="Group size" style={{ height: HIT, flexDirection: "row", alignItems: "center" }}>
            <View aria-hidden pointerEvents="none" style={{ position: "absolute", left: 4, right: 4, top: (HIT - 36) / 2, height: 36, borderRadius: tokens.radius.pill, backgroundColor: c.fill }} />
            <StepButton label="One fewer" icon="minus" off={n <= GROUP_SIZE.min} onPress={() => setN((v) => clampSize(v - 1))} />
            <View accessible aria-label={`${n} people`} aria-live="polite" style={{ minWidth: 28, alignItems: "center" }}>
              <Text variant="headline" style={{ fontVariant: ["tabular-nums"], textAlign: "center" }}>{String(n)}</Text>
            </View>
            <StepButton label="One more" icon="plus" off={n >= GROUP_SIZE.max} onPress={() => setN((v) => clampSize(v + 1))} />
          </View>
          <Button full onPress={done}>Done</Button>
        </View>
      </Sheet>
    </View>
  );
}

/** A stepper button: 44 by 44 whole, inside the 44-high row, over the 36 pill. Off at the limit. */
function StepButton({ label, icon, off, onPress }: { label: string; icon: IconName; off: boolean; onPress: () => void }) {
  const theme = useTheme();
  return (
    <Pressable role="button" aria-label={label} aria-disabled={off} disabled={off} onPress={onPress}
      style={{ width: HIT, height: HIT, alignItems: "center", justifyContent: "center" }}>
      <Icon name={icon} size={16} color={off ? theme.colors["text-muted"] : theme.colors.text} />
    </Pressable>
  );
}
