/**
 * "Not for me" (M7-06): the card is hidden on this phone until the app closes, for the person who is signed in.
 * Nothing is sent: the feeds have no route for it yet, so nothing here may say it is remembered.
 */
import { useSyncExternalStore } from "react";
import { forgetWithPerson } from "@/src/shell/personMemory";

const hidden = new Set<string>();
const listeners = new Set<() => void>();
let person: string | null = null;
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => void listeners.delete(l);
};
const tell = () => listeners.forEach((l) => l());

export const notForMe = {
  hide(key: string) {
    hidden.add(key);
    tell();
  },
  undo(key: string) {
    hidden.delete(key);
    tell();
  },
  /** Someone else on this phone starts with nothing hidden. */
  forPerson(who: string) {
    if (person !== null && person !== who && hidden.size) {
      hidden.clear();
      tell();
    }
    person = who;
  },
};

forgetWithPerson(() => {
  hidden.clear();
  tell();
});

export function useNotForMe(key: string): boolean {
  return useSyncExternalStore(subscribe, () => hidden.has(key), () => false);
}
