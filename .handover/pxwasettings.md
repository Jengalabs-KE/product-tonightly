# pxwasettings: settings are required, no defaults

Status: finished
Branch: `claude/pxwasettings-config-gvkkfr`, from origin/main at `b474be546`.
Model and effort: as the brief set them (effort medium). The model's name stays out of the repository.

## What changed

- **Staging** (`infra/staging/compose.yaml`): the API service, and only it, gets `WA_WITH_API` (empty), `WA_ENABLED` (0), `WA_PHONE_HASH_PEPPER` (empty) and `WA_CONTACT_VAULT_KEY` (empty). `staging.env.example` and `docs/ops/STAGING.md` list them, with no value.
- **API** (`apps/api/src/modules/whatsapp/config.ts`): the pepper and the vault key are required in every environment, with WhatsApp on or off. The start stops with `refusing to start WhatsApp: set <names>`: every missing one is named, no value is printed. A pepper under 32 characters, a key that is not 64 hex characters, or one character repeated is refused too.
- **WhatsApp worker** (`worker-main.ts`): with WhatsApp off it still says so and stops, without needing the two settings.
- **Gateway** (`services/whatsapp/src/config.ts`): `testConfig()` no longer holds either value, and the types say so. The simulator makes two random keys for each run (`src/sim/config.ts`); it uses memory and the fake transport only.
- **Test values** are only in test folders: `apps/api/test/wa-keys.ts` and the venue page's local harness (`apps/web/app/(venue)/_e2e/harness.ts`).
- No database step. No route, screen or message changed.

## Tests

Failed first, before the change: the new `required-settings.test.ts` (`Tests  10 failed | 4 passed (14)`; the 4 are the starts that already worked and must keep working) and 8 new checks in `infra/staging/test-staging.sh`.

After the change:

| What ran | Count line |
| --- | --- |
| `apps/api` WhatsApp tests without the stack, with a scratch Postgres 16 | `Test Files  6 passed (6)` · `Tests  53 passed (53)` |
| `apps/api/test/venue-guard.test.ts` (`TEST_DB_REUSE=1`) | `Test Files  1 passed (1)` · `Tests  74 passed (74)` |
| `services/whatsapp` | `Test Files  30 passed (30)` · `Tests  882 passed (882)` |
| `apps/web` venue page tests (`app/(venue)/_tests/vitest.config.ts`) | `Test Files  8 passed (8)` · `Tests  76 passed (76)` |
| `apps/web/src/legal-links.test.tsx` (reads the compose file) | `Test Files  1 passed (1)` · `Tests  10 passed (10)` |
| `infra/staging/test-staging.sh` | exit 0, 223 ok, 0 FAIL |

Type checks clean: `apps/api`, `services/whatsapp`, `apps/web`. Lint clean: the changed API and web files, all of `services/whatsapp`. The simulator: `All checks passed.` The built `dist/server.js` with `WA_WITH_API=1` and neither setting stops and names both.

## Done when

1. Compose hands the four settings to the API, `WA_ENABLED` 0 by default, no value for the last two in the repository: **done**. `docker compose config` shows them on the API only.
2. The API does not start with `WA_WITH_API=1` when the pepper or the key is missing, and names it; no fallback in the code; test values only in test folders: **done**. The test starts the real `server-main.ts`; another reads the files of `apps/api`, `apps/web`, `services/whatsapp` and `infra` for a value.
3. With `WA_WITH_API` not set, the API and venue pages work as now: **done**. The API starts without either setting, answers, and has no WhatsApp routes, as before. No venue page file changed.
4. A test that failed first for each: **done for 1 and 2**. Point 3 is unchanged behaviour, so its tests passed before and after.
5. The count query: below.

## Count query (read only)

```sql
select count(*) from public.venue_claims where contact_type = 'phone' and contact_enc is not null;
```

It returns one number and no contact. `contact_enc` is where a claim's contact is kept, encrypted; `venue_claims.contact` is always empty by its own check. Claims made in the app keep no number in this table. Written from the migrations, not run on a real database.

## Known limits

- The database tests in `apps/api/src/modules/whatsapp/test` were not run: they need Docker, which this session does not have. Their shared helper now passes the test values (one line in `wa-helpers.ts`), and it type-checks. The merge session should run them.
- `apps/web/app/(venue)/_e2e/harness.ts` was type-checked and linted, not run (it needs the stack).
- `deploy.sh` does not check the two settings before a deploy. With `WA_WITH_API=1` and one missing, the API container does not start and its log names the setting.
- Anyone who runs the API locally with `WA_WITH_API=1`, or runs `modules/whatsapp/server-main.ts` or a switched-on WhatsApp worker, now has to set both.
- Compose passes only these four WhatsApp settings. `WA_ENABLED=1` on staging needs the others in `apps/api/src/modules/whatsapp/.env.example` passed too.

## What is left

- On the server, before `WA_WITH_API=1` on staging: make the two values (`openssl rand -hex 32` each), type them into `.env.staging`, keep a sealed copy of the vault key.
