/**
 * A voice note and the withdrawal of the microphone consent at the same moment, many times, on a real
 * PostgreSQL. After the withdrawal no note is waiting, and each file is queued for deletion now and
 * once more when its upload link has run out. All people are made up.
 */
import { randomInt } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { jobHandlers } from "../../../worker/handlers";
import { ask, askEnv, call, m4a, yesMember as member, type AskEnv } from "./helpers";

let env: AskEnv;
beforeAll(async () => {
  env = await askEnv();
});
afterAll(async () => {
  await env?.close();
});

type Member = Awaited<ReturnType<typeof member>>;
const mic = async (m: Member, granted: boolean) =>
  expect((await call(env, { token: m.token }, "POST", "/me/consents", { type: "microphone", granted, wordingVersion: "c-mic-1", surface: "test" })).status).toBe(201);
const upload = (m: Member) => call(env, { token: m.token }, "POST", "/ask/voice-uploads", { contentType: "audio/mp4", bytes: 10, seconds: 3 });
const waiting = async (m: Member) => (await env.admin.sql`select path from public.ask_voice_uploads where user_id = ${m.userId}`).length;
const queued = (path: string) => env.admin.sql<{ later: boolean }[]>`
  select not_before > now() + interval '2 hours' as later from public.storage_deletions
   where path = ${path} and from_table = 'take_drafts' and done_at is null order by not_before nulls first`;

describe("voice notes and the microphone consent", () => {
  it("both at the same moment: no note is left waiting, and every link given out is queued", async () => {
    let kept = 0;
    let unqueued = 0;
    // The daily limit is 30 links a person, so more people and fewer rounds.
    await Promise.all(
      Array.from({ length: 6 }, async () => {
        const m = await member(env);
        for (let i = 0; i < 14; i++) {
          await mic(m, true);
          const [a, b] = await Promise.all([upload(m), upload(m), new Promise((r) => setTimeout(r, randomInt(0, 8))).then(() => mic(m, false))]);
          if ((await waiting(m)) > 0) kept++;
          for (const r of [a, b]) {
            if (r.status !== 201) expect(r).toMatchObject({ status: 403, json: { error: { code: "consent_needed" } } });
            else if ((await queued(r.json.voicePath as string)).length !== 2) unqueued++;
          }
        }
      }),
    );
    expect(kept).toBe(0);
    expect(unqueued).toBe(0);
  });

  it("a no that arrives while the note is being heard: the run is kept, its words are not", async () => {
    for (const no of [true, false]) {
      const m = await member(env);
      await mic(m, true);
      const up = await upload(m);
      const path = up.json.voicePath as string;
      const data = m4a(3);
      env.voice.files.set(path, { contentType: "audio/mp4", data });
      const listen = env.stt.transcribe.bind(env.stt);
      env.stt.add(data, { text: "rooftop bars in Westlands", language: "en" });
      env.stt.transcribe = async (input) => {
        if (no) await mic(m, false);
        return listen(input);
      };
      const r = await ask(env, { token: m.token }, { mode: "voice", voicePath: path }).finally(() => (env.stt.transcribe = listen));
      expect(r.lines.at(-1)).toMatchObject({ type: "answer" });
      const rows = await env.admin.sql<{ words: string | null; intent: unknown }[]>`
        select t.body as words, r.parsed_intent as intent from public.agent_runs r left join public.ask_texts t on t.run_id = r.id
         where r.user_id = ${m.userId} and r.trigger = 'ask_voice'`;
      expect(rows).toHaveLength(1);
      if (no) expect({ ...rows[0] }).toEqual({ words: null, intent: null });
      else expect(rows[0]!.words).toBe("rooftop bars in Westlands");
    }
  });

  it("not answered yet still works; after a no there is no link, and a waiting note is not listened to", async () => {
    const m = await member(env);
    const up = await upload(m);
    expect(up.status).toBe(201);
    const path = up.json.voicePath as string;
    env.voice.files.set(path, { contentType: "audio/mp4", data: m4a(3) });
    await mic(m, false);
    expect((await upload(m)).status).toBe(403);
    expect((await queued(path)).map((q) => q.later)).toEqual([null, true]);
    const heard = env.stt.calls.length;
    const r = await ask(env, { token: m.token }, { mode: "voice", voicePath: path });
    expect(r.lines.at(-1)).toMatchObject({ type: "error", message: expect.stringMatching(/Voice notes are off/) });
    expect(env.stt.calls).toHaveLength(heard);
    expect(env.voice.files.has(path)).toBe(false);
    // The worker takes the file now, and leaves the second turn until the link has run out.
    await jobHandlers["system.storage_deletions"]!(env.deps, { id: 0, kind: "system.storage_deletions", payload: {}, attempts: 1, maxAttempts: 3 });
    expect(env.storage.removed).toContainEqual({ bucket: "voice-notes", path, isFolder: false });
    expect((await queued(path)).map((q) => q.later)).toEqual([true]);
  });
});
