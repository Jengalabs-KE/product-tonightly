Status: blocked
Model and effort I ran as: sonnet (Sonnet 5.5), medium
What I did: Read .review/b44v-r3.md. Both majors are in files outside this part's list, so I changed no code.
Files changed: .handover/b44v-fixe.md only
Tests run and result: none run (no code changed)
Self-check against the brief: not applicable; blocked before any fix.
Known limits: none beyond the block.
What is left or risky: both r3 majors are still open.

Blocked on:
The brief's "Files this part may touch" has no apps/admin path, and both majors are there. Brief rule: if a needed file is not on the list, write blocked naming the file and the finding.
- Major 1: apps/admin/scripts/seed.ts:271. The "venue" takedown row (channel 'venue_page') lacks place_id (use venues[2]), requested_by (a seeded person) and venue_kind 'remove_event'. Migration b44v_01 check takedown_requests_venue_shape rejects it, so the admin seed and all admin e2e fail.
- Major 2: apps/admin/app/(console)/claims/[id]/page.tsx:83 (plus a new claims-role server action, apps/admin/src/server/*, and a test). Staff cannot open claim documents in the private bucket venue-claims. Fix is a server action making short-lived signed links, path checked against evidence_paths, each open written to audit_log. Option for Nilay: hide the documents method on the venue page (apps/web/app/(venue)/**, which is on the list) until staff can open them.
Needed: widen the file list to apps/admin/scripts/seed.ts, apps/admin/app/(console)/claims/**, apps/admin/src/server/**, apps/admin/test/**, or tell me to take the hide-documents option.

## Founder said
nothing
