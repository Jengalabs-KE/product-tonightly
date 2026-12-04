import { useState, type ReactNode } from "react";
import { BUZZ_STATES } from "../buzz/states";
import { BuzzLine, BuzzPill, BuzzSheet } from "./buzz";
import { GoodForChips, type GoodForId } from "./goodFor";

/* Stories for the good-for chip row and the buzz parts: one per part per state. Fixtures only (made-up
 * places and sources). Kept in their own file; add them to a gallery next to `stories` when a screen needs them. */

/** The same shape as `Story` in stories.tsx (the tests check it), written here so the build does not pull that file in. */
type Story = { id: string; component: string; state: string; render: () => ReactNode };

const s = (component: string, state: string, render: () => ReactNode): Story => ({ id: `${component}-${state}`, component, state, render });
const noop = () => undefined;

/** A chip row that keeps its own state, so a story can be clicked in a preview. */
function Chips({ value = [], groupSize, sheet }: { value?: GoodForId[]; groupSize?: number; sheet?: boolean }) {
  const [ids, setIds] = useState<GoodForId[]>(value);
  const [size, setSize] = useState<number | undefined>(groupSize);
  return <GoodForChips value={ids} onChange={setIds} groupSize={size} onGroupSize={setSize} inline initialSheetOpen={sheet} />;
}

export const goodForBuzzStories: Story[] = [
  ...BUZZ_STATES.map((st) => s("BuzzPill", st.id, () => <BuzzPill text={st.text} testID="buzz-pill" />)),
  // A dark block stands in for a photo (no picture is loaded).
  s("BuzzPill", "on-photo", () => (
    <div style={{ height: 120, borderRadius: "var(--radius-lg)", padding: 12, background: "var(--color-neutral-grey-800)" }}>
      <BuzzPill text={BUZZ_STATES.find((st) => st.id === "hot")!.text} onPhoto testID="buzz-pill" />
    </div>
  )),
  ...BUZZ_STATES.map((st) => s("BuzzLine", st.id, () => <BuzzLine text={st.text} onOpen={noop} />)),
  ...BUZZ_STATES.map((st) => s("BuzzSheet", st.id, () => <BuzzSheet sheet={st.sheet} open inline onClose={noop} ticketHref={st.ticketHref} />)),

  s("GoodFor", "none", () => <Chips />),
  s("GoodFor", "one", () => <Chips value={["dates"]} />),
  s("GoodFor", "several", () => <Chips value={["dates", "sundowners", "budget"]} />),
  s("GoodFor", "groups-sheet", () => <Chips sheet />),
  s("GoodFor", "groups-on", () => <Chips value={["groups"]} groupSize={6} />),
  s("GoodFor", "min", () => <Chips groupSize={2} sheet />),
  s("GoodFor", "max", () => <Chips groupSize={20} sheet />),
];
