/**
 * `POST /ask`: the Ask bar and Tilly chat, as a stream of newline-delimited JSON events
 * (contract.ts, AskStreamEvent), in the order B15's phone screens read them:
 *
 *   run → heard (voice only) → understood → searching (ours) → options (1) → searching (web) →
 *   options (2) → answer      (or error; a question refused before it is read gets the error alone)
 *
 * Who may ask: anyone. Signed-out visitors get 10 Asks a day per IP and device, from our data
 * only; members get 20 Asks and 5 live web Asks a day (founder decision #18) and $0.50 of Tilly a
 * month. Everything paid passes the company breakers first (plan/03 section 7).
 *
 * The run is written to `agent_runs` (costs, tiers, level, the parsed intent) and the redacted
 * words to `ask_texts` (kept 90 days). If the phone goes away, paid steps that have not started
 * are skipped.
 */
import type { Hono } from "hono";
import { stream } from "hono/streaming";
import { randomUUID } from "node:crypto";
import type { Deps } from "../../deps";
import { bad, forbidden, unauthorised } from "../../lib/errors";
import { agentOff, ASK_CITY, OFF } from "../../lib/agent-pause";
import { callerIp, type AuthInfo } from "../../lib/http";
import { CLASS_LIMITS, ipKey } from "../../lib/limits";
import { guardAnswer } from "../../lib/venue-guard";
import { latestConsent, readConsent } from "../consents/switch";
import { COPY, GOOD_TO_KNOW, MAX_VOICE_SECONDS, audioSeconds, freshnessLabel, redactPII, sttCost, type FinderAnswer, type FinderOption, type FinderEvent, type StructuredQuery, type UserContext } from "./agents";
import { heldFrom, type Held } from "../../../../../services/agents/src/guardrails/said";
import { callerAuth, jsonBody } from "./binder";
import { AskBody, type AskQuota, type AskStreamEvent } from "./contract";
import { askLevel1 } from "./level1";
import { paidStep } from "./paid";
import { latestTilly, NO_YES, NOT_NOW, SAID_NO, saidYes, tillyMay } from "./said-no";
import { askRuntime, isOptedOut, limitsOf, type AskRuntime } from "./runtime";
import { VOICE_MAX_BYTES } from "./voice";

export const PROMPT_VERSION = "finder@b28.1";
const ANON_ASKS = 10;

export interface Asker {
  user: UserContext;
  member: boolean;
}

export async function quotaOf(rt: AskRuntime, a: Asker): Promise<AskQuota> {
  const q = rt.tilly.finder.quota;
  if (!a.user.signedIn) {
    const used = await q.used(a.user.userId, "asks");
    return { asksLeft: Math.max(0, ANON_ASKS - used), asksPerDay: ANON_ASKS, liveLeft: 0, livePerDay: 0 };
  }
  const [asks, live] = await Promise.all([q.used(a.user.userId, "asks"), q.used(a.user.userId, "live_asks")]);
  const livePerDay = a.member && rt.setup.liveWeb ? rt.limits.liveWebPerDay : 0;
  return {
    asksLeft: Math.max(0, rt.limits.requestsPerDay - asks),
    asksPerDay: rt.limits.requestsPerDay,
    liveLeft: Math.max(0, livePerDay - live),
    livePerDay,
  };
}

/** Who is asking, with their hard limits. Visitors are "anon:ip:<IP key>|dev:<device>". */
export async function askerOf(deps: Deps, auth: AuthInfo | null, ip: string, deviceId: string | null, channel: "app" | "web" = "app"): Promise<Asker> {
  if (!auth) {
    const device = (deviceId ?? "").slice(0, 128).replace(/[|]/g, "");
    return {
      member: false,
      user: { userId: `anon:ip:${ipKey(ip)}|${device ? `dev:${device}` : ""}`, city: "Nairobi", channel, limits: { diet: [], allergies: [], noAlcohol: false }, signedIn: false, phoneVerified: false, liveWebAllowed: false },
    };
  }
  const { limits, member } = await limitsOf(deps, auth.userId);
  return {
    member,
    // Web guests in a Plan can Ask from our data; live web search is for members (it costs money).
    user: { userId: auth.userId, city: "Nairobi", channel, limits, signedIn: true, phoneVerified: member, liveWebAllowed: member },
  };
}

/** The IDs of the options that come from our records (a live find has no record). */
const recordIds = (opts: FinderOption[]) => opts.filter((o) => o.origin === "database" && /^[0-9a-f-]{36}$/i.test(o.refId)).map((o) => o.refId);

/** The lines under a list that still speak of something in it. */
function stillApplies(lines: string[] | undefined, options: FinderOption[]): string[] {
  const about = [...(options.some((o) => o.grownUps) ? [...Object.values(GOOD_TO_KNOW.grownUps), ...Object.values(GOOD_TO_KNOW.grownUpsAge)] : []), ...(options.some((o) => o.eats) ? Object.values(GOOD_TO_KNOW.eats) : [])] as string[];
  const kept = (lines ?? []).filter((l) => about.includes(l));
  if (kept.length) return kept;
  // With no bar and no place to eat left, the ride stands alone: where it did already, and where a bar's line went.
  const lang = (["en", "sw"] as const).find((k) => lines?.some((l) => l === GOOD_TO_KNOW.ride[k] || l === GOOD_TO_KNOW.grownUps[k]));
  return lang ? [GOOD_TO_KNOW.ride[lang]] : [];
}

/**
 * The early "options" events go out before the answer, so they are checked here too: Tilly draws no
 * everyday place (shops, offices, clinics). The search and the finder leave them out; this is the last
 * check, against the record as it is now.
 */
export async function showableEvent(deps: Deps, e: FinderEvent): Promise<FinderEvent> {
  if (e.type !== "options") return e;
  const ids = recordIds(e.options);
  if (!ids.length) return e;
  const rows = await deps.db.service(null, (tx) => tx<{ id: string }[]>`
    select id from public.places where id = any(${ids}::uuid[]) and not private.is_going_out(category, subcategory)`);
  const everyday = new Set(rows.map((r) => r.id));
  if (!everyday.size) return e;
  const options = e.options.filter((o) => !everyday.has(o.refId));
  // A line about a kind that is no longer in the list goes with it.
  return { ...e, options, goodToKnow: stillApplies(e.goodToKnow, options) };
}

/**
 * Every answer is checked again just before it is sent, so nothing taken down or closed since it was
 * found (a cached answer can be hours old) is shown: listed places must still be live, open and for
 * going out, events live (and their venue too), still on, and not started yet, and live finds must not come from a source that
 * opted out.
 */
export async function stillShowable(deps: Deps, a: FinderAnswer): Promise<FinderAnswer> {
  if (a.kind !== "options" && a.kind !== "no_results") return a;
  const opts = a.kind === "options" ? a.options : [...a.closest, ...(a.toCheck ?? [])];
  const ids = recordIds(opts);
  const live = new Set<string>();
  if (ids.length) {
    const rows = await deps.db.service(null, (tx) => tx<{ id: string }[]>`
      select id from public.places where id = any(${ids}::uuid[]) and listing_status = 'live' and status not in ('closed_permanently', 'closed_temporarily')
        and private.is_going_out(category, subcategory)
      union all
      select e.id from public.events e left join public.places p on p.id = e.place_id
       where e.id = any(${ids}::uuid[]) and private.event_is_live(e.id) and (e.place_id is null or p.listing_status = 'live')
         and e.status = 'scheduled' and e.starts_at > now()`);
    for (const r of rows) live.add(r.id);
  }
  const now = new Date();
  const keep: FinderOption[] = [];
  for (const o of opts) {
    if (o.origin === "database") {
      if (live.has(o.refId)) keep.push(o);
      continue;
    }
    let ok = true;
    for (const s of o.sources) {
      try {
        if (await isOptedOut(deps, new URL(s.url).hostname, s.url)) ok = false;
      } catch {
        ok = false;
      }
    }
    if (ok) keep.push(o);
  }
  // A saved answer's "checked 2h ago" was true when it was saved: say it again from the check's own time.
  for (const [i, o] of keep.entries()) {
    if (o.freshness && !o.freshness.seenOnly) keep[i] = { ...o, freshness: { ...o.freshness, label: freshnessLabel(o.freshness.checkedAt, now) } };
  }
  if (a.kind === "no_results") {
    // Each card stays in the list it came in: what fits, or what is to be checked with the place.
    const toCheck = new Set((a.toCheck ?? []).map((o) => o.refId));
    return { ...a, goodToKnow: stillApplies(a.goodToKnow, keep), closest: keep.filter((o) => !toCheck.has(o.refId)), ...(a.toCheck ? { toCheck: keep.filter((o) => toCheck.has(o.refId)) } : {}) };
  }
  if (keep.length === opts.length) return { ...a, options: keep };
  if (keep.length) return { ...a, options: keep, goodToKnow: stillApplies(a.goodToKnow, keep) };
  return {
    requestId: a.requestId, cost: a.cost, levelReached: a.levelReached, cached: a.cached, intent: a.intent, meta: a.meta,
    kind: "no_results", message: "What I found earlier isn't listed any more. Try again in a moment.", closest: [], notes: a.notes, goodToKnow: stillApplies(a.goodToKnow, []),
    offerAlert: true, feedback: a.feedback, followUps: a.followUps, searched: a.searched,
  };
}

/** The answer as the phone reads it: `runId`, and no internal costs or run details. */
export function publicAnswer(a: FinderAnswer): Record<string, unknown> {
  const out: Record<string, unknown> = { ...a, runId: a.requestId };
  delete out.cost;
  delete out.meta;
  return out;
}

/** How many questions back a talk is read. */
const TALK_TURNS = 10;
/** A voice note does not say whether it follows on: it counts as the same talk when it came this soon after the one before. */
const TALK_GAP_MS = 60 * 60_000;

/**
 * The question this one follows, and what the talk so far said about an age, an allergy or a drink.
 * It is worked out from what each question already keeps, so nothing is written a second time.
 */
async function talkBefore(deps: Deps, userId: string, runId: string): Promise<{ previous?: StructuredQuery; held?: Held }> {
  const rows = await deps.db.service(userId, (tx) => tx<{ id: string; parsedIntent: StructuredQuery | null; body: string | null; trigger: string; startedAt: Date }[]>`
    select r.id, r.parsed_intent, t.body, r.trigger, r.started_at
      from public.agent_runs r left join public.ask_texts t on t.run_id = r.id
     where r.user_id = ${userId} and r.agent = 'finder'
       and r.started_at <= (select started_at from public.agent_runs where id = ${runId} and user_id = ${userId} and agent = 'finder')
     order by r.started_at desc, (r.id = ${runId}) desc limit ${TALK_TURNS}`);
  if (rows[0]?.id !== runId) return {};
  const talk = [rows[0]];
  for (const [i, r] of rows.slice(1).entries()) {
    const after = rows[i]!;
    const follows = after.trigger === "ask_follow_up" || (after.trigger === "ask_voice" && new Date(after.startedAt).getTime() - new Date(r.startedAt).getTime() < TALK_GAP_MS);
    if (!follows) break;
    talk.push(r);
  }
  return {
    previous: rows[0].parsedIntent ?? undefined,
    held: heldFrom(talk.reverse().map((r) => ({ text: r.body ?? undefined, read: r.parsedIntent ?? undefined }))),
  };
}

/**
 * One row per Ask in `agent_runs`, the redacted words in `ask_texts`, in one transaction. Words heard
 * in a voice note, and what was read from them, are left out if the person has said no to the
 * microphone since the note was heard (the lock orders this save and that answer). Words and what was
 * read from them are left out of every Ask after a no to Tilly, also one saved while the answer was
 * worked out, and when that answer cannot be read.
 */
export async function recordRun(deps: Deps, a: Asker, answer: FinderAnswer, text: string, trigger: string, extraCostUsd = 0): Promise<void> {
  const m = answer.meta;
  const userId = a.user.signedIn ? a.user.userId : null;
  const costMicro = Math.round((answer.cost.totalUsd + extraCostUsd) * 1_000_000);
  await deps.db.service(userId, async (tx) => {
    const tilly = userId ? await tx.savepoint((sp) => latestTilly(sp, userId)).catch(() => "unread" as const) : null;
    const tillyGo = tilly !== "unread" && tilly?.granted !== false;
    const keep = tillyGo && (!userId || trigger !== "ask_voice" || (await latestConsent(tx, userId, "microphone"))?.granted !== false);
    await tx`
      insert into public.agent_runs (id, agent, user_id, trigger, level_used, model_tiers, tokens_in, tokens_out, tool_calls,
                                     cost_micro_usd, latency_ms, outcome, prompt_version, parsed_intent)
      values (${answer.requestId}, 'finder', ${userId}, ${trigger}, ${answer.levelReached >= 1 ? answer.levelReached : null},
              ${m?.tiers ?? []}, ${m?.tokensIn ?? 0}, ${m?.tokensOut ?? 0}, ${m?.toolCalls ?? 0}, ${costMicro}, ${m?.durationMs ?? null},
              ${`${answer.kind}${answer.cached ? ":cached" : ""}:${m?.parsedBy ?? "none"}`}, ${PROMPT_VERSION},
              ${keep && m?.query ? tx.json(m.query as never) : null})`;
    if (userId && keep) await tx`insert into public.ask_texts (run_id, body) values (${answer.requestId}, ${redactPII(text).slice(0, 500)})`;
  });
}

export function mountAskStream(app: Hono, deps: Deps): void {
  app.post("/ask", async (c) => {
    const ip = callerIp(c, deps.config.trustProxy);
    const raw = await jsonBody(c);
    const parsed = AskBody.safeParse(raw);
    if (!parsed.success) throw bad("Check the body.", parsed.error.issues.map((i) => ({ path: ["body", ...i.path.map(String)].join("."), message: i.message })));
    const body = parsed.data;
    const asker = await askerOf(deps, await callerAuth(deps, c), ip, c.req.header("x-device-id") ?? null, body.channel);
    // A burst limit on top of the daily caps (the daily ones are Tilly's, below).
    // Visitors are keyed by IP and device together (many phones share a mobile IP).
    await deps.limiter.hit(CLASS_LIMITS.chat, asker.user.signedIn ? `user:${asker.user.userId}` : asker.user.userId);
    if (body.mode === "voice" && !asker.user.signedIn) throw unauthorised("Sign in to ask by voice.");
    if (body.voicePath && !body.voicePath.startsWith(`${asker.user.userId}/`)) throw forbidden("That voice note is not yours.");
    const rt = await askRuntime(deps);
    // Staff paused Tilly (console, Agents): nothing is read, searched, counted or recorded.
    const off = await agentOff(deps, "finder", ASK_CITY);
    /** Only a saved yes lets the words go to an outside provider. */
    const mayLeave = () => saidYes(deps, asker.user.signedIn ? asker.user.userId : null);
    /** The line that ends this Ask, or null: staff paused Tilly, the person said no, or their answer cannot be read. */
    const refusal = async (): Promise<AskStreamEvent | null> => {
      if (off) return { type: "error", message: OFF.ask };
      const may = await tillyMay(deps, asker.user.signedIn ? asker.user.userId : null);
      if (may === "no") return { type: "error", message: SAID_NO[body.channel === "web" ? "web" : "app"], code: "consent_needed" };
      if (may === "unknown") return { type: "error", message: NOT_NOW };
      // A voice note goes to a speech provider, so it needs a yes.
      return body.mode === "voice" && !(await mayLeave()) ? { type: "error", message: NO_YES.voice } : null;
    };
    const refused = await refusal();
    if (refused && body.voicePath) await rt.voice?.remove(body.voicePath).catch(() => undefined);
    const { previous, held } = !refused && body.followUpOf && asker.user.signedIn ? await talkBefore(deps, asker.user.userId, body.followUpOf) : {};
    const runId = randomUUID();
    const signal = c.req.raw.signal;

    c.header("content-type", "application/x-ndjson; charset=utf-8");
    c.header("cache-control", "no-store");
    c.header("x-content-type-options", "nosniff");
    // A buffering proxy would hold every event until the end.
    c.header("x-accel-buffering", "no");
    return stream(c, async (s) => {
      const send = async (e: AskStreamEvent) => {
        // pt4: a stream does not pass the outlet as one body, so each line is checked here.
        const safe = await guardAnswer(deps, e);
        if (!s.aborted) await s.write(JSON.stringify(safe) + "\n");
      };
      try {
        // A refusal stands alone: a `run` line would have the phone count a question as asked.
        if (refused) {
          await send(refused);
          return;
        }
        await send({ type: "run", runId, quota: await quotaOf(rt, asker) });
        let text = body.text ?? "";
        let sttCost = 0;
        if (body.mode === "voice") {
          const heard = await transcribe(rt, asker, body.voicePath!, deps);
          if (!heard.ok) {
            await send({ type: "error", message: heard.message });
            return;
          }
          text = heard.text;
          sttCost = heard.costUsd;
          // Listening takes a while: a no saved meanwhile counts before the words are read.
          const late = await refusal();
          if (late) {
            await send(late);
            return;
          }
          await send({ type: "heard", text });
        }
        // One after another, so a checked event keeps its place. A check that fails sends nothing.
        let events = Promise.resolve();
        const yes = await mayLeave();
        // No yes: rules only. `liveWebAllowed` keeps that answer apart from the ones saved for people who said yes.
        let { answer } = await askLevel1(rt, yes ? asker.user : { ...asker.user, liveWebAllowed: false }, text, {
          rulesOnly: !yes,
          requestId: runId,
          previous,
          held,
          signal,
          // Reading web pages is the extraction agent's work, with its own switch.
          webOff: await agentOff(deps, "extraction", ASK_CITY),
          // A no to Tilly saved while the answer is worked out: the words are not searched on the web.
          stopWeb: async () => asker.user.signedIn && (await tillyMay(deps, asker.user.userId)) !== "go",
          onEvent: (e: FinderEvent) => {
            events = events
              .then(async () => send((await showableEvent(deps, e)) as AskStreamEvent))
              .catch((x: Error) => deps.log.error("ask event not sent", { error: x.message.slice(0, 200) }));
          },
        });
        await events;
        // A visitor is told what signing in adds, not that Tilly is short of something.
        if (!asker.user.signedIn && rt.setup.liveWeb && "notes" in answer) answer = { ...answer, notes: answer.notes.map((n) => (n === COPY.rulesOnly ? COPY.signInForLive : n)) };
        await recordRun(deps, asker, answer, text, body.mode === "voice" ? "ask_voice" : body.followUpOf ? "ask_follow_up" : "ask_text", sttCost).catch((e: Error) =>
          deps.log.error("ask run not recorded", { error: e.message.slice(0, 200) }),
        );
        await send({ type: "answer", answer: publicAnswer(await stillShowable(deps, answer)), quota: await quotaOf(rt, asker) });
      } catch (e) {
        deps.log.error("ask failed", { error: e instanceof Error ? `${e.name}: ${e.message}`.slice(0, 300) : "unknown" });
        await send({ type: "error", message: NOT_NOW });
      }
    });
  });
}

/** US$ for one note at the host's real price, never less than the seconds the host bills at least. */
const sttUsd = (rt: AskRuntime, seconds: number) => sttCost(seconds, rt.sttPricePerMin, rt.sttMinSeconds);

/**
 * Voice note to text (tier STT). The note's real length is read from the file (services/agents
 * live/audio-length.ts); only M4A and PCM WAV can be measured, so only they are accepted, and only
 * up to 61 seconds. That length is booked against the person's month and the stt breaker before the
 * host is called. The note is deleted at once, whatever happens.
 */
export async function transcribe(
  rt: AskRuntime,
  a: Asker,
  path: string,
  deps: Deps,
): Promise<{ ok: true; text: string; costUsd: number; seconds: number; language?: string } | { ok: false; message: string }> {
  if (!rt.voice) return { ok: false, message: "Voice isn't available right now. Type your Ask instead." };
  const voice = rt.voice;
  try {
    // A note that was waiting when the person withdrew is not listened to (and is deleted below).
    const mic = await deps.db.service(a.user.userId, (tx) => readConsent(tx, a.user.userId, "microphone"));
    if (mic?.granted === false) return { ok: false, message: "Voice notes are off. Turn on the microphone in Settings, or type instead." };
    const info = await voice.info(path);
    if (!info) return { ok: false, message: "I didn't get your voice note. Try again." };
    if (info.bytes > VOICE_MAX_BYTES) return { ok: false, message: "That voice note is too long. Keep it under a minute." };
    // The length is read from the file itself (what a decoder will play), before any host is paid.
    // A size says nothing about length, so a file we cannot measure is refused.
    const audio = await voice.download(path);
    const seconds = audioSeconds(audio, info.contentType);
    if (seconds === undefined) return { ok: false, message: "That voice note's format isn't supported. Update the app and try again." };
    if (seconds > MAX_VOICE_SECONDS + 1) return { ok: false, message: "That voice note is too long. Keep it under a minute." };
    const estimate = [{ service: "stt" as const, usd: sttUsd(rt, Math.ceil(seconds) + 1) }];
    let r;
    try {
      r = await paidStep(rt, a.user.userId, "voice_seconds", estimate, async () => {
        // Each note counts as its longest (60 s): 20 notes a day. Counted only once the money is booked.
        if (!(await rt.tilly.finder.quota.take(a.user.userId, "voice_seconds", 20 * MAX_VOICE_SECONDS, MAX_VOICE_SECONDS))) {
          return { value: null, actual: [] };
        }
        const res = await rt.stt.transcribe({ audio, mimeType: info.contentType, seconds });
        return { value: res.data, actual: [{ service: "stt", usd: res.costUsd }] };
      });
    } catch {
      return { ok: false, message: "I couldn't make out that note. Try again, or type it." };
    }
    if (!r.ok) return { ok: false, message: r.why === "month" ? "You've used this month's voice and live searches. Type your Ask instead." : "Voice is busy right now. Type your Ask instead." };
    if (!r.value) return { ok: false, message: "That's a lot of voice today. Type your Ask instead." };
    const heard = r.value;
    if (heard.seconds > MAX_VOICE_SECONDS + 15) return { ok: false, message: "That voice note is too long. Keep it under a minute." };
    const text = heard.text.trim();
    if (!text) return { ok: false, message: "I couldn't hear anything in that note. Try again, or type it." };
    const costUsd = sttUsd(rt, Math.min(heard.seconds, seconds + 1));
    return { ok: true, text: text.slice(0, 500), costUsd, seconds: heard.seconds, language: heard.language };
  } finally {
    // The register row stays: the upload link lives 2 hours and could be used again, so the sweep
    // deletes the path once more after the link has expired (sweepVoiceNotes).
    await voice.remove(path).catch(() => undefined);
  }
}
