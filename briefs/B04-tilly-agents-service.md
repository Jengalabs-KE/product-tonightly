# B04: Tilly agents service (finder and concierge core)

Runs in a Claude cloud session, branch `claude/tonightly-tilly-agents`. Model: Opus. Read `CLAUDE.md`, `docs/product/07-ai-concierge-and-agents.md`, `17-ask-anything-finder.md`, `16-discovery-and-freshness-agents.md`, `12-privacy-safety-compliance.md`, and `knowledge/research/2026-11-29-ask-anything-finder-research.md` (including Meta's WhatsApp rule on AI bots).

## Goal

The core of Tilly, the concierge: a TypeScript service that takes "find me / plan this" requests, routes them through the cheapest depth that can answer (own database → web search → page extraction → social), returns checked options with sources and freshness, and sends every new find to the verification queue. Plus the booking and plan-manager agents as state machines with mocked tools.

## Scope (work only inside `services/agents/`; standalone `package.json`, `tsconfig.json`, vitest)

1. Model provider interface (any LLM; config by env), with a recorded-fixture provider for tests. No real key is available; do not sign up.
2. Tools as interfaces with mocks: places search (our DB), events search, web search (Brave/Serper shape), page extraction (Firecrawl shape), social search (vendor shape), maps travel time, availability check, WhatsApp send (business message to an opted-in venue), M-Pesa STK push request, calendar, verification-queue insert.
3. Finder router: classify the request, pick the depth, enforce per-user caps and a daily budget breaker, cache results, return a typed answer (options with why, source links, freshness, confidence, actions: plan this, book, tickets link).
4. Booking agent state machine: request → ask venue (WhatsApp template) → waiting with timeout → confirmed / declined / counter-offer → full → alternatives → waitlist. The user's tap is required before any booking is sent or any money moves; log every step for audit.
5. Plan-manager agent: reminders, changes, someone drops out, venue cancels, ride home, Square up (bill split) request.
6. Review helper: voice-note transcript to a draft Take (user edits and confirms; never posts alone).
7. Guardrails: no invented places (every option must come from a tool result), prompt-injection defence for web and social content (treat it as data), personal data minimised, cost logged per request.
8. Evaluation set: 50 sample requests (Nairobi, made-up venues) with expected routing and answer checks, run against the fixture provider.
9. `README.md`: architecture, how to plug a real model and real tools, cost model.

## Done means

Tests and the eval pass on fixtures; type-check clean; README written; a status note at the top of the README. Commit after each step and push `claude/tonightly-tilly-agents`. Never push `main`. The concierge is called Tilly; no mention of Claude in code, comments, prompts shown to users or commits.
