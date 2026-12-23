/**
 * A guest's taps on the plan page. A vote or an in/out answer is marked at once and sent in turn; if the
 * save fails, the mark goes and the page shows what the server last said. Every change waits for the one
 * before it, because each answer carries the whole plan card and two at once could land out of order.
 */
import type { GuestCard, GuestOption, VoteValue } from "./contract";

export type Choice =
  | { kind: "vote"; pitchId: string; value: VoteValue }
  | { kind: "answer"; state: "in" | "out" };

/** Taps with the same key are one choice: a newer one replaces an older one that has not been sent (see `writeQueue`). */
export function choiceKey(c: Choice, mode: GuestCard["mode"]): string {
  if (c.kind === "answer") return "answer";
  return mode === "simple" ? "pick" : `vote:${c.pitchId}`;
}

/** The answer still being saved, if any. A later "In" on a place replaces it. */
export function savingAnswer(saving: readonly Choice[]): "in" | "out" | null {
  return saving.reduce<"in" | "out" | null>((state, c) => (c.kind === "answer" ? c.state : c.value === "in" ? null : state), null);
}

/**
 * True when a later tap, still waiting, settles what this one asked: if this one fails, say nothing.
 * One-tap plan: a pick and "can't" are one word, so any later tap. Open vote: an In on a place also
 * answers "are you coming?". A later tap on the same thing is the queue's own `replaced`.
 */
export function overtaken(mode: GuestCard["mode"], choice: Choice, newer: readonly Choice[]): boolean {
  if (mode === "simple") return newer.length > 0;
  return choice.kind === "answer" && newer.some((c) => c.kind === "vote" && c.value === "in");
}

/** True when the card already holds this choice. */
export function savedOn(card: Pick<GuestCard, "mode" | "options" | "you">, choice: Choice): boolean {
  if (choice.kind === "answer") return card.you?.state === choice.state;
  const option = card.options.find((o) => o.pitchId === choice.pitchId);
  return card.mode === "simple" ? option?.picked === true : option?.mine === choice.value;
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
    } else if (c.state === "out") {
      // "Can't make it" takes the In marks away, so In can be tapped again.
      options = options.map((o) => (o.mine === "in" ? { ...o, mine: null } : o));
    }
  }
  return options;
}

/** A tap the guest's "I'm coming" rides on. A one-tap pick is left out: a newer pick or "can't" says it all. */
const bringsIn = (c: Choice, key: string): boolean => (c.kind === "answer" ? c.state === "in" : c.value === "in" && key !== "pick");

export function writeQueue(onSaving: (saving: Choice[]) => void) {
  let tail: Promise<unknown> = Promise.resolve();
  let open = 0;
  let version = 0;
  let next = 0;
  /** Taps not yet answered, oldest first. */
  let saving: { id: number; key: string; choice: Choice }[] = [];
  /** The newest tap under each key. */
  const newest = new Map<string, number>();
  const emit = () => onSaving(saving.map((v) => v.choice));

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
    /**
     * `send` saves the choice and handles its own failure. `newer` gives the choices tapped after this one
     * that are still waiting; `replaced` says a newer tap on the same thing has taken its place.
     */
    choose(key: string, choice: Choice, send: (newer: () => Choice[], replaced: () => boolean) => Promise<void>): Promise<void> {
      // The same tap again, with nothing tapped since. After another tap it is a new word from the guest.
      const last = saving.at(-1);
      if (last && last.key === key && JSON.stringify(last.choice) === JSON.stringify(choice)) return Promise.resolve();
      const id = ++next;
      newest.set(key, id);
      // A newer tap takes an older one's place, except an "in" (In on a place, or "I'm coming"): it also
      // brings back a guest who said they can't, which a Maybe or Pass sent after it would need.
      saving = saving.filter((v) => v.key !== key || bringsIn(v.choice, key));
      saving.push({ id, key, choice });
      emit();
      return run(async () => {
        if (!saving.some((v) => v.id === id)) return; // replaced before it was sent
        try {
          await send(() => saving.filter((v) => v.id > id).map((v) => v.choice), () => newest.get(key) !== id);
        } finally {
          saving = saving.filter((v) => v.id !== id);
          emit();
        }
      });
    },
    /** A read outside the queue. Its result is dropped if a change was made or ended after it began. */
    read<T>(get: () => Promise<T>, use: (value: T) => void, failed: (e: unknown) => void = () => undefined): Promise<void> {
      const at = version;
      return get().then((value) => {
        if (version === at) use(value);
      }, failed);
    },
    idle: () => open === 0,
    /** Moves whenever a change starts or ends: a read that began before one is out of date. */
    version: () => version,
  };
}
