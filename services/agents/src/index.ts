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
import { MVP_LIMITS, type FinderLimits } from './finder/limits.js';
import { TapRegistry } from './guardrails/approval.js';
import { providerFromEnv } from './model/config.js';
import type { ModelProvider } from './model/provider.js';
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
  takes?: TakeSink;
  deleteVoiceNote?: (draftId: string) => Promise<void>;
}

export function createTilly(o: TillyOptions = {}) {
  const clock = o.clock ?? systemClock;
  const ids = o.ids ?? new RandomIds();
  const model = o.model ?? providerFromEnv();
  const tools = o.tools ?? createMockTools(clock, ids);
  const tz = o.tz ?? NAIROBI;
  const audit = new AuditLog(clock);
  /** Held by the app API only. Agents get `taps.verifier()`. */
  const taps = new TapRegistry(clock, ids);
  const verifier = taps.verifier();

  const finder = new Finder({ model, tools, clock, ids, audit, tz, limits: o.limits ?? MVP_LIMITS });
  const booking = new BookingAgent({ tools, taps: verifier, audit, clock, ids, model, tz });
  const plans = new PlanManager({
    tools,
    taps: verifier,
    audit,
    clock,
    ids,
    model,
    tz,
    venue: venuePortFor(booking),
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
  });
  return { finder, booking, plans, reviews, taps, audit, tools, model };
}

export type Tilly = ReturnType<typeof createTilly>;

export * from './types.js';
export * from './finder/answer.js';
export { Finder } from './finder/router.js';
export { MVP_LIMITS, V1_LIMITS, type FinderLimits } from './finder/limits.js';
export { BookingAgent, type Booking, type BookingEvent, type BookingRequest, type BookingState } from './booking/agent.js';
export { PlanManager, type Plan, type PlanEvent, type PlanMember } from './plan/manager.js';
export { ReviewHelper, type TakeDraft, type PostedTake } from './review/helper.js';
export { TapRegistry, type TapVerifier, type Approval, type TapAction } from './guardrails/approval.js';
export { AuditLog, type AuditEntry } from './audit/log.js';
export { FixtureProvider, RecordingProvider } from './model/fixture-provider.js';
export { HttpChatProvider } from './model/http-provider.js';
export { providerFromEnv, compatFromEnv } from './model/config.js';
export { OpenAICompatProvider } from './model/openai-compat.js';
export type { CompatEndpoint, OpenAICompatConfig } from './model/openai-compat.js';
export { replayFetch, recordingFetch } from './model/http-cassette.js';
export type { ModelProvider, ModelRequest, ModelResponse, ModelTier } from './model/provider.js';
export type * from './tools/interfaces.js';
