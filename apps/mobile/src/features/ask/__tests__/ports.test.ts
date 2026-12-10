import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { createAnalytics, memoryTransport } from "@tonightly/analytics";
import type { Client } from "@tonightly/contracts";
import { describe, expect, it, vi } from "vitest";
import { memoryKv } from "@/src/shell/kv.web";
import world from "../fixture/world.json";
import type { AskStreamEvent } from "../model/contract";
import type { World } from "../model/fixtureTilly";
import { lineReader, liveTilly } from "../model/liveTilly";
import { fixturePosters, livePosters } from "../poster/posterPort";
import { checkImage } from "../poster/pick.types";
import { C_POS } from "../poster/PosterSheet";
import { tillyMode } from "../model/useTilly";
import { mimeForUri, speechOptions } from "../voice/audioFormat";
import { C_MIC, answerMic, micAnswer } from "../voice/micConsent";
import { C_AI, aiAnswer, answerAi } from "../aiConsent";

const W = world as unknown as World;
const LEGAL = readFileSync(resolve(process.cwd(), "../..", "docs/legal/07-consent-wording.md"), "utf8");
/** The founder renamed the app on 30 Nov 2026; the document still says Tonightly until B37 updates it. */
const doc = (s: string) => s.replace(/Tonightly/g, "Plansy");
const section = (id: string) => doc(LEGAL.slice(LEGAL.indexOf(`## ${id} v1`), LEGAL.indexOf("\n## ", LEGAL.indexOf(`## ${id} v1`) + 5)));

describe("consent words are the legal pack's (docs/legal/07)", () => {
  it("C-MIC v1, word for word", () => {
    const s = section("C-MIC");
    expect(s).toContain(`**Title:** ${C_MIC.title}`);
    expect(s).toContain(`**Body:** ${C_MIC.body}`);
    expect(s).toContain(`[${C_MIC.yes}] [${C_MIC.no}]`);
  });

  it("C-AI v1, word for word", () => {
    const s = section("C-AI");
    expect(s).toContain(`**Title:** ${C_AI.title}`);
    expect(s).toContain(`**Body:** ${C_AI.body}`);
    expect(s).toContain(`[${C_AI.yes}] [${C_AI.no}]`);
    expect(s).toContain(`**If no:** ${C_AI.ifNo}`);
  });

  it("the AI answer: the account's latest when signed in, the phone's when signed out, and new words ask again", async () => {
    const kv = memoryKv();
    const analytics = createAnalytics({ platform: "ios", transport: memoryTransport(), strict: true });
    // Signed out: kept on the phone only, with its version.
    expect(await aiAnswer({ kv, who: "device", api: null })).toBeNull();
    expect(await answerAi({ kv, who: "device", api: null, analytics, surface: "ios.ask" }, true)).toBe(true);
    expect(await aiAnswer({ kv, who: "device", api: null })).toBe("yes");
    await kv.set("tonightly.ask.ai.device", "yes:c-ai-0");
    expect(await aiAnswer({ kv, who: "device", api: null })).toBeNull();

    // Signed in: the newest row wins, a yes to old words counts as no answer, a failed save is not kept.
    const rows = [
      { type: "ai_assistant", granted: true, wordingVersion: "c-ai-1", surface: "ios.ask", at: "2026-12-08T10:00:00.000Z" },
      { type: "ai_assistant", granted: false, wordingVersion: "c-ai-1", surface: "ios.settings", at: "2026-12-08T11:00:00.000Z" },
    ];
    const call = vi.fn(async (name: string) => (name === "listConsents" ? { consents: rows } : {}));
    const api = { call } as unknown as Client;
    expect(await aiAnswer({ kv, who: "u1", api })).toBe("no");
    rows.push({ type: "ai_assistant", granted: true, wordingVersion: "c-ai-0", surface: "ios.ask", at: "2026-12-08T12:00:00.000Z" });
    expect(await aiAnswer({ kv, who: "u1", api })).toBeNull();
    expect(await answerAi({ kv, who: "u1", api, analytics, surface: "ios.ask" }, true)).toBe(true);
    expect(call).toHaveBeenCalledWith("recordConsent", { body: { type: "ai_assistant", granted: true, wordingVersion: "c-ai-1", surface: "ios.ask" } });
    const failing = { call: vi.fn(async () => { throw new Error("offline"); }) } as unknown as Client;
    expect(await answerAi({ kv, who: "u2", api: failing, analytics, surface: "ios.ask" }, true)).toBe(false);
    expect(await kv.get("tonightly.ask.ai.u2")).toBeNull();
  });

  it("C-POS v1, both bodies and both buttons", () => {
    const s = section("C-POS");
    expect(s).toContain(C_POS.organiserBody);
    expect(s).toContain(C_POS.forwarderThanks);
    expect(s).toContain(`[${C_POS.yes}] [${C_POS.no}]`);
  });

  it("the microphone answer is kept once per account and recorded with its version", async () => {
    const kv = memoryKv();
    const transport = memoryTransport();
    const analytics = createAnalytics({ platform: "ios", transport, strict: true });
    const call = vi.fn(async () => ({}));
    const api = { call } as unknown as Client;
    expect(await micAnswer(kv, "u1")).toBeNull();
    await answerMic({ kv, who: "u1", api, analytics, surface: "ios.ask" }, true);
    expect(await micAnswer(kv, "u1")).toBe("yes");
    expect(await micAnswer(kv, "u2")).toBeNull();
    expect(call).toHaveBeenCalledWith("recordConsent", { body: { type: "microphone", granted: true, wordingVersion: "c-mic-1", surface: "ios.ask" } });
    // Signed out: kept on the phone only.
    await answerMic({ kv, who: "device", api: null, analytics, surface: "web.ask" }, false);
    expect(await micAnswer(kv, "device")).toBe("no");
    expect(call).toHaveBeenCalledTimes(1);
  });
});

describe("the live Ask client (proposed routes)", () => {
  it("reads events split across chunks and skips noise", () => {
    const got: AskStreamEvent[] = [];
    const r = lineReader((e) => got.push(e));
    r.push('{"type":"run","runId":"r","quota":{"asksLeft":1,"asksPerDay":20,"liveLeft":5,"livePerDay":5}}\n{"type":"searc');
    r.push('hing","step":"ours"}\nnot json\n{"type":"ad","x":1}\n');
    r.push('{"type":"heard","text":"hi"}');
    r.end();
    expect(got.map((e) => e.type)).toEqual(["run", "searching", "heard"]);
  });

  it("posts the Ask with the token and device, then streams the answer", async () => {
    const enc = new TextEncoder();
    const chunks = ['{"type":"understood","summary":["Tonight"]}\n', '{"type":"error","message":"busy"}\n'];
    const fetchFn = vi.fn(async (url: string, init?: RequestInit) => {
      void url;
      void init;
      let i = 0;
      return { ok: true, status: 200, body: { getReader: () => ({ read: async () => (i < chunks.length ? { done: false, value: enc.encode(chunks[i++]) } : { done: true, value: undefined }) }) } } as unknown as Response;
    });
    const t = liveTilly({ baseUrl: "https://api.test/", getToken: async () => "tok", deviceId: "dev-1", fetch: fetchFn as unknown as typeof fetch });
    const got: AskStreamEvent[] = [];
    await t.ask({ text: "jazz tonight", mode: "text", conversationId: "c1", channel: "app" }, (e) => got.push(e));
    expect(got.map((e) => e.type)).toEqual(["understood", "error"]);
    const [url, init] = fetchFn.mock.calls[0]!;
    expect(url).toBe("https://api.test/ask");
    expect((init!.headers as Record<string, string>).authorization).toBe("Bearer tok");
    expect((init!.headers as Record<string, string>)["x-device-id"]).toBe("dev-1");
    expect(JSON.parse(init!.body as string)).toEqual({ text: "jazz tonight", mode: "text", conversationId: "c1", channel: "app" });
  });

  it("uploads a voice note first and sends only its path", async () => {
    const calls: string[] = [];
    const fetchFn = vi.fn(async (url: string, init?: RequestInit) => {
      calls.push(`${init?.method ?? "GET"} ${url}`);
      if (url === "blob:note") return { ok: true, blob: async () => new Blob(["x"], { type: "audio/webm" }) } as unknown as Response;
      if (url.endsWith("/ask/voice-uploads")) return { ok: true, json: async () => ({ voicePath: "v/1.webm", uploadUrl: "https://store.test/put" }) } as unknown as Response;
      if (url === "https://store.test/put") return { ok: true } as Response;
      return { ok: true, text: async () => '{"type":"heard","text":"comedy"}\n' } as unknown as Response;
    });
    const t = liveTilly({ baseUrl: "https://api.test", getToken: async () => null, deviceId: "d", fetch: fetchFn as unknown as typeof fetch });
    const got: AskStreamEvent[] = [];
    await t.ask({ voice: { uri: "blob:note", mimeType: "audio/webm", seconds: 2.4 }, mode: "voice", conversationId: "c", channel: "app" }, (e) => got.push(e));
    expect(calls).toEqual(["GET blob:note", "POST https://api.test/ask/voice-uploads", "PUT https://store.test/put", "POST https://api.test/ask"]);
    expect(JSON.parse(fetchFn.mock.calls[3]![1]!.body as string)).toMatchObject({ voicePath: "v/1.webm", mode: "voice" });
    expect(JSON.parse(fetchFn.mock.calls[3]![1]!.body as string).voice).toBeUndefined();
    expect(got).toEqual([{ type: "heard", text: "comedy" }]);
  });

  it("an answer built the B04 way (requestId, no follow-ups) is shown, not dropped", () => {
    const got: AskStreamEvent[] = [];
    const r = lineReader((e) => got.push(e));
    const quota = { asksLeft: 19, asksPerDay: 20, liveLeft: 5, livePerDay: 5 };
    r.push(JSON.stringify({ type: "answer", quota, answer: { kind: "options", requestId: "req-1", levelReached: 1, cached: false, intro: "Here you go.", options: [], feedback: "Wrong or missing? Tell us" } }) + "\n");
    r.push(JSON.stringify({ type: "answer", quota, answer: { kind: "no_results", requestId: "req-2", levelReached: 1, cached: false, message: "None.", closest: [], offerAlert: true } }) + "\n");
    r.end();
    expect(got).toHaveLength(2);
    const [a, b] = got.map((e) => (e as Extract<AskStreamEvent, { type: "answer" }>).answer);
    expect(a).toMatchObject({ runId: "req-1", notes: [], followUps: [] });
    expect(b).toMatchObject({ runId: "req-2", notes: [], followUps: [], feedback: "Wrong or missing? Tell us" });
  });

  it("the app uses the live Ask route; the made-up Tilly only when asked to", () => {
    expect(tillyMode(undefined)).toBe("live");
    expect(tillyMode("live")).toBe("live");
    expect(tillyMode("anything else")).toBe("live");
    expect(tillyMode("fixture")).toBe("fixture");
  });

  it("the store build is live even with EXPO_PUBLIC_TILLY=fixture (pn13)", () => {
    expect(tillyMode("fixture", true)).toBe("live");
    expect(tillyMode(undefined, true)).toBe("live");
    expect(tillyMode("fixture", false)).toBe("fixture");
    // And through the real variables: the marker wins over the fixture switch.
    vi.stubEnv("EXPO_PUBLIC_TILLY", "fixture");
    expect(tillyMode()).toBe("fixture");
    vi.stubEnv("EXPO_PUBLIC_STORE_BUILD", "1");
    expect(tillyMode()).toBe("live");
    vi.unstubAllEnvs();
  });

  it("an API error becomes a plain message", async () => {
    const fetchFn = vi.fn(async () => ({ ok: false, status: 429, json: async () => ({ error: { message: "Too many Asks. Try again in a minute." } }) }) as unknown as Response);
    const t = liveTilly({ baseUrl: "https://api.test", getToken: async () => null, deviceId: "d", fetch: fetchFn as unknown as typeof fetch });
    await expect(t.quota()).rejects.toThrow("Too many Asks. Try again in a minute.");
  });
});

describe("voice notes on phones", () => {
  it("record speech as mono AAC and say what the file is", () => {
    // expo-audio's HIGH_QUALITY preset (AAC in .m4a on both phones), cut down for speech.
    const high = { extension: ".m4a", sampleRate: 44100, numberOfChannels: 2, bitRate: 128000, android: { outputFormat: "mpeg4", audioEncoder: "aac" } };
    expect(speechOptions(high)).toEqual({ ...high, numberOfChannels: 1, bitRate: 48000 });
    expect(mimeForUri("file:///cache/rec-1.m4a")).toBe("audio/mp4");
    expect(mimeForUri("file:///cache/rec-1.3gp")).toBe("audio/3gpp");
    expect(mimeForUri("file:///cache/rec-1.WEBM?x=1")).toBe("audio/webm");
  });
});

describe("posters", () => {
  it("only photos up to 5 MB", () => {
    expect(checkImage("image/png", 1000)).toBe("ok");
    expect(checkImage("image/svg+xml", 1000)).toBe("wrong_type");
    expect(checkImage("image/jpeg", 6 * 1024 * 1024)).toBe("too_big");
  });

  it("the fixture reads a known poster, keeps its weekday and needs every field before sending", async () => {
    const now = Date.parse("2026-12-02T12:00:00Z");
    const p = fixturePosters({ posters: W.posters, anchor: W.anchor, now: () => now, newId: () => "11111111-1111-4111-8111-111111111111" });
    const s = await p.readPoster({ uri: "blob:x", mimeType: "image/png", bytes: 10, name: "amapiano-friday.png" });
    expect(s.fields).toMatchObject({ title: "Amapiano Friday with DJ Kito Wave", venueName: "Pulse Club, Westlands", ageLimit: 18 });
    const startsAt = (s.fields as { startsAt: string }).startsAt;
    expect(new Date(Date.parse(startsAt)).getUTCDay()).toBe(5); // still a Friday
    expect(Date.parse(startsAt)).toBeGreaterThan(now);
    expect(s.missing).toEqual([]);
    const unknown = await p.readPoster({ uri: "blob:y", mimeType: "image/png", bytes: 10, name: "my-photo.png" });
    expect(unknown.missing).toEqual(["title", "startsAt", "venueName"]);
    await expect(p.confirm(unknown.id, unknown.fields, false)).rejects.toThrow();
    const sent = await p.confirm(s.id, s.fields, true);
    expect(sent).toMatchObject({ status: "in_review", consentReusePoster: true });
  });

  it("live: one-time upload link, PUT, then the submission, through packages/contracts", async () => {
    const call = vi.fn(async (name: string) => {
      if (name === "startPosterUpload") return { posterPath: "a/b.png", uploadUrl: "https://store.test/up", expiresAt: "2026-12-02T12:10:00Z" };
      return { id: "s1" };
    });
    const put = vi.fn(async (url: string) => (url === "blob:p" ? ({ blob: async () => new Blob(["img"]) } as unknown as Response) : ({ ok: true } as Response)));
    const p = livePosters({ call } as unknown as Client, put as unknown as typeof fetch);
    await p.readPoster({ uri: "blob:p", mimeType: "image/jpeg", bytes: 3, name: "x.jpg" });
    expect(call.mock.calls.map((c) => c[0])).toEqual(["startPosterUpload", "createSubmission"]);
    expect(call).toHaveBeenCalledWith("startPosterUpload", { body: { contentType: "image/jpeg", bytes: 3 } });
    expect(call).toHaveBeenCalledWith("createSubmission", { body: { kind: "event", channel: "app", posterPath: "a/b.png" } });
    expect(put).toHaveBeenCalledWith("https://store.test/up", expect.objectContaining({ method: "PUT" }));
    await p.confirm("s1", { title: "x" }, false);
    expect(call).toHaveBeenLastCalledWith("confirmSubmission", { params: { submissionId: "s1" }, body: { kind: "event", fields: { title: "x" }, hasRights: true, consentReusePoster: false } });
  });
});
