#!/usr/bin/env bash
# g4plan fix2: round 2 majors. Fails before the fix, passes after.
cd "$(dirname "$0")/../../design/prototype-v2" || exit 2
J=screens-plan.js; C=styles-plan.css; f=0
ok() { if eval "$2"; then echo "pass  $1"; else echo "FAIL  $1"; f=1; fi; }
ok "vote-list: Kiko is a removed row, not a vote card" "grep -q \"plRemoved({ p: 'kiko'\" $J && ! grep -q \"plVoteCard({ p: 'kiko'\" $J"
ok "removed row says 'Removed · N can't' (fix3: a diet limit cannot be kept)" "grep -q \"Removed · \\\${cant} can't\" $J && grep -q \"Can't keep: it breaks a diet limit\" $J"
ok "vote-cant: warning callout, no lock, no pri tone" "grep -q \"tone: 'wn', icon: 'info'\" $J && ! grep -q \"tone: 'pri', icon: 'lock-simple', title: 'Removes\" $J"
ok "vote-cant: organiser copy and dock note" "grep -q 'The organiser sees a count, never who or why' $J && grep -q 'stays on the list. The organiser gets a count' $J"
ok "vote-cant: note field sits inside the reasons group; sheet has no fixed top" "grep -q 'class=\"pl-note\"' $J && ! sed -n '/^screen(.vote-cant/,/hbar/p' $J | grep -q 'pl-sheet'"
ok "deciding: no override of the kit .ambient" "! grep -q 'pl-amb' $J $C && ! grep -q '^\.theme-light \.pl-' $C"
ok "deciding: own glow, light keeps paper" "grep -q 'class=\"pl-glow\"' $J && grep -q '^\.pl-glow' $C"
ok "deciding: Counting line uses t-2" "grep -q 'fn t-2 tnum\">Counting 4 votes' $J"
exit $f
