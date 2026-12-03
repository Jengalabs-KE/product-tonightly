#!/usr/bin/env bash
# g4plan fix3: round 3 majors. Fails before the fix, passes after.
cd "$(dirname "$0")/../../design/prototype-v2" || exit 2
J=screens-plan.js; f=0
ok() { if eval "$2"; then echo "pass  $1"; else echo "FAIL  $1"; f=1; fi; }
ok "every Can't button on a vote card goes to a sheet for its own place" "python3 - <<'P'
import re,sys
s=open('$J').read()
cards=re.findall(r\"plVoteCard\\(\\{ p: '(\\w+)', name: '([^']+)'.*?cantTo: '([\\w-]+)'\", s)
sheets=dict(re.findall(r\"screen\\('(vote-cant[\\w-]*)'.*?plCantSheet\\('(\\w+)', '([^']+)'\\)\", s) and [(a,c) for a,b,c in re.findall(r\"screen\\('(vote-cant[\\w-]*)'.*?plCantSheet\\('(\\w+)', '([^']+)'\\)\", s)])
if len(cards)<2: sys.exit(1)
for p,n,go in cards:
    if sheets.get(go)!=n: sys.exit(1)
P"
ok "no sheet names a removed place (Kiko)" "! sed -n '/^const plCantSheet/,/^screen(.vote-cant-saffron/p' $J | grep -qi kiko"
ok "floor copy: stays on, count only" "grep -q 'The list stays at 2 places' $J && grep -q 'stays on. The organiser sees a count' $J"
ok "deciding lists no removed place" "! sed -n '/^screen(.deciding/,/hbar/p' $J | grep -qi kiko"
ok "deciding draws two cards" "sed -n '/^screen(.deciding/,/hbar/p' $J | grep -q 'pl-stage two' && sed -n '/^screen(.deciding/,/hbar/p' $J | grep -q \"'saffron', 'Saffron Yard', 'c w'\""
ok "removed row cannot be kept (diet limit), no Keep it button" "! grep -q \"btn('Keep it'\" $J && grep -q \"Can't keep: it breaks a diet limit\" $J"
ok "vote-list end spacer clears the dock" "grep -q 'class=\"pl-vote-end\"' $J && grep -q '^\\.pl-vote-end' styles-plan.css"
ok "dead cant count path gone from plVoters" "! grep -q 'cant &&' $J && ! grep -q 'plVoteCard.*cant: ' $J"
exit $f
