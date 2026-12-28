/**
 * What the row or card that was tapped already knows, so the page it opens draws its face or its photo at once and has
 * something to grow into (M6-09). Read only, never sent. Goes when the person leaves.
 */
import { forgetWithPerson } from "@/src/shell/personMemory";
import type { Take } from "./types";

export type TappedPerson = { id: string; name: string };
const people = new Map<string, TappedPerson>();
const takes = new Map<string, Take>();
forgetWithPerson(forgetTapped);

/** Also after a block or a delete: nothing that was just removed is drawn again. */
export function forgetTapped(): void {
  people.clear();
  takes.clear();
}

export const tapPerson = (p: TappedPerson): void => void people.set(p.id, p);
export const tappedPerson = (id: string): TappedPerson | null => people.get(id) ?? null;
export const tapTake = (t: Take): void => void takes.set(t.id, t);
export const tappedTake = (id: string): Take | null => takes.get(id) ?? null;
