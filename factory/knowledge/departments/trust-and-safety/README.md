# Department: Trust and safety

Owner: Founder
Data class: red (reviews by named people, reports, appeals, phone-number checks)
Interface: ask via a task to the owner. Read this README, `docs/product/06-reviews-and-trust.md` and `services/trust/README.md`. Moderators work in the admin console (`apps/admin/README.md`), not in the files.

## What this department does

It keeps Takes (Plansy reviews) and listings trustworthy: verification of reviews, fake-review defence, reactions, moderation, venue replies, appeals, and takedowns of any content within 24 hours.

## Facts other agents need

- The trust rules are pure TypeScript with no database; the API applies them and the admin console can import them. (source: `services/trust/README.md`)
- One Take per place per 30 days; an event at a venue counts separately. (source: `DECISIONS.md` #28)
- A Take hidden for a phone number stays hidden after an appeal; the author can post a new one. (source: `DECISIONS.md` #29)
- A venue claims its page by replying from its listed number. (source: `DECISIONS.md` #30)
- Staff sign in with two-factor before the beta. (source: `DECISIONS.md` #27)
- Verification thresholds are values in `app_config`, per city. (source: `plan/03-ai-and-agents.md` section 10)

## Rules for this department

- Takedowns done within 24 hours; whole-source purge ready within 24 hours. (source: `plan/03-ai-and-agents.md` section 11, `docs/legal/05-takedown-policy.md`)
- Opinions are the user's: a Take helper may not make a draft more positive or negative than the transcript. (source: `plan/03-ai-and-agents.md` G11)
- Ads never change reviews. (source: `docs/legal/03-venue-terms.md`)
- Community rules say what can and cannot be posted. (source: `docs/legal/04-community-rules.md`)

## Skills

| Skill | File |
| --- | --- |
| Handle a takedown | `docs/legal/05-takedown-policy.md`, `plan/03-ai-and-agents.md` section 11 |
| Admin console and queue | `apps/admin/README.md` |
| Trust rules | `services/trust/README.md` |
