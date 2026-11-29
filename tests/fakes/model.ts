import { createHash } from "node:crypto";
import { VENUE_REPLIES, buildWorld } from "@tonightly/fixtures";
import type { FakeClock } from "./clock.js";

/**
 * Fake language-model provider. Tests that would call a model use recorded
 * answers instead, so they are free and give the same result every run
 * (`plan/06`, test data). It also plays the failure cases: provider down,
 * slow answers and the daily budget breaker.
 *
 * Provider-neutral on purpose: the agents talk to a "model" by tier, and
 * this fake answers by task name and input.
 */

export type Tier = "small" | "medium" | "large";

export interface ModelRequest {
  /** What the call is for, for example "booking.read_reply" or "poster.extract". */
  task: string;
  tier: Tier;
  input: string | Record<string, unknown>;
}

export interface ModelResponse<T = unknown> {
  output: T;
  usage: { inputTokens: number; outputTokens: number };
  /** Cost in micro-dollars, from the price table below. */
  costMicroUsd: number;
  tier: Tier;
  latencyMs: number;
  recorded: boolean;
}

export class ProviderDownError extends Error {
  constructor() {
    super("The model provider is down (fake).");
    this.name = "ProviderDownError";
  }
}

export class BudgetExceededError extends Error {
  constructor(spent: number, cap: number) {
    super(`Daily model budget reached: ${spent} of ${cap} micro-dollars.`);
    this.name = "BudgetExceededError";
  }
}

export class UnrecordedCallError extends Error {
  constructor(task: string, key: string) {
    super(`No recorded answer for task "${task}" (input key ${key}). Record one with fake.record(...).`);
    this.name = "UnrecordedCallError";
  }
}

/** Made-up prices per million tokens, in micro-dollars, so cost maths can be tested. */
export const FAKE_PRICES: Record<Tier, { input: number; output: number }> = {
  small: { input: 1_000_000, output: 5_000_000 },
  medium: { input: 3_000_000, output: 15_000_000 },
  large: { input: 15_000_000, output: 75_000_000 },
};

type Matcher = string | RegExp | ((input: ModelRequest["input"]) => boolean);

interface Recording {
  task: string;
  match: Matcher;
  output: unknown;
}

function inputText(input: ModelRequest["input"]): string {
  return typeof input === "string" ? input : JSON.stringify(input);
}

function replyText(input: ModelRequest["input"]): string | undefined {
  if (typeof input === "string") return input.trim();
  const v = input.reply ?? input.text;
  return typeof v === "string" ? v.trim() : undefined;
}

function tokens(s: string): number {
  return Math.max(1, Math.ceil(s.length / 4));
}

export class FakeModel {
  readonly calls: (ModelRequest & { at: string; response?: ModelResponse; error?: string })[] = [];
  private recordings: Recording[] = [];
  private down = false;
  private latency = 400;
  private budgetCap: number | null = null;
  private spent = 0;

  constructor(
    private readonly clock: FakeClock,
    /** Strict: an unrecorded call throws. Loose: it returns `{ unrecorded: true }`. */
    private readonly strict = true,
  ) {}

  record(task: string, match: Matcher, output: unknown): this {
    this.recordings.push({ task, match, output });
    return this;
  }

  setDown(down: boolean): void {
    this.down = down;
  }

  setLatency(ms: number): void {
    this.latency = ms;
  }

  /** Daily spend cap in micro-dollars; null turns it off. */
  setBudget(capMicroUsd: number | null): void {
    this.budgetCap = capMicroUsd;
  }

  spentMicroUsd(): number {
    return this.spent;
  }

  resetDay(): void {
    this.spent = 0;
  }

  async complete<T = unknown>(req: ModelRequest): Promise<ModelResponse<T>> {
    const log: (typeof this.calls)[number] = { ...req, at: this.clock.iso() };
    this.calls.push(log);
    if (this.down) {
      log.error = "provider_down";
      throw new ProviderDownError();
    }
    if (this.budgetCap !== null && this.spent >= this.budgetCap) {
      log.error = "budget";
      throw new BudgetExceededError(this.spent, this.budgetCap);
    }
    const text = inputText(req.input);
    const rec = this.recordings.find((r) => r.task === req.task && matches(r.match, req.input, text));
    if (!rec && this.strict) {
      log.error = "unrecorded";
      throw new UnrecordedCallError(req.task, createHash("sha256").update(text).digest("hex").slice(0, 12));
    }
    const output = (rec ? rec.output : { unrecorded: true }) as T;
    const inT = tokens(text);
    const outT = tokens(JSON.stringify(output));
    const price = FAKE_PRICES[req.tier];
    const cost = Math.round((inT * price.input + outT * price.output) / 1_000_000);
    this.spent += cost;
    const res: ModelResponse<T> = { output, usage: { inputTokens: inT, outputTokens: outT }, costMicroUsd: cost, tier: req.tier, latencyMs: this.latency, recorded: Boolean(rec) };
    log.response = res;
    return res;
  }

  /**
   * Load recordings made from the fixtures: the reading of every venue
   * reply, the extraction of every poster and a small scope guard set.
   */
  withFixtureRecordings(): this {
    for (const r of VENUE_REPLIES) {
      // Input is the reply text, or an object with a `reply` (or `text`) field holding it.
      this.record("booking.read_reply", (input) => replyText(input) === r.text, {
        class: r.expected.class,
        time: r.expected.time ?? null,
        party_size: r.expected.party_size ?? null,
        deposit_minor: r.expected.deposit_minor ?? null,
        question: r.expected.question ?? null,
        confidence: r.expected.human_review ? 0.55 : 0.93,
      });
    }
    for (const p of buildWorld().posters) {
      this.record("poster.extract", (input) => inputText(input).includes(p.file), p.expected);
    }
    this.record("scope.guard", /weather|politics|homework|write (me )?code|bitcoin/i, { in_scope: false, reply: "I can help with plans, places and events. Try: Start a plan." });
    this.record("scope.guard", () => true, { in_scope: true });
    return this;
  }
}

function matches(m: Matcher, input: ModelRequest["input"], text: string): boolean {
  if (typeof m === "string") return text === m || text.includes(m);
  if (m instanceof RegExp) return m.test(text);
  return m(input);
}
