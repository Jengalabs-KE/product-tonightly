Round: 4
Status of this report: in progress (tests and attacks still running)
Findings: 0
Blockers: 0
Majors: 0

Round 3 major 1 (service_role execute on `private.admin_remove_activity`): fixed, checked on an applied database.
- All 49 branch migrations applied in name order on a fresh scratch PostgreSQL 16 database.
- `proacl` of `private.admin_remove_activity(uuid, text)` is `{postgres=X/postgres}`: only the owner.
- `has_function_privilege` is false for service_role, anon, authenticated, authenticator, dashboard_user,
  tonightly_discovery and tonightly_warehouse. No non-superuser role can execute it, by grant or by membership.
- No PUBLIC entry. Default privileges: the only function defaults are `postgres` global (PUBLIC revoked, from b08)
  and `postgres` in schema `public` (service_role); none covers schema `private`.
- service_role is a member of tonightly_discovery only, which has no execute on it.
- service_role's executable `private.admin_%` list (25 functions) no longer includes `admin_remove_activity`.

Attacks: pending
Attacks that worked: pending
Tests: pending
Verdict: pending
