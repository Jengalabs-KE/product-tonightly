/**
 * A recorded no to Tilly holds on the server too: a question, a voice note and the help with a Take's words are refused
 * as at a pause, and nothing is read, listened to, counted or kept. Made-up places and people only.
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { classifyKey } from "../../../../../../services/agents/src/finder/classify";
import { lockConsent } from "../../consents/switch";
import { ask, askEnv, call, m4a, member, parse, seedTagged, type AskEnv } from "./helpers";

let env: AskEnv;
let place: string;
const SUSHI = "a cosy sushi place in Westlands";
const WORDS = "the cocktails were great";
const WHERE = /turn on "Tilly, the AI helper"/;
type Member = Awaited<ReturnType<typeof member>>;

beforeAll(async () => {
  env = await askEnv();
  place = (await seedTagged(env, { area: "Westlands", tag: "rooftop", category: "drinks", n: 1 }))[0]!;
});
afterAll(async () => {
  await env?.close();
});
beforeEach(async () => {
  await env.rebuild({
    recordings: {
      [classifyKey(SUSHI)]: parse({ intent: "food", categories: ["food"], tags: ["sushi"], area: "Westlands" }),
      [`review.draft:${WORDS}`]: { reply: { text: "The cocktails were great.", scores: [], tags: [], personalData: [] } },
    },
  });
  await env.admin.sql`delete from public.budget_days`;
  await env.admin.sql`delete from public.rate_limits`;
});

const answer = async (m: Member, granted: boolean, wordingVersion = "c-ai-1") =>
  expect((await call(env, { token: m.token }, "POST", "/me/consents", { type: "ai_assistant", granted, wordingVersion, surface: "test" })).status).toBe(201);
const question = (m: Member, body: Record<string, unknown> = { text: SUSHI }) => ask(env, { token: m.token }, body);
const draft = (m: Member, body: Record<string, unknown> = { text: WORDS }) => call(env, { token: m.token }, "POST", "/ask/take-drafts", { placeId: place, ...body });
const messageOf = (r: { json: Record<string, unknown> }) => (r.json.error as { message: string }).message;
const n = async (table: "agent_runs" | "usage_counters", m: Member) =>
  (await env.admin.sql<{ n: number }[]>`select count(*)::int as n from ${env.admin.sql(`public.${table}`)} where user_id = ${m.userId}`)[0]!.n;

async function note(m: Member): Promise<string> {
  const up = await call(env, { token: m.token }, "POST", "/ask/voice-uploads", { contentType: "audio/mp4", bytes: 2_000, seconds: 3 });
  const path = up.json.voicePath as string;
  const data = m4a(3);
  env.voice.files.set(path, { contentType: "audio/mp4", data });
  env.stt.add(data, { text: SUSHI, language: "en" });
  return path;
}

/** Every read of the answer about Tilly fails until `lift()`. */
function recordDown(): { lift: () => void } {
  const db = env.deps.db;
  const real = db.service;
  db.service = ((actor: string | null, fn: (tx: never) => Promise<unknown>) =>
    real.call(db, actor, (tx) => fn(new Proxy(tx, {
      apply(target, self, args: unknown[]) {
        const text = Array.isArray(args[0]) ? args[0].join("?") : "";
        if (text.includes("from public.consents") && args.includes("ai_assistant")) throw new Error("made-up: the record cannot be read");
        return Reflect.apply(target as never, self, args);
      },
    }) as never))) as typeof db.service;
  return { lift: () => void (db.service = real) };
}

describe("a question after a no", () => {
  it.each([["app", /Settings, then Permissions/], ["web", /Me, then Privacy and consents/]] as const)("from the %s: refused as at a pause, says where to turn it on, reads and counts nothing", async (channel, where) => {
    const m = await member(env);
    await answer(m, false);
    const r = await question(m, { text: SUSHI, channel });
    expect(r.status).toBe(200);
    // No `run` line before a refusal: the phone counts that line as a question asked.
    expect(r.lines.map((l) => l.type)).toEqual(["error"]);
    expect(r.lines[0]).toMatchObject({ code: "consent_needed", message: expect.stringMatching(where) });
    expect(r.lines[0].message).toMatch(WHERE);
    expect(env.model.calls).toHaveLength(0);
    expect(env.web.calls).toHaveLength(0);
    expect([await n("agent_runs", m), await n("usage_counters", m)]).toEqual([0, 0]);

    await answer(m, true);
    expect((await question(m)).lines.at(-1).type).toBe("answer");
  });

  it("no answer, a yes to older words and signed out all go through", async () => {
    const m = await member(env);
    expect((await question(m)).lines.at(-1).type).toBe("answer");
    await answer(m, true, "c-ai-0");
    expect((await question(m)).lines.at(-1).type).toBe("answer");
    expect((await ask(env, { deviceId: "made-up-device" }, { text: SUSHI })).lines.at(-1).type).toBe("answer");
  });

  it("a voice note is not listened to and not kept", async () => {
    const m = await member(env);
    const path = await note(m);
    await answer(m, false);
    const r = await question(m, { mode: "voice", voicePath: path });
    expect(r.lines.at(-1)).toMatchObject({ type: "error", code: "consent_needed" });
    expect(env.stt.calls).toHaveLength(0);
    expect(env.voice.files.has(path)).toBe(false);
  });

  it("a no saved while the note is being heard: its words are not read", async () => {
    const m = await member(env);
    await answer(m, true);
    const path = await note(m);
    const listen = env.stt.transcribe.bind(env.stt);
    env.stt.transcribe = async (input) => {
      await answer(m, false);
      return listen(input);
    };
    const r = await question(m, { mode: "voice", voicePath: path });
    expect(r.lines.at(-1)).toMatchObject({ type: "error", code: "consent_needed" });
    expect(env.model.calls).toHaveLength(0);
    expect(env.voice.files.has(path)).toBe(false);
  });
});

describe("help with a Take's words after a no", () => {
  it("refused as at a pause; the note is not listened to and not kept; a yes brings it back", async () => {
    const m = await member(env);
    const path = await note(m);
    await answer(m, false);
    for (const body of [{ text: WORDS }, { voicePath: path }]) {
      const r = await draft(m, body);
      expect(r.status).toBe(503);
      expect(messageOf(r)).toMatch(/You turned Tilly off.*still write and post your Take/);
    }
    expect(env.model.calls).toHaveLength(0);
    expect(env.stt.calls).toHaveLength(0);
    expect(env.voice.files.has(path)).toBe(false);
    await answer(m, true);
    expect((await draft(m)).status).toBe(200);
  });

  it("no answer goes through, and a no saved while the note is being heard counts", async () => {
    const m = await member(env);
    expect((await draft(m)).status).toBe(200);
    await answer(m, true);
    const path = await note(m);
    const read = env.model.calls.length;
    const listen = env.stt.transcribe.bind(env.stt);
    env.stt.transcribe = async (input) => {
      await answer(m, false);
      return listen(input);
    };
    expect((await draft(m, { voicePath: path })).status).toBe(503);
    expect(env.model.calls).toHaveLength(read);
  });
});

describe("only a yes lets words go to an outside provider (live answers and live search on)", () => {
  const said = { yes: true, no: false, none: null } as const;
  const CASES = (["app", "web"] as const).flatMap((channel) => (["yes", "no", "none"] as const).map((a) => [channel, a] as const));

  it.each(CASES)("a question from the %s, answer about Tilly: %s", async (channel, a) => {
    const m = await member(env);
    if (said[a] !== null) await answer(m, said[a]);
    const r = await question(m, { text: SUSHI, channel });
    expect(r.lines.at(-1).type).toBe(a === "no" ? "error" : "answer");
    if (a === "yes") {
      expect(env.model.calls.length).toBeGreaterThan(0);
      expect(env.web.calls.length).toBeGreaterThan(0);
    } else {
      expect(env.model.calls).toHaveLength(0);
      expect(env.web.calls).toHaveLength(0);
    }
  });

  it.each(["app", "web"] as const)("signed out on the %s, where no yes can be seen: the rules answer", async (channel) => {
    expect((await ask(env, { deviceId: `made-up-${channel}` }, { text: SUSHI, channel })).lines.at(-1).type).toBe("answer");
    expect(env.model.calls).toHaveLength(0);
    expect(env.web.calls).toHaveLength(0);
  });

  // The website asks before the first question (apps/web/app/(consumer)/ask/AskAnswer.tsx). This is the second lock, for a
  // browser that skips its card and sends what the page would have sent.
  it("a browser that skips the website's card: signed in with no answer, after a no, or signed out, nothing goes outside", async () => {
    const browser = (token?: string | null) => ask(env, { token, deviceId: "made-up-skips" }, { text: SUSHI, channel: "web" });
    const m = await member(env);
    const seen = [(await browser(m.token)).lines.at(-1).type];
    await answer(m, false);
    seen.push((await browser(m.token)).lines.at(-1).type, (await browser()).lines.at(-1).type);
    expect(seen).toEqual(["answer", "error", "answer"]);
    // A sign-in that has ended is refused, not answered as a visitor's.
    expect((await browser("made-up-ended")).status).toBe(401);
    expect(env.model.calls).toHaveLength(0);
    expect(env.web.calls).toHaveLength(0);
    expect(env.stt.calls).toHaveLength(0);
    // The same call after a yes does go out, so the answer held the others and not the set-up.
    await answer(m, true);
    expect((await browser(m.token)).lines.at(-1).type).toBe("answer");
    expect(env.model.calls.length).toBeGreaterThan(0);
  });

  it("an answer made with no yes is not kept for somebody who said yes", async () => {
    await question(await member(env));
    const m = await member(env);
    await answer(m, true);
    await question(m);
    expect(env.model.calls.length).toBeGreaterThan(0);
    expect(env.web.calls.length).toBeGreaterThan(0);
  });

  it("a voice note with no yes is not listened to and not kept, for a question and for a Take", async () => {
    const m = await member(env);
    const asked = await note(m);
    const r = await question(m, { mode: "voice", voicePath: asked });
    expect(r.lines).toEqual([{ type: "error", message: expect.stringMatching(WHERE) }]);
    const take = await note(m);
    const d = await draft(m, { text: undefined, voicePath: take });
    expect([d.status, messageOf(d)]).toEqual([503, expect.stringMatching(WHERE)]);
    expect(env.stt.calls).toHaveLength(0);
    expect(env.voice.files.size).toBe(0);
  });

  it("a Take's words with no yes are only tidied, by rules; with a yes the model helps", async () => {
    const m = await member(env);
    const none = await draft(m, { text: `um ${WORDS}` });
    expect(none).toMatchObject({ status: 200, json: { text: "The cocktails were great", checks: [expect.stringMatching(WHERE)] } });
    expect(env.model.calls).toHaveLength(0);
    await answer(m, true);
    expect((await draft(m)).status).toBe(200);
    expect(env.model.calls).toHaveLength(1);
  });
});

describe("answers in flight", () => {
  /** An answer whose save has begun and is not finished: the question arrives in between. */
  async function between(m: Member, granted: boolean, go: () => Promise<unknown>) {
    let release!: () => void;
    let ready!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    const begun = new Promise<void>((r) => (ready = r));
    const saving = env.deps.db.service(m.userId, async (tx) => {
      await lockConsent(tx, m.userId, "ai_assistant");
      await tx`insert into public.consents (user_id, type, granted, wording_version, surface) values (${m.userId}, 'ai_assistant', ${granted}, 'c-ai-1', 'test')`;
      ready();
      await gate;
    });
    await begun;
    const going = go();
    await new Promise((r) => setTimeout(r, 200));
    release();
    await saving;
    return going;
  }

  it("a no being saved over a yes holds the question, and a yes being saved over a no lets it through", async () => {
    const m = await member(env);
    await answer(m, true);
    const refused = (await between(m, false, () => question(m))) as Awaited<ReturnType<typeof question>>;
    expect(refused.lines.at(-1)).toMatchObject({ type: "error", code: "consent_needed" });
    expect(env.model.calls).toHaveLength(0);
    const sent = (await between(m, true, () => question(m))) as Awaited<ReturnType<typeof question>>;
    expect(sent.lines.at(-1).type).toBe("answer");
  });

  it("the latest saved answer counts, also when its clock is behind", async () => {
    const m = await member(env);
    await answer(m, true);
    await env.admin.sql`insert into public.consents (user_id, type, granted, wording_version, surface, at) values (${m.userId}, 'ai_assistant', false, 'c-ai-1', 'test', now() - interval '1 day')`;
    expect((await question(m)).lines.at(-1)).toMatchObject({ type: "error", code: "consent_needed" });
  });

  it("a record that cannot be read lets nothing through, and does not claim a no", async () => {
    const m = await member(env);
    await answer(m, false);
    const path = await note(m);
    const down = recordDown();
    try {
      const r = await question(m);
      expect(r.lines.map((l) => l.type)).toEqual(["error"]);
      expect(r.lines[0].message).toBe("I can't answer right now. You can still search our places and events.");
      expect(r.lines[0].code).toBeUndefined();
      const d = await draft(m, { voicePath: path });
      expect([d.status, messageOf(d)]).toEqual([503, "Help with writing is off for now. You can still write and post your Take yourself."]);
      expect(env.voice.files.has(path)).toBe(false);
      expect(env.model.calls).toHaveLength(0);
      expect(env.stt.calls).toHaveLength(0);
      // Signed out there is no record to read.
      expect((await ask(env, { deviceId: "made-up-device-2" }, { text: SUSHI })).lines.at(-1).type).toBe("answer");
    } finally {
      down.lift();
    }
  });
});

describe("a no saved while the answer is worked out", () => {
  const kept = async (m: Member) => ({
    words: (await env.admin.sql<{ n: number }[]>`select count(*)::int as n from public.ask_texts t join public.agent_runs r on r.id = t.run_id where r.user_id = ${m.userId}`)[0]!.n,
    read: (await env.admin.sql<{ n: number }[]>`select count(*)::int as n from public.agent_runs where user_id = ${m.userId} and parsed_intent is not null`)[0]!.n,
  });

  /** The person's answer lands while the words are being read by the model, which is before the web step. */
  function whileRead(then: () => Promise<unknown>) {
    const read = env.model.complete.bind(env.model);
    env.model.complete = (async (input: Parameters<typeof read>[0]) => {
      await then();
      return read(input);
    }) as typeof env.model.complete;
  }

  it("stops the web search, and the words are not kept", async () => {
    const yes = await member(env);
    await answer(yes, true);
    expect((await question(yes)).lines.at(-1).type).toBe("answer");
    // The same question searches the web and is kept for somebody who did not change their mind.
    expect(env.web.calls.length).toBeGreaterThan(0);
    expect(await kept(yes)).toEqual({ words: 1, read: 1 });

    const m = await member(env);
    await answer(m, true);
    await env.rebuild({ recordings: { [classifyKey(SUSHI)]: parse({ intent: "food", categories: ["food"], tags: ["sushi"], area: "Westlands" }) } });
    whileRead(() => answer(m, false));
    const r = await question(m);
    expect(r.lines.at(-1).type).toBe("answer");
    expect(r.lines.some((l) => l.type === "searching" && l.step === "web")).toBe(false);
    expect(env.web.calls).toHaveLength(0);
    expect(await kept(m)).toEqual({ words: 0, read: 0 });
    expect(await n("agent_runs", m)).toBe(1);
  });

  it("an answer whose save does not finish: after a few seconds it counts as cannot be read", async () => {
    const m = await member(env);
    await answer(m, true);
    let release!: () => void;
    let ready!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    const begun = new Promise<void>((r) => (ready = r));
    const saving = env.deps.db.service(m.userId, async (tx) => {
      await lockConsent(tx, m.userId, "ai_assistant");
      ready();
      await gate;
    });
    await begun;
    // Fails by itself, not by the test's own limit, if the question still waits.
    const stuck = setTimeout(() => release(), 8_000);
    try {
      const started = Date.now();
      const r = await question(m);
      expect(Date.now() - started).toBeLessThan(7_000);
      expect(r.lines.map((l) => l.type)).toEqual(["error"]);
      expect(r.lines[0].message).toBe("I can't answer right now. You can still search our places and events.");
      expect(env.model.calls).toHaveLength(0);
    } finally {
      clearTimeout(stuck);
      release();
      await saving;
    }
  });
});
