import { useEffect, useRef, useState } from "react";
import { Button, Icon, type IconName } from "./base";
import { Sheet } from "./structure";

/* Good-for chips (Explore, UI plan 2.1 step 6): one scrolling row of 8 occasions under a small "Good for" label.
 * One tap filters, a second tap clears it; several can be on. The chosen look is the kit's one chip-selected
 * look (design/prototype-v2/KIT.md "Selected"): ink fill, light text and a tick. "Groups" first asks how many.
 * The kit decides nothing else: it reports the ids, the screen filters. Styles: the .gf- block in v2.css. */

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
  /** Draw the stepper sheet in place instead of over the page (stories, tests). */
  inline?: boolean;
  /** Start with the stepper sheet open (stories, tests). */
  initialSheetOpen?: boolean;
};

export function GoodForChips({ value, onChange, groupSize, onGroupSize, label = "Good for", inline, initialSheetOpen = false }: GoodForChipsProps) {
  const size = sizeOrNull(groupSize);
  const [open, setOpen] = useState(initialSheetOpen);
  const [n, setN] = useState<number>(size ?? GROUP_SIZE.start);
  const groupsChip = useRef<HTMLButtonElement>(null);
  const wasOpen = useRef(initialSheetOpen);

  // When the sheet closes (Done, Esc, the close button or the dimmed area), focus goes back to the Groups chip.
  useEffect(() => {
    if (wasOpen.current && !open) groupsChip.current?.focus();
    wasOpen.current = open;
  }, [open]);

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
    <div className="gf-wrap" role="group" aria-label={label}>
      <span className="gf-label t-footnote" aria-hidden="true">{label}</span>
      <div className="gf-row">
        {GOOD_FOR.map((o) => {
          const on = value.includes(o.id);
          const groups = o.id === "groups";
          const text = groups && on && size ? `Groups of ${size}` : o.label;
          return (
            <button key={o.id} ref={groups ? groupsChip : undefined} type="button" className={on ? "gf-chip on" : "gf-chip"} aria-pressed={on}
              aria-haspopup={groups && !on ? "dialog" : undefined} data-id={o.id} onClick={() => tap(o.id)}>
              <span className={on ? "gf-pill t-label" : "gf-pill t-body"}>
                {on ? <Icon name="check" size={16} /> : null}
                {text}
              </span>
            </button>
          );
        })}
      </div>
      <Sheet open={open} title="How many of you?" onClose={() => setOpen(false)} inline={inline}>
        <div className="gf-sheet">
          <div className="gf-stp" role="group" aria-label="Group size">
            <StepButton label="One fewer" icon="minus" off={n <= GROUP_SIZE.min} onClick={() => setN((v) => clampSize(v - 1))} />
            <span className="gf-val t-headline" aria-live="polite" aria-atomic="true">{n}<span className="gf-sr"> people</span></span>
            <StepButton label="One more" icon="plus" off={n >= GROUP_SIZE.max} onClick={() => setN((v) => clampSize(v + 1))} />
          </div>
          <Button full onClick={done}>Done</Button>
        </div>
      </Sheet>
    </div>
  );
}

/** A stepper button: it looks 32 wide inside the 36 pill, and takes taps on 44 by 44. Off at the limit (it keeps focus). */
function StepButton({ label, icon, off, onClick }: { label: string; icon: IconName; off: boolean; onClick: () => void }) {
  return (
    <button type="button" className="gf-step" aria-label={label} aria-disabled={off} onClick={off ? undefined : onClick}>
      <Icon name={icon} size={16} />
    </button>
  );
}
