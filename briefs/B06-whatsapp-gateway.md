# B06: WhatsApp gateway

Runs in a Claude cloud session, branch `claude/tonightly-whatsapp`. Model: Opus. Read `CLAUDE.md`, `docs/product/07-ai-concierge-and-agents.md`, `17-ask-anything-finder.md`, `12-privacy-safety-compliance.md`, `04-group-decision.md`, and `knowledge/research/2026-11-29-ask-anything-finder-research.md` (Meta's WhatsApp Business rules, Kenya pricing).

## Goal

The service that connects Tonightly to the WhatsApp Business Platform (Cloud API) within Meta's rules: since 15 Jan 2026 general-purpose AI assistants are barred, so our number is a narrow business service (plans, votes, reminders, bookings, forwarded posters), never an open chatbot.

## Scope (work only inside `services/whatsapp/`; stand-alone TypeScript, `package.json`, vitest)

1. Webhook receiver (verify token, signature check, idempotent handling of retries), outbound sender with rate limits and retry, message status tracking.
2. Template catalogue (utility and marketing categories) with variables: plan invite, vote reminder, "It's on", booking request to a venue, booking confirmed or declined, reminder before the plan, Square up request, Take prompt. Template text in the brand voice from `brand/BRAND.md`.
3. User flows: join a Plan from a link, vote with buttons or list replies, "can't make it", get reminders, forward a poster (image saved and sent to the discovery queue as a candidate event), opt out (STOP) honoured at once.
4. Venue flows: opt-in record before any booking message; booking request with buttons (Yes / No / Suggest another time); counter-offer parsing; timeouts; a wa.me deep-link fallback for venues not opted in (the user sends it themselves).
5. Scope guard: anything outside plans, votes, bookings and posters gets a short reply pointing to the app, so the number never acts as a general assistant.
6. Cost meter: count messages by category with Kenya ("Rest of Africa") rates from the research note, daily budget limit.
7. Interfaces to the Tilly agents service (`services/agents`) and the Huddle engine, as typed clients with mocks (those packages are built in parallel; do not edit them).
8. Privacy: phone numbers stored hashed where possible, consent log, retention rules from `12-privacy-safety-compliance.md`.
9. Tests on recorded webhook fixtures; a local simulator CLI that plays a whole Plan (invite → votes → It's on → venue booking → reminder).

## Done means

Tests pass; simulator plays the full flow; README with set-up steps for a Meta Business account and number (for the founder to do; do not sign up). Commit after each step and push `claude/tonightly-whatsapp`. Never push `main`. No mention of Claude anywhere.
