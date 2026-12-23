# pwalk10: walk 10 of 16, phone app, plan to decision

Status: finished

Ran as: the session's own model, effort as set by the session. The model's name is in the session's closing message, not here, because of the no-vendor-name rule.

Walked commit: `7debf0ce3f` (`oracle/stack-1224d`). All eight parts the brief asks for are in it.

Report: `.review/pwalk10-r1.md`. Pictures: `.review/pwalk10/`.

**Result: 0 blockers, 10 majors, 24 minors. 8 of 8 rows walked. All 8 to walk again, because each still waits for at least one task.**

## The ten majors

1. Private needs are wiped when a person opens them a second time.
2. A table booked on the web is not shown on the phone. The phone asks to book it again.
3. "They said yes" on the phone is forgotten when the app closes.
4. The runner-up is booked, and the plan still names the place that said no.
5. A called-off plan's result page says "No winner yet" and offers a button that fails.
6. For tonight, the suggested closing time is already past from about 5:20pm.
7. People from recent plans are offered, then always refused.
8. Tilly's picks are promised and never come.
9. People who have not answered are shown as "not free then".
10. The app says to save a group as a crew. No page can do it.

Fix 1, 2, 4 and 6 first. They can hurt a real evening. 2, 3 and 4 have one cause: the phone keeps bookings on the phone and does not use the server's booking routes, as the web does.

## Done when

- Every row has a result: yes, 8 of 8.
- Each row not walked has its reason: no row was skipped. Parts of rows that were not walked are under "Limits of this walk" in the report.
- The counts at the top agree with the table: yes, 10 majors and 24 minors, checked by counting.
- Every process and database started is stopped: yes. Preview server, job worker, browser, local database stack and Docker are stopped. The test data is deleted.

## Known limits

- It is the web build in a browser. What only a real phone can prove is listed for each row.
- Not walked: a place answering "another time" (the phone has only yes and no), the seat limit, hidden votes, and "Join and add places first". Removing a person and handing over have no control on the phone.
- The plan from a crew was walked with a crew made through the API.
- The booking made on the web was made through the API, with the call the web uses.
- No hand-over was found for pfp5, pxagent2, pxvoterules, pxneworg, pfgapm or idecide-app. A fault here may already be in one of them.
- No security or privacy fault was found, so nothing is held back.

## Set-up lines that were wrong or missing

- `pnpm db:start` failed because the network `supabase_network_tonightly` was missing. It was created by hand with the localhost bind, as the brief says. The next two tries failed because port 54422 was still in use. A little later, `pnpm exec supabase start` worked.
- The preview serves the API at `/api/...`, not `/api/v1/...`.
- The browser was the one at `/opt/pw-browsers`.
- Block outside addresses in the test browser. Early in the walk, one WhatsApp button opened WhatsApp's public page with a reserved +254 000 number. No message was sent. Outside addresses were blocked after that.

## What is left

- Fix the ten majors.
- One short closing walk of all eight rows when their tasks have landed.
