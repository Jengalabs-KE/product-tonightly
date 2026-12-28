/**
 * The keyboard for a group of choice cards (role="radio"): Tab reaches the group once, at the picked
 * card; the arrows move to the next card that is open and pick it, round both ends. With Alt, Ctrl or
 * Cmd held the arrows are the browser's own (Alt+Left goes back).
 */
import type { KeyboardEvent } from "react";

/** True while a key that makes a browser shortcut is held. */
export const heldKey = (e: KeyboardEvent) => e.altKey || e.ctrlKey || e.metaKey;

export function onRadioKeys(e: KeyboardEvent<HTMLElement>) {
  const step = e.key === "ArrowDown" || e.key === "ArrowRight" ? 1 : e.key === "ArrowUp" || e.key === "ArrowLeft" ? -1 : 0;
  if (!step || heldKey(e)) return;
  const cards = [...e.currentTarget.querySelectorAll<HTMLButtonElement>('[role="radio"]:not(:disabled)')];
  const at = cards.indexOf(e.target as HTMLButtonElement);
  if (at < 0) return;
  e.preventDefault();
  const to = cards[(at + step + cards.length) % cards.length]!;
  to.focus();
  to.click();
}

/** The one card Tab stops on: the picked one, or the first while nothing is picked. */
export const radioTab = (on: boolean, nonePicked: boolean, first: boolean) => (on || (nonePicked && first) ? 0 : -1);
