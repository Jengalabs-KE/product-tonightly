# Targeted check after round 1: pex18 (partner feed adapter)

- Branch: `oracle/pex18-build-mac`
- SHA checked: 9d36b0d4 (fixes for `.review/pex18-r1.md`)
- Reviewer: Opus
- Date: 4 Dec 2026

## What was checked

- **Major 1 (flags on JSON and CSV rows).** Partly fixed. `row_item` now calls `text_flags` and passes the flags to `make_item`. The flags go into `RawItem.flags`. `normalise.py:159` and `:288` copy them, and `scoring.py` `always_human` reads them. That is the same path as every other adapter. Children's and private-party titles now reach a person. But the flags are read from text that is already scrubbed, so the personal M-Pesa rule can never fire (finding 1).
- **Major 2 (credit kept through normalise).** Fixed. `make_item` puts `partner` and `credit` in `evidence`. `fields` also holds both keys, so `normalise.py:262` and `:347` keep them. `Event.evidence["credit"]` and `Place.evidence["credit"]` read "via <partner>" for all three formats.
- **Extra evidence keys downstream.** Nothing breaks. `dedupe.py:224-226` merges evidence dicts with `update`; no other adapter sets `credit` or `partner`, so nothing is overwritten. `writer.py:872` copies string values into `evidence.where`; nothing in `apps/` or `services/` reads `where` by key. `writer.py:599` stores the dict as JSON. `pii.py` scans evidence for phones, emails and person-like organisers; a partner name in `credit` or `partner` trips none of these. The only cost is that `where` now holds two entries that are not field sources (finding 3).
- **Minors 5, 9, 10, 11.** Fixed. `math.isfinite` rejects "nan" and "inf". Ids with "@" are hashed as on the iCal path. All fixture phone numbers are now repeated-digit placeholders, and the privacy test checks every one of them.
- **Do the new tests catch the old code?** Yes. With the old `partner.py`, 6 of the new tests fail. Reverting each fix on its own fails its own test: no flags fails both flag tests; no credit in evidence fails all three credit tests; no `isfinite` and no id hash each fail `test_non_finite_numbers_and_email_ids`. The file was restored after each run.
- **Test run.** `PYTHONPATH=src python -m pytest -q -p no:warnings` in `services/discovery` (scratch venv, no `uv`): 402 passed, 81 skipped. `tests/test_partner.py`: 41 passed.

## Findings

| # | severity | file:line | problem | fix |
|---|---|---|---|---|
| 1 | major | services/discovery/src/discovery/adapters/partner.py:178, 189-190 | Flags are read from `fields`, and every text field has already been through `privacy.scrub`, which swaps phone numbers for "[phone removed]". `privacy.asks_personal_mpesa` needs a phone number in the text, so `personal_mpesa` never fires on JSON or CSV rows. Checked: `text_flags("... send money to 0712 345 678 ...", "")` gives `{"personal_mpesa"}`; the same text after `scrub` gives no flags. Every other adapter reads flags from the raw text (feeds.py:405, jsonld.py:258). A partner title like "NYE Bash, send money to 07xx to reserve" passes with no human check. | Build the flag text from the raw row values before cleaning: for example `raw_text = " ".join(str(row.get(settings["fields"][k]) or "") for k in ("title", "name", "venue_name", "address") if k in settings["fields"])`, then `text_flags(raw_text, "")`. Add a JSON and a CSV row with a personal M-Pesa title (placeholder number) to `ROUND1_ROWS` expecting `personal_mpesa`. |
| 2 | minor | services/discovery/src/discovery/adapters/partner.py:189 | `about` reads `fields["description"]`, but `description` is not an allowed field for either kind (`TEXT`, line 35-38), so that part is always empty. The comment suggests a description is checked when it is not. | Drop `description` from the tuple, or allow `description` as a read-only flag source taken from the raw row (never stored). |
| 3 | minor | services/discovery/src/discovery/adapters/partner.py:228 | `evidence` is documented as "where each field came from" (models.py:130). `credit` and `partner` hold a credit line and a name, not a source path, and they show in the console's `evidence.where` list next to real field sources. Harmless today; nothing reads `where` by key. | Keep for now. When `SourceLink` gets a proper `credit`, move it there and remove these two evidence keys (already named as later work in the hand-over). |

Round 1 minors 3, 4, 6, 7, 8, 11 (place-feed test) and 12 are left for OPEN-ITEMS, as the hand-over says. Not re-checked here.

Verdict: not clean

## Fix after the check (4 Dec 2026)
- Major fixed: the flags are now read from the row text before scrubbing (title or name, plus the other text fields), as other adapters read raw text. The scrubbed text is still what is stored.
- Minor 2 fixed: the unused `description` key is gone.
- Test: a JSON row and a CSV row asking for M-Pesa to a placeholder number now get `personal_mpesa`, and the number is not kept. With the old line the 2 flag tests fail; with the fix, `test_partner.py` passes 41 and the full suite passes 402 (81 skipped).
