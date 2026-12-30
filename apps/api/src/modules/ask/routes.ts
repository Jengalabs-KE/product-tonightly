/**
 * The Ask module's JSON routes (contract.ts): quota, feedback, voice uploads, the Take helper and
 * Tilly's picks for a Plan. `POST /ask` itself streams (stream.ts).
 */
import { randomUUID } from "node:crypto";
import { agentOff, ASK_CITY, OFF } from "../../lib/agent-pause";
import { bad, conflict, forbidden, notFound, unavailable } from "../../lib/errors";
import { explorePicksPort } from "../pitches/candidates";
import { refuseAfterNo } from "../consents/switch";
import { lightClean, redactPII, SuggestAgent, totalUsd, type TakeDraft } from "./agents";
import type { AskHandlers } from "./binder";
import { NO_YES, SAID_NO, saidYes, tillyMay } from "./said-no";
import { askRuntime } from "./runtime";
import { paidStep } from "./paid";
import { askerOf, quotaOf, transcribe } from "./stream";
import { CapReached, PlanNotOpen, planForPicks, suggestPorts } from "./suggest";
import { VOICE_TYPES } from "./voice";

const FEEDBACK_LIMIT = [{ name: "ask.feedback.hour", windowSeconds: 3600, max: 10 }];
const DRAFT_LIMIT = [{ name: "ask.take_draft.day", windowSeconds: 86400, max: 10 }];
const UPLOAD_LIMIT = [{ name: "ask.voice_upload.day", windowSeconds: 86400, max: 30 }];


export const askHandlers: AskHandlers = {
  async askQuota({ deps, auth, ip, deviceId }) {
    const rt = await askRuntime(deps);
    return quotaOf(rt, await askerOf(deps, auth, ip, deviceId));
  },

  async askFeedback({ deps, user, params, body }) {
    if (body.runId && body.runId !== params.runId) throw bad("That answer id does not match.", [{ path: "body.runId", message: "Must match the path." }]);
    await deps.limiter.hit(FEEDBACK_LIMIT, `user:${user.userId}`);
    const [run] = await deps.db.service(user.userId, (tx) => tx<{ parsedIntent: Record<string, unknown> | null }[]>`
      select parsed_intent from public.agent_runs where id = ${params.runId} and user_id = ${user.userId} and agent = 'finder'`);
    if (!run) throw notFound("No such answer.");
    const rt = await askRuntime(deps);
    if (body.kind === "missing") {
      // What they wanted and did not get counts as demand (the parsed intent, never their words).
      await rt.catalog.insert({ kind: "demand", query: "", structured: run.parsedIntent ?? {}, foundBy: params.runId });
    } else {
      if (!body.refId) throw bad("Say which card is wrong.", [{ path: "body.refId", message: "Required when kind is wrong." }]);
      // Only a listed place or event, or a live find ("live:..."), can be reported.
      if (!body.refId.startsWith("live:")) {
        const id = /^[0-9a-f-]{36}$/i.test(body.refId) ? body.refId : null;
        const [known] = id
          ? await deps.db.service(user.userId, (tx) => tx<{ n: number }[]>`
              select (exists (select 1 from public.places where id = ${id}) or exists (select 1 from public.events where id = ${id}))::int as n`)
          : [];
        if (!known?.n) throw bad("That card isn't one of ours.", [{ path: "body.refId", message: "Unknown place or event." }]);
      }
      await rt.catalog.insert({ kind: "correction", subjectId: body.refId, note: redactPII(body.note), foundBy: params.runId });
    }
    return { ok: true as const };
  },

  async startVoiceUpload({ deps, user, body }) {
    const rt = await askRuntime(deps);
    if (!rt.voice) throw unavailable("Voice isn't available right now. Type your Ask instead.");
    // A note is for an Ask or a Take draft: with both paused there is nothing to upload it for.
    if ((await agentOff(deps, "finder", ASK_CITY)) && (await agentOff(deps, "take_helper", ASK_CITY))) throw unavailable(OFF.voice);
    await deps.limiter.hit(UPLOAD_LIMIT, `user:${user.userId}`);
    const ext = VOICE_TYPES[body.contentType]!;
    const voicePath = `${user.userId}/${randomUUID()}.${ext}`;
    // Written down first, so a note that never reaches Tilly is still swept (sweepVoiceNotes).
    await deps.db.service(user.userId, async (tx) => {
      await refuseAfterNo(tx, user.userId, "microphone", "Voice notes are off. Turn on the microphone in Settings, or type instead.");
      await tx`insert into public.ask_voice_uploads (path, user_id) values (${voicePath}, ${user.userId})`;
    });
    const link = await rt.voice.signUpload(voicePath);
    return { voicePath, uploadUrl: link.url, expiresAt: link.expiresAt.toISOString() };
  },

  async takeDraft({ deps, auth, user, ip, deviceId, body }) {
    const refusal = async (): Promise<string | null> => {
      if (await agentOff(deps, "take_helper", ASK_CITY)) return OFF.takeDraft;
      const may = await tillyMay(deps, user.userId);
      if (may !== "go") return may === "no" ? SAID_NO.takeDraft : OFF.takeDraft;
      return body.voicePath && !(await saidYes(deps, user.userId)) ? NO_YES.takeVoice : null;
    };
    const refused = await refusal();
    if (refused) {
      // The note is not listened to, and not kept.
      if (body.voicePath?.startsWith(`${user.userId}/`)) await (await askRuntime(deps)).voice?.remove(body.voicePath).catch(() => undefined);
      throw unavailable(refused);
    }
    await deps.limiter.hit(DRAFT_LIMIT, `user:${user.userId}`);
    const [place] = await deps.db.service(user.userId, (tx) => tx<{ id: string }[]>`
      select id from public.places where id = ${body.placeId} and listing_status = 'live'`);
    if (!place) throw notFound("No such place.");
    if (body.voicePath && !body.voicePath.startsWith(`${user.userId}/`)) throw forbidden("That voice note is not yours.");
    const rt = await askRuntime(deps);
    const asker = await askerOf(deps, auth, ip, deviceId);
    let transcript = body.text ?? "";
    let heard: string | null = null;
    let sttCost = 0;
    if (body.voicePath) {
      // Speech to text books and settles its own spend (paidStep inside transcribe).
      const t = await transcribe(rt, asker, body.voicePath, deps);
      if (!t.ok) throw unavailable(t.message);
      transcript = heard = t.text;
      sttCost = t.costUsd;
      // Listening takes a while: a no saved meanwhile counts before the words are read.
      const late = await refusal();
      if (late) throw unavailable(late);
    }
    // Only a saved yes lets the words go to a model.
    const step = !(await saidYes(deps, user.userId)) ? ({ ok: false, why: "no_yes" } as const) : await paidStep(rt, user.userId, "asks", rt.est.takeDraft, async () => {
      const r = await rt.tilly.takeHelper.draft({ authorId: user.userId, placeId: body.placeId, text: transcript });
      // A call that failed after it was sent may have been billed: the estimate stays booked.
      if (r.draft.maybeBilled) return { value: r.draft, actual: rt.est.takeDraft };
      return { value: r.draft, actual: r.draft.costUsd > 0 ? [{ service: "tier_s" as const, usd: r.draft.costUsd }] : [] };
    });
    const draft: TakeDraft | undefined = step.ok ? step.value : undefined;
    const modelCost = draft?.maybeBilled ? totalUsd(rt.est.takeDraft) : (draft?.costUsd ?? 0);
    const total = sttCost + modelCost;
    await deps.db.service(user.userId, (tx) => tx`
      insert into public.agent_runs (agent, user_id, trigger, model_tiers, tool_calls, cost_micro_usd, outcome, prompt_version)
      values ('take_helper', ${user.userId}, ${heard !== null ? "take_voice" : "take_text"}, ${modelCost > 0 ? ["S"] : []}, ${heard !== null ? 1 : 0},
              ${Math.round(total * 1_000_000)}, ${draft ? "drafted" : `drafted:rules:${step.ok ? "model" : step.why}`}, 'take_helper@b28.1')`);
    if (!draft) {
      // The tier S breaker is tripped, or the month is used up: the person's own words, filler removed, no model.
      return {
        heard,
        transcript,
        text: lightClean(transcript),
        scores: [],
        tags: [],
        privacyWarnings: /(?:\+?254|\b0)[\s-]?(?:7|1)\d{2}[\s-]?\d{3}[\s-]?\d{3}\b/.test(transcript) ? ["Your note has a phone number. Remove it before posting?"] : [],
        checks: [!step.ok && step.why === "no_yes" ? NO_YES.takeText : "Draft help is busy right now; this is your note with filler words removed."],
      };
    }
    return { heard, transcript: draft.transcript, text: draft.text, scores: draft.scores, tags: draft.tags, privacyWarnings: draft.privacyWarnings, checks: draft.checks };
  },

  async tillyPicks({ deps, user, params, body }) {
    const plan = await planForPicks(deps, params.planId, user.userId);
    if (!plan.open) throw conflict("plan_closed", "This Plan is already decided.");
    if (await agentOff(deps, "suggest", plan.citySlug)) return { kind: "off" as const, message: OFF.picks };
    const rt = await askRuntime(deps);
    const agent = new SuggestAgent({ ports: suggestPorts(deps, rt.catalog, user.userId), audit: rt.tilly.audit, explore: explorePicksPort(deps, rt.catalog, user.userId) });
    try {
      const r = await agent.run({ planId: params.planId, trigger: body.trigger, groupSize: plan.groupSize, tillyPicksOn: plan.tillyPicksOn, byUserId: user.userId });
      if (r.kind !== "picked") return { kind: r.kind, message: r.message };
      const ids = r.picks.map((p) => p.id);
      const rows = await deps.db.service(user.userId, (tx) => tx<{ id: string; placeId: string | null; eventId: string | null; reason: string | null; flags: { flags?: string[] } }[]>`
        select id, place_id, event_id, reason, hard_limit_flags as flags from public.pitches
         where plan_id = ${params.planId} and by_tilly and status = 'active' and coalesce(place_id, event_id) = any(${ids}::uuid[])`);
      return {
        kind: "picked" as const,
        picks: rows.map((p) => ({ pitchId: p.id, placeId: p.placeId, eventId: p.eventId, reason: p.reason ?? "", flags: p.flags?.flags ?? [] })),
        runsLeft: { picks: r.runsLeft.picks, moreIdeas: r.runsLeft.more_ideas },
      };
    } catch (e) {
      if (e instanceof CapReached) return { kind: "capped" as const, message: "Tilly has already suggested ideas for this Plan. Pitch your own, or search for more." };
      if (e instanceof PlanNotOpen) throw conflict("plan_closed", "This Plan is already decided.");
      throw e;
    }
  },
};

