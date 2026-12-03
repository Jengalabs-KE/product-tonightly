Status: finished
Model and effort I ran as: opus, high (Mac seat; the brief was written for the server)
Verdict: N1 fixed. Blockers 0, majors 0 (Fixed: 1, Still open: 0). One new minor. Tests: pass (diff and grep checks; no code tests apply).
What I did: Read only the fix2 change (`681e28c2..6621173d`) against c1's N1 and the plan rows 415, 420, 431-434.
  Ran the diff and grep checks the brief names; output is in `.review/pex02-c2.md`.
Files changed: .review/pex02-c2.md (new), .handover/pex02-chk2.md (new)
Branch: oracle/pex02-chk2-mac (from origin/oracle/pex02 at 6621173d), pushed. Report only; nothing fixed.
Open items (minors, not blocking merge):
  - New, c2 finding 1: part 3's request shape was written for a body. With `GET /explore` the spec should say how
    nested fields travel in the query string, and keep the device position out of the URL (header or rounded), so
    access logs cannot keep it (rule at line 508). For `pex35`'s contract.
  - c1's N2 to N7, still open as the fix2 hand-over lists them. Fix2 made none worse.
Step 0 early push: done as the first push of this branch, together with the report (Mac seat, one push).
Blocked on: n/a

## Founder said
(nothing this session)
