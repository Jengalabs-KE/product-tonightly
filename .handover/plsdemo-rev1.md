Status: finished
Model and effort I ran as: opus, high (Mac review seat)
Verdict: fix needed (round 1: 0 blockers, 1 major, 3 minors, 2 lows)
The major: seeding production, the normal store-review path, puts 8 made-up "Demo ..." places and 10 made-up reviews live for real Nairobi users, and every re-seed makes them live again. Nilay must choose: demo places reachable only by the demo crew, or staging as the store-review target with production seeding refused by default.
The sign-in itself held: one reserved number, the normal limits, no SMS, refused for any staff or venue account, and the code never logged.
What ran: code reading only. Tests from the builder: test/auth 75/75 twice, typecheck and lint clean, on its own Postgres. The real Supabase run is pending (server DB).
Reviewed commit: c5a6adc0
Files changed: .review/plsdemo-r1.md, .handover/plsdemo-rev1.md
Branch: oracle/plsdemo-rev1-mac (from c5a6adc0)

## Founder said
nothing
