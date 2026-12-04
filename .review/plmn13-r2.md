# Review: plmn13, round 2

Diff: `git diff 1ee0122d 2cad954f -- services` (`tonightly_ingest/match.py`, `tests/test_match.py`), read with
`.handover/plmn13-fix2.md`, `.review/plmn13-r1.md` and the caller in `osm.py:510-516`.

Round: 2
Findings: 4
Blockers: 0
Majors: 0
1. [minor] services/ingest/tonightly_ingest/match.py:202-213 The fixed list misses shared hosts in real use, so round 1's attack still merges for them: `m.me` (Messenger), `wa.link` (WhatsApp short links, common in Kenya), `share.google` (Google's current share link), `maps.apple.com`, `msha.ke`, `threads.net`, `instagr.am`, ticket sites for events (`mookh.com`, `ticketsasa.com`), and the country domains of listed platforms (`tripadvisor.co.uk`, `tripadvisor.co.za`, `yelp.co.uk`). Probe: the "Pizza Inn" probe with `m.me/a` against `m.me/b` gives `matched=1`; the same for `wa.link`, `msha.ke`, `share.google` and `tripadvisor.co.uk`. Minor, not major: the caller counts every place in the city box (`osm.py:516`), so a host held by two or more places on either side is never proof. For widely used hosts such as `m.me` or `wa.link` in Nairobi that is the normal case. The wrong merge needs a host held by exactly one place on each side, and the builder named this limit. Fix: close the class instead of growing the list. Two values on one host with different non-empty paths are not proof; the host alone counts only when the paths match or one side is the bare host. Add the hosts above to the list as well, and a test.
2. [minor] services/ingest/tonightly_ingest/match.py:233-234 The move from substring to suffix matching refuses less than before. Google's country domains of the form `google.com.XX` were refused by the old substring check and now give a key. Probe: `https://maps.google.com.au/x`, `https://www.google.com.gh/maps/x` and `https://www.google.com.ng/maps/x` give `None` at 1ee0122d. On this branch they give `maps.google.com.au` and `google.com.gh`, and the "Pizza Inn" probe on `google.com.gh` merges (`matched=1`). `google.co.ke` was never refused. Fix: refuse any host whose name before the country part is `google` (for example `(^|\.)google\.(com?\.)?[a-z]{2}$`), and do the same for the platforms with country domains (`tripadvisor`, `yelp`, `booking`). Add a test with `google.com.gh` and `google.co.ke`.
3. [low] services/ingest/tonightly_ingest/match.py:202-213 Hosting platforms are refused with all their subdomains, but there the subdomain is the venue's own site: `joesbar.business.site`, `joesbar.wixsite.com`, `joesbar.wordpress.com` and `*.blogspot.com` all give no key. A true twin loses its proof and goes to review. That is the safe side. Fix: for hosting suffixes, refuse only the bare platform host and keep `<name>.<platform>` as the key.
4. [low] services/ingest/tonightly_ingest/match.py:244-247 Some WhatsApp links give no phone key: `https://api.whatsapp.com/send?phone=254711000001` (the common "click to chat" form), `wa.me/%2B254711000001`, `wa.me:443/254711000001` and `wa.me./254711000001`. They give no site key either, so the result is lost proof, never a false merge. Fix: take the host with `_host`, accept `api.whatsapp.com/send` with a `phone=` value, and unquote the path before reading the digits. Add tests.
Tests: pass
Verdict: minors only

## Round 1's major: fixed

Round 1's major is fixed for every host it named. See `match.py:202-213` (list), `233-241` (suffix check, site key) and
`244-251` (`wa.me` as a phone). The test that proves it is `tests/test_match.py::test_platform_host_is_not_proof_for_a_lone_probe_venue`,
with `test_pages_on_one_platform_host_share_no_contact` and `test_wa_me_counts_only_when_the_numbers_are_the_same`.
These three tests, and the email test, **fail on the round 1 code** (1ee0122d with the new test file: `4 failed, 30 passed`)
and pass on this branch.

I re-ran round 1's attack, the "Pizza Inn" probe (one OSM venue, two Overture "Pizza Inn" 80 m and 100 m away, one of
them on the same platform). Every host round 1 named now goes to review as `two_candidates`, `matched=0`:
`wa.me` (different numbers), `x.com`, `tiktok.com` (`www.` against `vm.`), `tripadvisor.com` (`www.` against `m.`),
`booking.com`, `bit.ly`, `maps.app.goo.gl`. What is still open lies outside that list (findings 1 and 2).

Also claimed fixed:
- Round 1 minor 2 (email in the website field): fixed. `info@gmail.com`, `MAILTO:a@b.co.ke` and `hello@fixturegrill.co.ke`
  give no key, and two Gmail addresses share no contact.
- Round 1 minor 11 (`# noqa: S311`): fixed, ruff is clean (below).

## Attacks on the new logic

| Attack | Result |
|--------|--------|
| Own domain with upper case, port, trailing dot, `www.`, no scheme (`https://WWW.FixtureGrill.co.ke:8443/menu`, `fixturegrill.co.ke.`, `HTTP://fixturegrill.co.ke./`) | All give `fixturegrill.co.ke`. The "Pizza Inn" probe on `pizzainn.co.ke/a` against `http://www.PIZZAINN.co.ke./` merges, as it should. Own domain still counts. |
| Shared host written oddly (`www.x.com/abc`, `https://X.COM:443/abc`, `https://x.com./abc`, `//x.com/abc`, `web.facebook.com`) | All refused. |
| Suffix refusing too much (`notx.com`, `x.com.evil.co.ke`) | Not refused: correct, they are other domains. Too much on hosting subdomains: finding 3. |
| Suffix refusing too little | `google.com.XX`: finding 2 (a regression from round 1's code). |
| Missing shared hosts, by real use | Finding 1. |
| `wa.me/<number>`: same number, same as a phone (both ways), different number, short number, `+`, spaces, dashes, `?text=`, trailing `/`, upper case | Correct. Same numbers share, different do not, `wa.me/12345` gives no key. |
| `wa.me` forms with no key: `api.whatsapp.com/send?phone=`, `%2B`, port, trailing dot, `wa.me/message/...` | No key, no false merge: finding 4. |
| Run-wide count | `wa.me` numbers are now `p:` keys, so a number held by two venues on one side is not unique. A venue with the same number as phone and on `wa.me` is counted once (set). Correct. |
| Change beyond the finding | None found. Changes: `wa.me` as a phone and email refusal (both asked by round 1), and the move to suffix matching (findings 2 and 3). `shared_contact` is only used by tests. The matcher uses `_contact_keys`, which now has the `wa.me` phone keys. `verdict`, `_rank` and the grid are unchanged. |

## Tests

Run in `services/ingest` with a fresh virtual environment from `requirements-dev.txt` (pytest 9.2.0), each wrapped in
`timeout 900`, on 2cad954:

- `python3 -m pytest tests/test_match.py tests/test_city.py tests/test_osm.py tests/test_osm_cli.py tests/test_load.py -q`:
  `79 passed, 1 skipped in 1.22s`. The skip needs a database.
- `ruff check tonightly_ingest tests`: `All checks passed!`
- Not run: `tests/test_osm_load.py`. There is no database here, so it waits for the batched server database gate.

The probe script was throw-away and is not committed. It covered site keys for 40 values, `wa.me` keys for 13 values,
`shared_contact` pairs, and the "Pizza Inn" probe on 14 hosts. The round 1 code was checked in a separate worktree.
