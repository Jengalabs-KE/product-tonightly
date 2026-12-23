/**
 * Every short run of quick taps, with saves that are fast, slow or failing, in both kinds of plan.
 * The queue and its rules are the real ones; the page's save step and the API's vote rules are copied
 * here in small (GuestApp.tsx `choose`; services `voteGuestPlan` and `answerGuestPlan`). Made-up names only.
 */
import { describe, expect, it } from "vitest";
import { choiceKey, markedOptions, overtaken, savedOn, writeQueue, type Choice } from "../_lib/guest/choices";
import type { GuestCard, VoteValue } from "../_lib/guest/contract";

type Mode = "simple" | "open";
type Card = Pick<GuestCard, "mode" | "options" | "you">;
type State = "invited" | "in" | "out";
type Guest = { state: State; pick: string | null; mine: Record<string, VoteValue> };

const PLACES = ["a", "b"];
const vote = (pitchId: string, value: VoteValue = "in"): Choice => ({ kind: "vote", pitchId, value });
const answer = (state: "in" | "out"): Choice => ({ kind: "answer", state });
const TAPS: Record<Mode, Choice[]> = {
  simple: [vote("a"), vote("b"), answer("out")],
  open: [vote("a"), vote("a", "pass"), vote("b"), answer("out"), answer("in")],
};

const cardOf = (mode: Mode, g: Guest | null): Card => ({
  mode,
  you: g ? { firstName: "Brian", state: g.state } : null,
  options: PLACES.map((p) => ({
    pitchId: p, name: `Test Kitchen ${p}`, meta: null, photoUrl: null, counts: null,
    mine: g && g.state !== "out" ? (g.mine[p] ?? null) : null,
    picked: g?.pick === p,
  })),
});

/** What the guest has asked for, taken tap by tap: what a fast line would have saved. */
function wanted(taps: Choice[]): Guest {
  const g: Guest = { state: "invited", pick: null, mine: {} };
  for (const c of taps) {
    if (c.kind === "answer") {
      g.state = c.state;
      if (c.state === "out") g.pick = null;
    } else {
      if (c.value === "in") g.state = "in";
    }
  }
  return g;
}

/** True when a Maybe or Pass comes while the guest is out: the API refuses it, at any speed. */
function refusedAtAnySpeed(taps: Choice[]): boolean {
  let out = false;
  for (const c of taps) {
    if (c.kind === "answer") out = c.state === "out";
    else if (c.value === "in") out = false;
    else if (out) return true;
  }
  return false;
}

const turn = () => new Promise<void>((r) => setImmediate(r));

/** How many saves to answer between two taps: none (slow), one, or all (fast). */
type Gap = 0 | 1 | "all";

async function play(mode: Mode, taps: Choice[], gaps: Gap[], fails: number) {
  let server: Guest | null = null;
  let shown: Card = cardOf(mode, null);
  let error: string | null = null;
  let saving: Choice[] = [];
  let sent = 0;
  const wire: (() => void)[] = [];
  const queue = writeQueue((s) => { saving = s; });
  const made: Choice[] = [];

  /** One change on the wire: answered when the test says so, and then saved or lost whole. */
  const call = (change: () => void) => new Promise<Card>((done, failed) => {
    const n = sent++;
    wire.push(() => {
      if (fails & (1 << n)) return failed(new Error("broke"));
      try { change(); done(cardOf(mode, server)); } catch (e) { failed(e as Error); }
    });
  });
  const join = () => call(() => { server ??= { state: "invited", pick: null, mine: {} }; });
  const save = (c: Choice) => call(() => {
    const g = server!;
    if (c.kind === "answer") {
      g.state = c.state;
      if (c.state === "out") g.pick = null;
      return;
    }
    if (g.state === "out" && c.value !== "in") throw Object.assign(new Error("refused"), { refused: true });
    if (mode === "simple") g.pick = c.pitchId;
    else g.mine[c.pitchId] = c.value;
    if (c.value === "in") g.state = "in";
  });

  const tap = (choice: Choice) => {
    // Only what the page offers: a marked vote does nothing, and a button that is not there cannot be tapped.
    const marked = markedOptions(shown, saving);
    const state = shown.you?.state ?? "invited";
    if (choice.kind === "vote") {
      const o = marked.find((x) => x.pitchId === choice.pitchId)!;
      if (mode === "simple" ? o.picked : o.mine === choice.value) return;
    } else if (mode === "simple") {
      if (state === "out" && !saving.some((c) => c.kind === "vote")) return;
    } else if (state === choice.state) return;
    made.push(choice);
    error = null;
    void queue.choose(choiceKey(choice, mode), choice, async (newer, replaced) => {
      const prev = shown;
      let joined: Card | null = null;
      try {
        if (!prev.you) joined = await join();
        shown = await save(choice).catch((e: unknown) => {
          if ((e as { refused?: boolean }).refused) throw e;
          const now = cardOf(mode, server);
          if (savedOn(now, choice)) return now;
          shown = now;
          joined = null;
          throw e;
        });
      } catch (e) {
        if (joined) shown = joined;
        if (replaced() || overtaken(mode, choice, newer())) return;
        // A Maybe or Pass from someone who is out is refused, or would have been: not an old failure.
        const refused = (e as { refused?: boolean }).refused || (server?.state === "out" && choice.kind === "vote" && choice.value !== "in");
        error = refused ? "refused" : "lost";
      }
    });
  };

  const answerSaves = async (many: number | "all") => {
    let left = many === "all" ? Infinity : many;
    await turn();
    while (left-- > 0 && wire.length) { wire.shift()!(); await turn(); }
  };

  for (const [i, c] of taps.entries()) {
    tap(c);
    await answerSaves(i === taps.length - 1 ? "all" : gaps[i]!);
  }
  await answerSaves("all");
  return { server: server as Guest | null, error, made, sent, waiting: saving.length };
}

function* sequences<T>(of: readonly T[], length: number): Generator<T[]> {
  if (length === 0) { yield []; return; }
  for (const first of of) for (const rest of sequences(of, length - 1)) yield [first, ...rest];
}

const sameAsWanted = (mode: Mode, server: Guest | null, taps: Choice[]): boolean => {
  const g = wanted(taps);
  if (!server || server.state !== g.state) return false;
  if (mode === "simple") {
    const last = taps.at(-1)!;
    return server.pick === (last.kind === "vote" ? last.pitchId : null);
  }
  const mine: Record<string, VoteValue> = {};
  for (const c of taps) if (c.kind === "vote") mine[c.pitchId] = c.value;
  return PLACES.every((p) => server.mine[p] === mine[p]);
};

const words = (taps: Choice[]) => taps.map((c) => (c.kind === "answer" ? c.state : `${c.value}:${c.pitchId}`)).join(" ");

describe.each(["simple", "open"] as const)("every order of quick taps, %s plan", (mode) => {
  it("with saves that work, fast or slow: the plan holds what was asked, with no error", async () => {
    const wrong = new Set<string>();
    for (const length of [2, 3, 4]) {
      for (const taps of sequences(TAPS[mode], length)) {
        for (const gaps of sequences<Gap>([0, 1, "all"], length - 1)) {
          const run = await play(mode, taps, gaps, 0);
          expect(run.waiting).toBe(0);
          if (!run.made.length || refusedAtAnySpeed(run.made)) continue;
          if (run.error || !sameAsWanted(mode, run.server, run.made)) wrong.add(`${words(run.made)} | gaps ${gaps}`);
        }
      }
    }
    expect([...wrong].slice(0, 10)).toEqual([]);
  }, 120_000);

  it("with saves that fail: no old failure stays over a page that holds what was asked", async () => {
    const stale = new Set<string>();
    for (const length of [2, 3]) {
      for (const taps of sequences(TAPS[mode], length)) {
        for (const gaps of sequences<Gap>([0, 1, "all"], length - 1)) {
          const seen = new Set<number>();
          // Every mix of saved and lost, over the changes this run really sends.
          for (let fails = 0; fails < 32; fails++) {
            const run = await play(mode, taps, gaps, fails);
            const key = fails & ((1 << run.sent) - 1);
            if (seen.has(key)) continue;
            seen.add(key);
            expect(run.waiting).toBe(0);
            if (run.error === "lost" && run.made.length && sameAsWanted(mode, run.server, run.made)) stale.add(`${words(run.made)} | gaps ${gaps} | lost ${key}`);
          }
        }
      }
    }
    expect([...stale].slice(0, 10)).toEqual([]);
  }, 120_000);
});
