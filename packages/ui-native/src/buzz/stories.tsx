// Gallery stories for the buzz label and sheet (B46), one per state, in the gallery's Story shape. To show them
// in the gallery (and so in its snapshot and a11y tests), add `...buzzStories` to the gallery stories (src/gallery).
import type { ReactNode } from "react";
import { BuzzLine, BuzzPill, BuzzSheet } from "./Buzz";
import { BUZZ_STATES } from "./states";

export type BuzzStory = { id: string; group: string; title: string; notes?: string; render: () => ReactNode };

export const buzzStories: BuzzStory[] = BUZZ_STATES.map((s) => ({
  id: `buzz-${s.id}`,
  group: "Buzz",
  title: s.title,
  notes: s.text ? undefined : "No label, no line and no sheet. Never \"0 mentions\" or a placeholder.",
  render: () => (
    <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
      <BuzzPill text={s.text} />
      <BuzzLine text={s.text} onOpen={() => {}} />
      <BuzzSheet sheet={s.sheet} open inline onClose={() => {}} ticketHref={s.ticketHref} />
    </div>
  ),
}));
