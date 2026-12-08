Check: 2
Fixed: 0
Still open: 1
Tests: fail

(First pass, from reading the diff only. Probes and tests not run yet; the lines above are placeholders until they are.)

# pdig targeted check 2: Instagram takedown URL forms

Reviewer: fresh session, opus, effort high. Read `git diff 098f1997 16fb38ba`, `.review/pdig-r2.md` finding 1 and
`.handover/pdig-fix2.md`.

## First view from the diff

- `instagram_target()` (`services/discovery/src/discovery/trends/job.py:58`) parses any `*.instagram.com` URL by
  host and path segments; `target_blocked` (job.py:109) and `forget_by_url` (job.py:427) now match on its key, also
  for long or mixed-case entries already in the list (`_listed`, job.py:79).
- `record_instagram_takedown` (job.py:453) writes the canonical entry to the file and `discovery_optouts`;
  `cmd_takedown` (`cli.py:208`) prints a no-match line for a post or reel URL.
- Query strings, `http://`, no `www`, upper-case host and a scheme-less paste all look handled by `urlsplit` and the
  `://` check. To be confirmed by probe.
