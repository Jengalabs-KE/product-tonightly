# @tonightly/trust (owned by B30)

The rules behind Takes people can trust, as pure TypeScript with no database or network. The API's
Takes module (`apps/api/src/modules/takes`) applies them; the admin console and Tilly can import
them too.

| File | What |
| --- | --- |
| `criteria.ts` | Criteria by venue type (restaurant, bar, event, general) and half-step scores. |
| `rules.ts` | The numbers: 5 a day, 1 per place per 30 days, 48-hour reply edits, 7-day location checks, 1 km competitors, 10 users for a custom tag, 5 Takes for a number. |
| `weight.ts` | Take weight: level × new-account share × trust share; 0 under the trust line. |
| `trust.ts` | Trust score v0 from account age, verified Takes, helpful marks, upheld reports, fraud removals, flags and report accuracy. |
| `patterns.ts` | Fake-review patterns v0: bursts, shared device, shared network, copied text, mentions of rewards. |
| `text.ts` | Phone numbers (Kenyan and international), emails, offers for a changed review, near copies. |
| `moderation.ts` | Report reasons, categories, due times, actions per item. |
| `tags.ts` | Cleaning custom tags. |
| `location.ts` | Distance, opening hours in the city's time across midnight, the location check. |

```bash
pnpm --filter @tonightly/trust test       # 54 tests, incl. the fixture world's Takes
```

The package exports its source (`main: ./src/index.ts`), like `@tonightly/contracts`, so it needs no
build step.
