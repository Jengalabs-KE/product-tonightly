# pbb1-fix1 hand-over (Mac seat A, run pbb1-fix1-a1)

Status: finished

Branch: mac/pbb1-fix1-a1. File changed: docs/business/08-business-model.md (version 2).

## Review round 1 findings and fixes
- F1 Free tier never limits the group flow: option B Free is for any group size; group-flow steps never count; Tilly messages up to 15 people while anyone can join, vote and decide. Added the rule "under every option, no limit ever stops anyone joining a plan or the group deciding", with a note that pdub's drawn voting limit of 12 follows Nilay's pick.
- F2 Plus cost: worst-case Plus cost about KES 170 is under the KES 269 net. Plus is now 200 Tilly turns and 60 live searches a month [assumed, file 06]; Tilly messages up to 40 people.
- F3 Safe default keeps file 06 and DECISIONS #18 limits, with no group cap.
- F4 Plus and Plan pass Jan 2028 start marked [assumed, file 06]; Plus Group not brought forward stays [confirmed #36].
- F5 Groq marked [secondary] with the org-level note; free-turns row notes a possible shared pool.
- F6 Option D result: about KES -27.0M before early M-Pesa checkout cost and 15-30% store fees; early checkout adds about KES 0.25M net in 2027.
- F7 Option A renamed "No paid user tiers through 2029"; Free cell points at B's Free column.
- F8 Summary heading notes team size still open; low case added (+KES 4.0M, deepest KES 1.5M in May 2028, file 03); 6.2 retitled; low-case row in 6.4.
- F9 Readable copy: the private artifact page stays as the readable copy (not converted to a Claude Doc in this run). Default applied; Nilay can ask for a Doc copy.
- F10 Raw check outputs are pasted below.
- F11 Google terms lines added (business use allowed, no personal data, EEA/UK paid-only); Groq terms page returned 404, noted; known-limits bullet updated.
- F12 June link-outs added: 2027 link-outs 1,733, income 1,833, result -8,263; cumulative -8,263 / -22,900 / -27,261; 6.3 cumulative -8,263 / -19,832 / +884; +0.9M, -50.8M, -27.5M carried through.
- F13 Deepest point "about KES 37-38M" with the method differences named; section 8 rows updated.
- F14 Readable-copy line now says "(private page)".

## Checks (raw)
```
$ git diff --name-only origin/oracle/pbb1...HEAD  (plus uncommitted)
.handover/pbb1-fix1.md
(uncommitted)  M docs/business/08-business-model.md
$ grep -n -i "claude\|tonightly" docs/business/08-business-model.md
5:Readable copy (private page): https://claude.ai/artifact/VpvLV6CfQvickw8B9ej18y
```
The only match is the readable-copy link, which review finding 14 allows. Stale-figure grep (0.8M, 1,773, 8,323, 27,321, -50.9, "Free for everyone until") returned nothing.

## Open
- pdub (design/prototype-v3-data) draws a free voting limit of 12; this doc recommends limiting the people Tilly messages instead. Update pdub after Nilay picks.
