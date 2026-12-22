/**
 * A guest's taps on the plan page. A vote or an in/out answer is marked at once and sent in turn; if the
 * save fails, the mark goes and the page shows what the server last said. Every change waits for the one
 * before it, because each answer carries the whole plan card and two at once could land out of order.
 */
import type { GuestCard, GuestOption, VoteValue } from "./contract";

export type Choice =
  | { kind: "vote"; pitchId: string; value: VoteValue }
  | { kind: "answer"; state: "in" | "out" };

/** Taps with the same key are one choice: a newer one replaces an older one that has not been sent. */
export function choiceKey(c: Choice, mode: GuestCard["mode"]): string {
  if (c.kind === "answer") return "answer";
  return mode === "simple" ? "pick" : `vote:${c.pitchId}`;
}

/** The answer still being saved, if any. */
export function savingAnswer(saving: readonly Choice[]): "in" | "out" | null {
  return saving.reduce<"in" | "out" | null>((state, c) => (c.kind === "answer" ? c.state : state), null);
}

/** The places as the guest has just marked them. Counts stay as the server last gave them. */
export function markedOptions(card: Pick<GuestCard, "mode" | "options" | "you">, saving: readonly Choice[]): GuestOption[] {
  let options = card.options;
  // Simple mode: someone who said they can't make it has no pick.
  if (card.mode === "simple" && card.you?.state === "out") options = options.map((o) => ({ ...o, picked: false }));
  for (const c of saving) {
    if (card.mode === "simple") {
      if (c.kind === "vote") options = options.map((o) => ({ ...o, picked: o.pitchId === c.pitchId }));
      else if (c.state === "out") options = options.map((o) => ({ ...o, picked: false }));
    } else if (c.kind === "vote") {
      options = options.map((o) => (o.pitchId === c.pitchId ? { ...o, mine: c.value } : o));
    }
  }
  return options;
}

export function writeQueue(onSaving: (saving: Choice[]) => void) {
  let tail: Promise<unknown> = Promise.resolve();
  let open = 0;
  let version = 0;
  let next = 0;
  const saving = new Map<string, { id: number; choice: Choice }>();
  const emit = () => onSaving([...saving.values()].map((v) => v.choice));

  /** Runs `work` after every change before it. */
  function run<T>(work: () => Promise<T>): Promise<T> {
    open++;
    version++;
    const done = tail.then(work).finally(() => {
      open--;
      version++;
    });
    tail = done.catch(() => undefined);
    return done;
  }

  return {
    run,
    /** `send` saves the choice and handles its own failure. */
    choose(key: string, choice: Choice, send: () => Promise<void>): Promise<void> {
      const held = saving.get(key)?.choice;
      if (held && JSON.stringify(held) === JSON.stringify(choice)) return Promise.resolve(); // the same tap again
      const id = ++next;
      saving.delete(key); // the newest tap goes last
      saving.set(key, { id, choice });
      emit();
      const latest = () => saving.get(key)?.id === id;
      return run(async () => {
        if (!latest()) return; // replaced before it was sent
        try {
          await send();
        } finally {
          if (latest()) {
            saving.delete(key);
            emit();
          }
        }
      });
    },
    idle: () => open === 0,
    /** Moves whenever a change starts or ends: a read that began before one is out of date. */
    version: () => version,
  };
}
