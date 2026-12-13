/**
 * The one place every prompt passes through. A provider wrapped here never sees a phone number, an
 * email or an M-Pesa code, whatever the caller forgot to clean (doc 12; Kenya Data Protection Act 2019).
 *
 * `createTilly` and `liveFromEnv` wrap every provider, also one passed in by the caller, so no agent
 * can reach a model without it. The callers still redact their own text first (belt and braces).
 *
 * What it does not do: find a person's name typed into free text, or anything inside an image. Names
 * the code itself holds (a booking's guest, a plan's members) are left out of the prompts at the
 * caller, where the name is known.
 *
 * `recordKey` is not part of what a host receives: both HTTP adapters build their body from the
 * model, tier, system, prompt and images only (test/no-personal-data.test.ts checks it).
 */
import { redactPII } from '../guardrails/pii.js';
import type { ModelProvider, ModelRequest, ModelResponse } from './provider.js';

export class RedactingModel implements ModelProvider {
  readonly name: string;
  constructor(readonly inner: ModelProvider) {
    this.name = inner.name;
  }

  complete(req: ModelRequest): Promise<ModelResponse> {
    const clean: ModelRequest = { ...req, system: redactPII(req.system), prompt: redactPII(req.prompt) };
    return this.inner.complete(clean);
  }
}

/** Wraps a provider once: a provider that is already wrapped is returned as it is. */
export function withRedaction(model: ModelProvider): ModelProvider {
  return model instanceof RedactingModel ? model : new RedactingModel(model);
}
