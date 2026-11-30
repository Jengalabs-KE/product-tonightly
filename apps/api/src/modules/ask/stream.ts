/**
 * `POST /ask`: the Ask bar and Tilly chat, as a stream of newline-delimited JSON events
 * (contract.ts, AskStreamEvent), in the order B15's phone screens read them:
 *
 *   run → heard (voice only) → understood → searching (ours) → options (1) → searching (web) →
 *   options (2) → answer      (or error)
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
import { callerIp, type AuthInfo } from "../../lib/http";
import { CLASS_LIMITS, ipKey } from "../../lib/limits";
import { MAX_VOICE_SECONDS, redactPII, type FinderAnswer, type FinderEvent, type StructuredQuery, type UserContext } from "./agents";
import { callerAuth, jsonBody } from "./binder";
import { AskBody, type AskQuota, type AskStreamEvent } from "./contract";
import { askRuntime, limitsOf, type AskRuntime } from "./runtime";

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

/** The answer as the phone reads it: `runId`, and no internal costs or run details. */
export function publicAnswer(a: FinderAnswer): Record<string, unknown> {
  const out: Record<string, unknown> = { ...a, runId: a.requestId };
  delete out.cost;
  delete out.meta;
  return out;
}

async function previousQuery(deps: Deps, userId: string, runId: string): Promise<StructuredQuery | undefined> {
  const [row] = await deps.db.service(userId, (tx) => tx<{ parsedIntent: StructuredQuery | null }[]>`
    select parsed_intent from public.agent_runs where id = ${runId} and user_id = ${userId} and agent = 'finder'`);
  return row?.parsedIntent ?? undefined;
}

/** One row per Ask in `agent_runs`, the redacted words in `ask_texts`, in one transaction. */
export async function recordRun(deps: Deps, a: Asker, answer: FinderAnswer, text: string, trigger: string, extraCostUsd = 0): Promise<void> {
  const m = answer.meta;
  const userId = a.user.signedIn ? a.user.userId : null;
  const costMicro = Math.round((answer.cost.totalUsd + extraCostUsd) * 1_000_000);
  await deps.db.service(userId, async (tx) => {
    await tx`
      insert into public.agent_runs (id, agent, user_id, trigger, level_used, model_tiers, tokens_in, tokens_out, tool_calls,
                                     cost_micro_usd, latency_ms, outcome, prompt_version, parsed_intent)
      values (${answer.requestId}, 'finder', ${userId}, ${trigger}, ${answer.levelReached >= 1 ? answer.levelReached : null},
              ${m?.tiers ?? []}, ${m?.tokensIn ?? 0}, ${m?.tokensOut ?? 0}, ${m?.toolCalls ?? 0}, ${costMicro}, ${m?.durationMs ?? null},
              ${`${answer.kind}${answer.cached ? ":cached" : ""}:${m?.parsedBy ?? "none"}`}, ${PROMPT_VERSION},
              ${m?.query ? tx.json(m.query as never) : null})`;
    if (userId) await tx`insert into public.ask_texts (run_id, body) values (${answer.requestId}, ${redactPII(text).slice(0, 500)})`;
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
    await deps.limiter.hit(CLASS_LIMITS.chat, asker.user.signedIn ? `user:${asker.user.userId}` : `ip:${ipKey(ip)}`);
    if (body.mode === "voice" && !asker.user.signedIn) throw unauthorised("Sign in to ask by voice.");
    if (body.voicePath && !body.voicePath.startsWith(`${asker.user.userId}/`)) throw forbidden("That voice note is not yours.");
    const rt = await askRuntime(deps);
    const previous = body.followUpOf && asker.user.signedIn ? await previousQuery(deps, asker.user.userId, body.followUpOf) : undefined;
    const runId = randomUUID();
    const signal = c.req.raw.signal;

    c.header("content-type", "application/x-ndjson; charset=utf-8");
    c.header("cache-control", "no-store");
    c.header("x-content-type-options", "nosniff");
    return stream(c, async (s) => {
      const send = async (e: AskStreamEvent) => {
        if (!s.aborted) await s.write(JSON.stringify(e) + "\n");
      };
      try {
        await send({ type: "run", runId, quota: await quotaOf(rt, asker) });
        let text = body.text ?? "";
        let sttCost = 0;
        if (body.mode === "voice") {
          const heard = await transcribe(rt, asker, body.voicePath!);
          if (!heard.ok) {
            await send({ type: "error", message: heard.message });
            return;
          }
          text = heard.text;
          sttCost = heard.costUsd;
          await send({ type: "heard", text });
        }
        const events: Promise<void>[] = [];
        const answer = await rt.tilly.finder.ask(asker.user, text, {
          requestId: runId,
          previous,
          signal,
          onEvent: (e: FinderEvent) => {
            events.push(send(e as AskStreamEvent));
          },
        });
        await Promise.all(events);
        await recordRun(deps, asker, answer, text, body.mode === "voice" ? "ask_voice" : body.followUpOf ? "ask_follow_up" : "ask_text", sttCost).catch((e: Error) =>
          deps.log.error("ask run not recorded", { error: e.message.slice(0, 200) }),
        );
        await send({ type: "answer", answer: publicAnswer(answer), quota: await quotaOf(rt, asker) });
      } catch (e) {
        deps.log.error("ask failed", { error: e instanceof Error ? `${e.name}: ${e.message}`.slice(0, 300) : "unknown" });
        await send({ type: "error", message: "I can't answer right now. You can still search our places and events." });
      }
    });
  });
}

/** Voice note to text (tier STT), billed to the stt breaker and the person's month; the note is deleted at once. */
export async function transcribe(
  rt: AskRuntime,
  a: Asker,
  path: string,
): Promise<{ ok: true; text: string; costUsd: number; seconds: number; language?: string } | { ok: false; message: string }> {
  if (!rt.voice) return { ok: false, message: "Voice isn't available right now. Type your Ask instead." };
  const voice = rt.voice;
  const info = await voice.info(path);
  if (!info) return { ok: false, message: "I didn't get your voice note. Try again." };
  try {
    const estimate = [{ service: "stt" as const, usd: (MAX_VOICE_SECONDS / 60) * 0.0007 }];
    if (!(await rt.budget.reserve(estimate))) return { ok: false, message: "Voice is busy right now. Type your Ask instead." };
    let costUsd = 0;
    try {
      // Each note counts as its longest (60 s): 20 notes a day.
      if (!(await rt.tilly.finder.quota.take(a.user.userId, "voice_seconds", 20 * MAX_VOICE_SECONDS, MAX_VOICE_SECONDS))) {
        return { ok: false, message: "That's a lot of voice today. Type your Ask instead." };
      }
      const audio = await voice.download(path);
      const r = await rt.stt.transcribe({ audio, mimeType: info.contentType, seconds: Math.min(MAX_VOICE_SECONDS, Math.ceil(audio.byteLength / 4000)) });
      costUsd = r.costUsd;
      await rt.tilly.finder.quota.addSpend(a.user.userId, "voice_seconds", costUsd);
      const text = r.data.text.trim();
      if (!text) return { ok: false, message: "I couldn't hear anything in that note. Try again, or type it." };
      return { ok: true, text: text.slice(0, 500), costUsd, seconds: r.data.seconds, language: r.data.language };
    } catch {
      return { ok: false, message: "I couldn't make out that note. Try again, or type it." };
    } finally {
      await rt.budget.settle(estimate, costUsd > 0 ? [{ service: "stt", usd: costUsd }] : []);
    }
  } finally {
    await voice.remove(path).catch(() => undefined);
  }
}

