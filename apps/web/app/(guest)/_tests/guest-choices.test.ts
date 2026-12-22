/** A guest's taps: marked at once, sent one at a time, and put back when a save fails. Made-up names only. */
import { describe, expect, it, vi } from "vitest";
import { choiceKey, markedOptions, savedOn, savingAnswer, writeQueue, type Choice } from "../_lib/guest/choices";
import type { GuestCard, GuestOption } from "../_lib/guest/contract";

const option = (pitchId: string, over: Partial<GuestOption> = {}): GuestOption =>
  ({ pitchId, name: `Test Kitchen ${pitchId}`, meta: null, photoUrl: null, counts: null, mine: null, picked: false, ...over });
const card = (over: Partial<Pick<GuestCard, "mode" | "options" | "you">> = {}) => ({ mode: "simple" as const, options: [option("a"), option("b")], you: null, ...over });
const vote = (pitchId: string, value: "in" | "maybe" | "pass" = "in"): Choice => ({ kind: "vote", pitchId, value });
const picks = (options: GuestOption[]) => options.filter((o) => o.picked).map((o) => o.pitchId);

/** A promise the test settles by hand. */
function held() {
  let done!: () => void;
  const promise = new Promise<void>((r) => { done = r; });
  return { promise, done };
}
const tick = () => new Promise((r) => setTimeout(r, 0));

describe("what the guest sees while a tap is being saved", () => {
  it("simple mode: the tapped place is the pick at once, and only that one", () => {
    const c = card({ options: [option("a", { picked: true }), option("b")], you: { firstName: "Brian", state: "in" } });
    expect(picks(markedOptions(c, []))).toEqual(["a"]);
    expect(picks(markedOptions(c, [vote("b")]))).toEqual(["b"]);
    expect(picks(markedOptions(c, [{ kind: "answer", state: "out" }]))).toEqual([]);
  });

  it("someone who can't make it has no pick until they tap a place again", () => {
    const c = card({ options: [option("a", { picked: true }), option("b")], you: { firstName: "Brian", state: "out" } });
    expect(picks(markedOptions(c, []))).toEqual([]);
    expect(picks(markedOptions(c, [vote("a")]))).toEqual(["a"]);
  });

  it("open vote: each place keeps its own mark, and the counts are left as the server gave them", () => {
    const counts = { in: 3, maybe: 1, pass: 0 };
    const c = card({ mode: "open", options: [option("a", { counts }), option("b")] });
    const marked = markedOptions(c, [vote("a", "maybe"), vote("b", "pass")]);
    expect(marked.map((o) => o.mine)).toEqual(["maybe", "pass"]);
    expect(marked[0]!.counts).toEqual(counts);
    expect(savingAnswer([vote("a")])).toBeNull();
    expect(savingAnswer([{ kind: "answer", state: "in" }])).toBe("in");
  });

  it("one choice per place in an open vote, one pick in simple mode", () => {
    expect(choiceKey(vote("a"), "open")).not.toBe(choiceKey(vote("b"), "open"));
    expect(choiceKey(vote("a"), "simple")).toBe(choiceKey(vote("b"), "simple"));
  });
});

describe("the write queue", () => {
  it("marks at once, sends one at a time, and clears the mark when the save ends", async () => {
    const seen: Choice[][] = [];
    const q = writeQueue((s) => seen.push(s));
    const first = held();
    const second = vi.fn(async () => undefined);
    void q.choose("vote:a", vote("a"), () => first.promise);
    const done = q.choose("vote:b", vote("b"), second);
    expect(seen.at(-1)).toEqual([vote("a"), vote("b")]);
    expect(q.idle()).toBe(false);
    await tick();
    expect(second).not.toHaveBeenCalled();
    first.done();
    await done;
    expect(second).toHaveBeenCalledOnce();
    expect(seen.at(-1)).toEqual([]);
    expect(q.idle()).toBe(true);
  });

  it("a newer tap on the same thing replaces one not yet sent, and the same tap twice is one save", async () => {
    let saving: Choice[] = [];
    const q = writeQueue((s) => { saving = s; });
    const gate = held();
    void q.run(() => gate.promise);
    const older = vi.fn(async () => undefined);
    const newer = vi.fn(async () => undefined);
    void q.choose("pick", vote("a"), older);
    const done = q.choose("pick", vote("b"), newer);
    void q.choose("pick", vote("b"), newer);
    expect(saving).toEqual([vote("b")]);
    gate.done();
    await done;
    await tick();
    expect(older).not.toHaveBeenCalled();
    expect(newer).toHaveBeenCalledOnce();
  });

  it("a tap made while the older one is on the wire keeps its own mark", async () => {
    let saving: Choice[] = [];
    const q = writeQueue((s) => { saving = s; });
    const first = held();
    const second = held();
    const a = q.choose("pick", vote("a"), () => first.promise);
    await tick();
    void q.choose("pick", vote("b"), () => second.promise);
    first.done();
    await a;
    expect(saving).toEqual([vote("b")]);
    second.done();
    await tick();
    expect(saving).toEqual([]);
  });

  it("a save that throws takes its mark away and does not block the next change", async () => {
    let saving: Choice[] = [];
    const q = writeQueue((s) => { saving = s; });
    const before = q.version();
    await expect(q.choose("pick", vote("a"), async () => { throw new Error("offline"); })).rejects.toThrow("offline");
    expect(saving).toEqual([]);
    await expect(q.run(async () => "next")).resolves.toBe("next");
    // A read that started before these changes is out of date.
    expect(q.version()).toBeGreaterThan(before);
  });
});

const out: Choice = { kind: "answer", state: "out" };

/** Taps `choices` while the first is on the wire, then lets it land. Gives what was sent. */
async function tapped(choices: Choice[]) {
  const q = writeQueue(() => undefined);
  const gate = held();
  const sent: Choice[] = [];
  const tap = (c: Choice, first = false) => q.choose(choiceKey(c, "simple"), c, async () => {
    if (first) await gate.promise;
    sent.push(c);
  });
  const all = [tap(choices[0]!, true)];
  await tick(); // the first is on the wire
  all.push(...choices.slice(1).map((c) => tap(c)));
  gate.done();
  await Promise.all(all);
  await tick();
  return sent;
}

describe("a fast change of mind", () => {
  it("can't, a place, can't again: the last word is sent last", async () => {
    expect(await tapped([out, vote("a"), out])).toEqual([out, vote("a"), out]);
  });

  it("a place, can't, the same place again: the last word is sent last", async () => {
    expect(await tapped([vote("b"), out, vote("b")])).toEqual([vote("b"), out, vote("b")]);
  });

  it("open vote: a later can't takes the In marks, and a tap on In brings one back", () => {
    const c = card({ mode: "open", options: [option("a", { mine: "in" }), option("b", { mine: "maybe" })] });
    expect(markedOptions(c, [out]).map((o) => o.mine)).toEqual([null, "maybe"]);
    expect(markedOptions(c, [vote("b"), out]).map((o) => o.mine)).toEqual([null, null]);
    expect(markedOptions(c, [out, vote("a")]).map((o) => o.mine)).toEqual(["in", "maybe"]);
    expect(savingAnswer([out, vote("a")])).toBeNull();
    expect(savingAnswer([out, vote("a", "pass")])).toBe("out");
  });

  it("tells a save what was tapped after it, and whether it was replaced", async () => {
    const q = writeQueue(() => undefined);
    const gate = held();
    let seen: [Choice[], boolean] | null = null;
    const first = q.choose("pick", vote("a"), async (newer, replaced) => {
      await gate.promise;
      seen = [newer(), replaced()];
    });
    await tick();
    void q.choose("pick", vote("b"), async () => undefined);
    void q.choose("answer", out, async () => undefined);
    gate.done();
    await first;
    expect(seen).toEqual([[vote("b"), out], true]);
  });
});

describe("after a lost reply, and late reads", () => {
  it("knows when the card already holds the choice", () => {
    const you = { firstName: "Brian", state: "in" as const };
    expect(savedOn(card({ you, options: [option("a", { picked: true })] }), vote("a"))).toBe(true);
    expect(savedOn(card({ you, options: [option("a")] }), vote("a"))).toBe(false);
    expect(savedOn(card({ mode: "open", you, options: [option("a", { mine: "maybe" })] }), vote("a", "maybe"))).toBe(true);
    expect(savedOn(card({ you }), out)).toBe(false);
    expect(savedOn(card({ you: { ...you, state: "out" } }), out)).toBe(true);
  });

  it("drops a read when a change was made after it began", async () => {
    const q = writeQueue(() => undefined);
    const use = vi.fn();
    const slow = held();
    const late = q.read(() => slow.promise.then(() => "old"), use);
    await q.run(async () => undefined);
    slow.done();
    await late;
    expect(use).not.toHaveBeenCalled();
    await q.read(async () => "fresh", use);
    expect(use).toHaveBeenCalledWith("fresh");
  });
});
