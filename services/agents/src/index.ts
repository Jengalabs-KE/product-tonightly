/**
 * Tilly agents service: public entry point.
 *
 * `createTilly()` wires the agents to a model provider and a tool belt.
 * With no arguments it runs fully on fixtures and mocks, which is what the
 * tests and the evaluation use. Pass real adapters to go live (README).
 */
import { AuditLog } from './audit/log.js';
import { BookingAgent, venuePortFor } from './booking/agent.js';
import { Finder } from './finder/router.js';
import { MVP_LIMITS, type BudgetPort, type FinderLimits, type StepEstimates, type UsagePort } from './finder/limits.js';
import type { RuleVocabulary } from './finder/rules.js';
import { FixtureSpeechToText, type SpeechToText } from './live/stt.js';
import { TakeHelper } from './review/take-helper.js';
import { TapRegistry } from './guardrails/approval.js';
import { providerFromEnv } from './model/config.js';
import { DEFAULT_CALL_CAPS, ModelCallCap, type CappedTask } from './model/call-cap.js';
import type { ModelProvider } from './model/provider.js';
import { withRedaction } from './model/redact.js';
import { PlanManager, type ReplanPort } from './plan/manager.js';
import { ReviewHelper, type TakeSink } from './review/helper.js';
import type { Tools } from './tools/interfaces.js';
import { createMockTools } from './tools/mocks/index.js';
import { NAIROBI, systemClock, type CityTime, type Clock } from './util/clock.js';
import { RandomIds, type IdMaker } from './util/ids.js';

export interface TillyOptions {
  model?: ModelProvider;
  tools?: Tools;
  clock?: Clock;
  ids?: IdMaker;
  limits?: FinderLimits;
  tz?: CityTime;
  replan?: ReplanPort;
  /** Keep at most this many audit entries in memory (the API passes a small number). */
  auditMax?: number;
  takes?: TakeSink;
  deleteVoiceNote?: (draftId: string) => Promise<void>;
  /** Per-user meters and company breakers (the API passes its database stores). */
  usage?: UsagePort;
  budget?: BudgetPort;
  /** Tier STT. Defaults to the fixture. */
  stt?: SpeechToText;
  vocabulary?: RuleVocabulary;
  nearAreas?: (area: string) => string[];
  /** False when web search or the page reader is off. */
  liveWeb?: boolean;
  estimates?: StepEstimates;
  sourceAllowed?: (url: string) => Promise<boolean>;
  /**
   * A daily limit on model calls per person for the callers the Ask cap does not cover (Take drafts,
   * plan messages, venue replies). Defaults to an in-process count with `DEFAULT_CALL_CAPS`.
   */
  callCap?: ModelCallCap;
}

export function createTilly(o: TillyOptions = {}) {
  const clock = o.clock ?? systemClock;
  const ids = o.ids ?? new RandomIds();
  // Every model call passes through the redaction wrapper, also for a provider the caller passes in:
  // no phone number, email or M-Pesa code reaches a prompt, whichever agent made it.
  const model = withRedaction(o.model ?? providerFromEnv());
  const callCap = o.callCap ?? new ModelCallCap(clock);
  const tools = o.tools ?? createMockTools(clock, ids);
  const tz = o.tz ?? NAIROBI;
  const audit = new AuditLog(clock, o.auditMax);
  /** Held by the app API only. Agents get `taps.verifier()`. */
  const taps = new TapRegistry(clock, ids);
  const verifier = taps.verifier();

  const finder = new Finder({
    model,
    tools,
    clock,
    ids,
    audit,
    tz,
    limits: o.limits ?? MVP_LIMITS,
    quota: o.usage,
    breaker: o.budget,
    vocabulary: o.vocabulary,
    nearAreas: o.nearAreas,
    liveWeb: o.liveWeb,
    estimates: o.estimates,
    sourceAllowed: o.sourceAllowed,
  });
  const booking = new BookingAgent({
    tools,
    taps: verifier,
    audit,
    clock,
    ids,
    model,
    tz,
    cap: callCap,
    group: { tell: (bookingId: string, text: string): Promise<void> => plans.bookingNews(bookingId, text) },
  });
  const plans = new PlanManager({
    tools,
    taps: verifier,
    audit,
    clock,
    ids,
    model,
    tz,
    venue: venuePortFor(booking),
    cap: callCap,
    replan: o.replan ?? { startReplan: async () => undefined },
  });
  const reviews = new ReviewHelper({
    model,
    taps: verifier,
    audit,
    clock,
    ids,
    sink: o.takes ?? { publish: async () => undefined },
    deleteVoiceNote: o.deleteVoiceNote ?? (async () => undefined),
    cap: callCap,
  });
  const stt = o.stt ?? new FixtureSpeechToText();
  const takeHelper = new TakeHelper({ stt, reviews });
  return { finder, booking, plans, reviews, takeHelper, stt, taps, audit, tools, model };
}

export type Tilly = ReturnType<typeof createTilly>;

export * from './types.js';
export * from './finder/answer.js';
export { Finder, FOLLOW_UPS, refine, type AskOptions } from './finder/router.js';
export {
  MVP_LIMITS,
  V1_LIMITS,
  BUILD_CAPS_USD,
  SERVICES,
  STEP_ESTIMATE,
  stepEstimates,
  type StepEstimates,
  BudgetBreaker,
  UserQuota,
  byService,
  keepHoldWhereUnknown,
  totalUsd,
  type BreakerState,
  type BudgetAlert,
  type BudgetHold,
  type BudgetPort,
  type FinderLimits,
  type Meter,
  type Service,
  type SpendHold,
  type SpendLine,
  type UsagePort,
} from './finder/limits.js';
export { ruleParse, withTypedLimits, DEFAULT_TAGS, DEFAULT_VOCABULARY, type RuleVocabulary, type TagWord } from './finder/rules.js';
export type { StructuredQuery } from './finder/query.js';
export { COPY, saysWhyNoBars } from './guardrails/topic.js';
export { GOOD_TO_KNOW, asksInSwahili, goodToKnow, inWords, withGoodToKnow, withoutCards } from './guardrails/good-to-know.js';
export { redactPII, scrubNames } from './guardrails/pii.js';
export { sanitiseUntrusted } from './guardrails/untrusted.js';
export { extractFromText, type ExtractResult, type ExtractedItem } from './finder/extract.js';
export { liveFromEnv, describeLive, type LiveSetup } from './live/config.js';
export { BraveWebSearch, LiveToolError } from './live/web-search.js';
export { PoliteReader, DEFAULT_DOMAINS } from './live/page-reader.js';
export { type PageReadRows } from './live/page-reads.js';
export { optedOut, type OptOutRule } from './live/opt-out.js';
export { CompatSpeechToText, FixtureSpeechToText, MAX_VOICE_SECONDS, audioKey, sttCost, type SpeechToText, type Transcript } from './live/stt.js';
export { audioSeconds, MEASURABLE_AUDIO } from './live/audio-length.js';
export { SpendMeter, cappedModel, cappedWeb, cappedPages, cappedStt } from './live/spend-cap.js';
export { SuggestAgent, choosePicks, pickReason, SUGGEST_CAPS, SUGGEST_COPY, type Pick, type RankedCandidate, type SuggestPorts, type SuggestResult, type SuggestTrigger } from './suggest/agent.js';
export { TakeHelper, TakeHelpError, type TakeHelpInput, type TakeHelpResult } from './review/take-helper.js';
export { createMockTools } from './tools/mocks/index.js';
export { ManualClock, NAIROBI, systemClock, localDayKey, type Clock, type CityTime } from './util/clock.js';
export { CounterIds, RandomIds, type IdMaker } from './util/ids.js';
export { BookingAgent, type Booking, type BookingEvent, type BookingRequest, type BookingState } from './booking/agent.js';
export { PlanManager, type Plan, type PlanEvent, type PlanMember } from './plan/manager.js';
export { ReviewHelper, lightClean, type TakeDraft, type PostedTake } from './review/helper.js';
export { TapRegistry, type TapVerifier, type Approval, type TapAction } from './guardrails/approval.js';
export { AuditLog, type AuditEntry } from './audit/log.js';
export { FixtureProvider, RecordingProvider, type Recording, type RecordingSet } from './model/fixture-provider.js';
export { HttpChatProvider } from './model/http-provider.js';
export { RedactingModel, withRedaction } from './model/redact.js';
export { DEFAULT_CALL_CAPS, ModelCallCap, type CappedTask };
export { providerFromEnv, compatFromEnv, chainFromEnv, parsePrices, CHAIN_HOSTS, FREE_PRICE, type ChainSetup } from './model/config.js';
export { FallbackProvider, type ChainHost, type FallbackConfig } from './model/fallback-provider.js';
export { OpenAICompatProvider } from './model/openai-compat.js';
export type { CompatEndpoint, OpenAICompatConfig } from './model/openai-compat.js';
export { replayFetch, recordingFetch } from './model/http-cassette.js';
export type { ModelProvider, ModelRequest, ModelResponse, ModelTier } from './model/provider.js';
export type * from './tools/interfaces.js';
export * as tillyBooking from './booking/tilly-booking.js';
