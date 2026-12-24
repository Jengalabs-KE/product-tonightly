/** What has been sent from the night screens, per account and plan. Kept in memory only, and forgotten at sign-out. */
import type { NightView } from "@tonightly/contracts";
import { forgetWithPerson } from "@/src/shell/personMemory";

export interface Sent {
  hereBusy: boolean;
  hereError: string | null;
  /** Counts the answers to sends; `latest` is the newest one. */
  answers: number;
  latest: NightView | null;
  /** Counts the "We're here" sends, so an old one that ends late says nothing about a newer one. */
  tries: number;
}

const NOTHING_SENT: Sent = { hereBusy: false, hereError: null, answers: 0, latest: null, tries: 0 };
const sent = new Map<string, Sent>();
const listeners = new Set<() => void>();
let forgotten = 0;

export const sentFor = (key: string) => sent.get(key) ?? NOTHING_SENT;
export function note(key: string, change: Partial<Sent>) {
  sent.set(key, { ...sentFor(key), ...change });
  listeners.forEach((l) => l());
}
export const listen = (l: () => void) => {
  listeners.add(l);
  return () => void listeners.delete(l);
};
/** Forgets every send: at sign-out, and in tests (made-up plan ids repeat). */
export function forgetNightSends(): void {
  forgotten++;
  sent.clear();
}
forgetWithPerson(forgetNightSends);
/** Take one when a send starts: false once everything was forgotten, so an answer that comes later is not kept. */
export function stillKept(): () => boolean {
  const at = forgotten;
  return () => at === forgotten;
}
