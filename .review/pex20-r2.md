Round: 2
Status of this file: DRAFT, written from reading the fix1 diff; database checks are running next.

Early findings (to be confirmed on a scratch database):
- A takedown hide that is later rejected or corrected shows a card again with a purged source's title (the purge never touched a card already hidden for `takedown`).
- A takedown hide skips a card already hidden by a pause; unpausing then shows it while the request is open.
- A curator's `hide` with a domain opt-out runs `activity_remove_by_domain` (deletes facts, pauses sources): a whole-domain removal without the founder.
- The console contract (`apps/admin/src/contract/admin.ts`, `takedown.targets`) still allows only `places` and `events`, so staff cannot name a thing to do from the built console. The hand-over says no file change is needed; that is wrong.
