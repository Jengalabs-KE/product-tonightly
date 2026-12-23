# costmap-net: check of a one-line change to the cost-map check

Round: 1
Blockers: 0
Majors: 0
Minors: 2
Tests: pass (services/agents 2193, services/notify 269, agents type check)

A reader who did not write the change checked it by reading. Node's `BlockList` opens no
connection; any mix with `connect` or `Socket`, a default or namespace import, `export from`,
`require` and `import()` still count as network use; `limits.ts` makes no outbound call.

Minors: the comment says these names "only parse a string" (`BlockList` matches addresses in
memory); no negative test for `BlockList` imported together with `connect`.
