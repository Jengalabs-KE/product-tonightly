# costmap-fix: check at landing

Blockers: 0. Majors: 0. Minors: 0.

Read by the landing session, which did not write it: one added line in the cost map for the Google Maps reader. It matches the reader's README (our own browser, no proxy or paid API, source paused). No test changed, nothing switched on.

Run on the merge with main: the cost map check 54 of 54; the services/whatsapp cost map test passed on a second run (it failed once on a loaded machine and the cause was not caught); type check of services/agents passed.
