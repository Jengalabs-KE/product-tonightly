Status: finished
Model and effort I ran as: sonnet, medium
What I did: Website key now refuses a long list of shared hosts (social, messaging, booking, review, maps, short link, free mail) and their subdomains; `wa.me/<number>` counts as a phone; email or `mailto:` values give no site key. Added tests for each case. Added `# noqa: S311`.
Files changed: services/ingest/tonightly_ingest/match.py, services/ingest/tests/test_match.py, .handover/plmn13-fix2.md
Wiring files touched: none
Tests run and result:
- `python3 -m pytest tests/test_match.py tests/test_city.py tests/test_osm.py tests/test_osm_cli.py tests/test_load.py -q`: pass. `79 passed, 1 skipped in 1.50s`
- `ruff check tonightly_ingest tests`: pass. `All checks passed!`
- Database tests (tests/test_osm_load.py) not run: no database here.
Self-check against the brief:
- Two venues, different pages, one platform host share no contact: `test_pages_on_one_platform_host_share_no_contact` (x.com, tiktok incl. vm., booking.com, tripadvisor incl. m., bit.ly, goo.gl, t.me).
- "Pizza Inn" probe goes to review: `test_platform_host_is_not_proof_for_a_lone_probe_venue` asserts no match and `two_candidates`.
- `wa.me` counts only for same numbers: `test_wa_me_counts_only_when_the_numbers_are_the_same` (same number, same as a phone, different number).
- Email or `mailto:` gives no key: `test_email_in_website_field_gives_no_site_key`.
- Own domain still counts: `test_own_domain_still_counts_as_shared_contact`.
- Ruff clean: the command above, run after the last test was written.
Known limits: The shared-host list is fixed and cannot name every platform; an unlisted shared host still counts as a contact. I did not re-run the probe on the old code to see it fail first. A `wa.me` link with a short number (under 9 digits) gives no phone key. The match is now by host suffix, not substring, so `notgoogle.com` is no longer refused (it was by accident before).
What is left or risky: nothing

## Founder said
nothing
