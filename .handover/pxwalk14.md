# pxwalk14: small findings of the staff console walk

Status: started

Branch: the one assigned to this session. Its name does not follow the repository's branch-name rule; it was used as assigned.
Base: origin/main 31dbdfcc9. Source: `.review/pwalk14-r1.md`, its 37 minor findings (N1 to N37), and the seven minors of `.review/pxwalk15-r2.md`.

## The table, on today's code (before any change here)

| No. | Finding, short | On today's code |
|---|---|---|
| N1 | Sign-in: no way to change the email or ask again | open |
| N2 | Second step: no way to sign out | open |
| N3 | A founder is told to ask the founder | open |
| N4 | Filter with no match says the queue is clear | open |
| N5 | Many presses of Tab to the start button | open |
| N6 | Queue item does not say who has taken it | open |
| N7 | After `e` no box is chosen | open |
| N8 | Key hints in the blue buttons cannot be read | open |
| N9 | Code words on a queue item | open |
| N10 | Listing filter with no match shows nothing | open |
| N11 | Places list stops at 50 without a word | open |
| N12 | Database words for a wrong value | open (the API already hides raw words but says only "That value is not allowed."; the local stand-in shows them raw) |
| N13 | Wrong phone or website saves as "Done." | open |
| N14 | Status and booking typed as codes, hours as code, merge needs an ID | part: status and booking are lists since 31dbdfcc9 (`words.test.tsx`, `walk15-pages.test.tsx`); hours and merge open |
| N15 | Saving nothing says only "Required" | open |
| N16 | History shows one edit twice | open |
| N17 | The pattern on an ID box is not valid | open |
| N18 | Console does not say when a correction goes live | no longer true since bd7c3143f: the public place and event pages ask the API each time (`apps/web/test/listing-reads.test.ts`, "one listing, read by its ID") |
| N19 | Calling off asks no reason and no "are you sure" | open |
| N20 | A free event reads "from KSh 0" | open |
| N21 | Event history does not say what changed; raw names | open |
| N22 | A series: only the next dates can be changed | open |
| N23 | An event of a series shows a raw ID, no word on which dates change | open |
| N24 | Claim reason lost after an error | closed already (5d8be06a2; `test/claims/claims.test.tsx`, "a refusal keeps what was typed") |
| N25 | An app claimant is only "Signed-in app user" | open |
| N26 | Claim trail shows the action code | open (the words were keyed to a name the log does not use) |
| N27 | Two people sort one place: the second wins silently | open |
| N28 | Nothing confirms a category choice | open |
| N29 | Editorial picks cannot be reordered | open |
| N30 | A closed pick in a live month is not flagged at the top | open |
| N31 | Public collection has no promise line or check dates, the preview does | open |
| N32 | A hidden venue still shows on the public collection at first | closed already (bd7c3143f; `apps/web/test/listing-reads.test.ts`, "a collection") |
| N33 | Adding without ticks is refused in raw rule text | open |
| N34 | Rule words hold code | open |
| N35 | On a phone every page is wider than the screen | open |
| N36 | Nothing shows after a click on a slow line | open |
| N37 | Codes "X2" to "X11" in the menu | open |
