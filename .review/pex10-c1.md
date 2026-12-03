# pex10 seed finder: targeted check c1

Round: c1

Checked: `git diff 3e067da..e058456` on `oracle/pex10-finder-mac` (fix round 1). Every repro below was run with a fake transport, no network, and deleted after.

## Round 1 findings

1. [major] Refuse-list gaps: **fixed**. Reproduced again: `calendar.app.google`, `Share.Google.`, `forms.gle`, `goo.gle`, `about.youtube`, `x.goog`, `blogger.com`, `x.blogspot.co.ke`, `blogspot.com.ng` → `google-host`; `ig.me`, `lnkd.in` → `social-host`. Seed `https://forms.gle/abc` → no request at all. A page that answers `302` to `https://calendar.app.google/abc`, `https://Forms.GLE:443/x`, `https://ig.me/x` or `https://x.blogspot.co.ke./` → only the venue's own robots.txt and page are asked; the target host gets nothing. Look-alikes are not refused: `eagle.example`, `mygle.com`, `single.co.ke`, `goog.example`, `beagle`, `youtube.example`, `blogspot.example`, `lnkd.in.example`. Tests prove it: `test_refused_hosts_are_named`, `test_look_alike_hosts_are_not_refused`, `test_a_redirect_to_a_dot_google_or_short_link_host_is_stopped_before_any_request`, `test_feed_links_on_the_newly_refused_hosts_are_dropped_and_counted`.

2. [major] One bad link or error stops the run: **fixed**. Reproduced again: a page with `<a href="http://[your-link]">`, with `<base href="http://[x">`, or with `sameAs: ["http://[x"]` is now read and its good feed is proposed; the next site in the run is read too. Seed `https://[venue` → skipped, `unreachable`. A transport that raises `LookupError` on one site → that site is skipped with `reason_kind: error` and the reason, `errors: 1`, the next site is proposed, and the fetcher's transport is put back. `KeyboardInterrupt` is not swallowed (`except Exception` only; reproduced). Tests prove it: `test_a_malformed_link_on_a_page_does_not_stop_the_site_or_the_run`, `test_a_bad_seed_address_is_skipped_and_the_run_goes_on`, `test_an_unexpected_transport_error_skips_that_site_only`.

3. [minor] Web page in place of robots.txt: **fixed**. A 200 answer that starts with `<` (after a byte-order mark and blank space) is unreadable whatever the content type; a plain robots.txt sent as `text/html` is still read. Reproduced; tested (`test_a_web_page_in_place_of_robots_txt_is_unreadable_whatever_it_claims_to_be`, `test_a_plain_robots_txt_with_a_comment_or_a_byte_order_mark_is_read`).

4. [minor] CSV rows dropped silently: **fixed**. `www.bare.example` and `HTTPS://upper.example` are now read; rows that are not a web address are logged and listed by the command. Reproduced; tested.

5. [minor] `text/xml` alternate links: **fixed**. `type="text/xml" href="/feed.rss"` and `type="application/xml" href="/feed/"` → `rss`; a translation link or a JSON alternate is still not a feed. Reproduced; tested.

6. [minor] robots.txt redirect to another path, host in capitals: **fixed**. Both cases are now read and proposed, and the rules of the redirected robots.txt are applied (a feed under a disallowed path is marked `disallowed`). Reproduced; tested. See new finding 1 for a side effect.

7. [minor] Test gaps: **fixed**. Tests added for 1, 2 and 3; `--out` inside `ops/sources` is refused (exit 2, nothing written) and tested. See new finding 3.

## New findings

1. [minor] `services/discovery/src/discovery/seedprobe.py:343` and `:364-375` (`_Watch.hops`). The set of "where a robots.txt redirect points" is kept for the whole run and is matched against page requests too. Reproduced: `https://old.example/robots.txt` answers `301` to `https://new.example/` (an old name that sends everything to the new site's home page). `old.example` is rightly skipped. Then seed `https://new.example/`, with a clean robots.txt (404), is asked for its page once, the page is taken for a robots.txt answer because its address is in `hops`, and the site is wrongly skipped as `robots-unreadable`. Without the old name in the list the same site is proposed. Safe side (nothing is fetched that should not be), but a good site is lost and mislabelled. Fix: count a hop as a robots.txt answer only while the fetcher is following that robots.txt redirect (clear `hops` when a request arrives that is not in it), or drop the hop once it has been answered.

2. [minor] `seedprobe.py:695` (`WEB_ADDRESS`). The new address check wants the last part of the host name to be letters only, so a name with an encoded ending is left out. Reproduced: `https://site.xn--p1ai/` → "is not a web address". It is logged and listed, so nothing is silent. Fix: allow `xn--` endings (letters, digits and hyphens).

3. [minor] `services/discovery/src/discovery/cli.py:373-374`. The `ops/sources` guard compares names by exact case. Reproduced on the Mac (its disk ignores case): `--out g/OPS/Sources/p.json` → exit 0 and the file is written inside `g/ops/sources/`. A relative path with `..` is refused correctly. Fix: compare the parts in lower case.

4. [minor] `seedprobe.py:428-430`. A site that fails with an unexpected error is recorded with the error's type and message only; no traceback is logged, and the command still exits 0 when every site ends in `error`. A programming error in the finder would show only as a count. Confirmed by reading. Fix: `log.exception` in that branch; consider a non-zero exit when no site was read and `errors` is above zero.

## Checked and found in order

- Suffix rule: only the last label is compared with `google`, `gle`, `goog`, `youtube` (all four endings belong to Google), so no ordinary host is caught. Mixed case, a trailing dot and a port are handled (the host name is taken from the URL without the port and lower-cased).
- No new fetch path: every request still goes through the polite fetcher; `fetch.py` is unchanged.
- Rows are still all `switch: off`, `approved: false`. No AI vendor or model name in the diff. No fixture with personal data added.

Blockers: 0
Majors: 0

## Tests

Command: `cd services/discovery && PYTHONPATH=src .venv/bin/pytest tests/test_seedprobe.py tests/test_cli.py -q`

Result: 74 passed, 0 failed. Nothing else was run.

## Verdict

clean
