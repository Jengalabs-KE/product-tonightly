# Hand-over: g5night rev2 (review, round 2)

Status: finished
Model and effort I ran as: opus, high
Branch: claude/g5night-rev2-a1-ld7ud3 (based on oracle/g5night at 8ba7320, after fix1)

What I did: I reviewed the G5 night and parties branch against main (kit v3, G0) after the fix1 round. I shot all 25 G5 screens in light and dark (50 shots). With Playwright I also shot scrolled views of every long screen and the end of the report sheet, and looked at every shot. I measured touch targets and type in the browser, ran the kit guard, rendered the board and read the code. This is a report only; no screen file changed.

Result: **fix needed.** 19 findings: 0 blockers, 3 majors, 11 minors, 5 lows. Full report: `.review/g5night-r2.md`.

- The round 1 blocker is fixed: the night card scrolls (1782 px of content in an 852 px frame), and the scrolled shots show Getting there, Later and After. The other two round 1 majors (the push cap and "the others are on time") are fixed too.
- Major 1: the safety report ends on the listing-fix confirmation. "Send to our safety team" opens `report-sent`, which says "Most listing fixes take up to 48 hours" and "Wrong hours". A drink-spiking report gets the wrong answer and the wrong time.
- Major 2: night-empty scores 8. In light mode it is a muddy grey wash with a glow, the centred template again, and the Kanzi Rooftop suggestion is buried in body text.
- Major 3: party-new scores 8.5. The Name field has a bold label at the page edge and a grey fill on the grey page, so it looks disabled next to the white form cells. The Chip-in sub still wraps.
- The other 11 main screens and 12 state screens score 9. Seven round 1 minors are still open: the leave-by times, dead taps (including the filled button on party-host, party-host-empty and party-guest-error), quiet hours ending at 8am, the halves hint, "Plus Nia", crew alignment and top space. They are listed again, so they reach OPEN-ITEMS.

Tests run and result:
- `python3 design/prototype-v2/shoot.py night running-late home-safe take-voice party-new party-host party-guest submit-event report privacy notif-settings whatsapp night-loading night-error night-empty home-safe-done take-voice-error party-host-empty party-guest-code party-guest-done party-guest-error submit-event-loading submit-event-error report-safety report-sent` printed 50 shot names (25 screens × light and dark) in 22 s. Photos loaded. The shots are not committed: I restored `design/prototype-v2/shots/` to the branch's version before committing.
- Scroll check (Playwright, `.main` scrollHeight / clientHeight): night 1782/852, take-voice 1515/852, party-new 1601/852, party-host 1530/852, party-guest 1157/852, submit-event 1093/852, privacy 1816/852, notif-settings 1663/852, night-error 944/852. Every one scrolls, and the scrolled shots differ from the first view. The report sheet scrolls in `.n-sheet-scroll` (837/734). home-safe fits exactly (852/852).
- Board: `google-chrome --headless=new --disable-gpu --virtual-time-budget=15000 --dump-dom file://$PWD/design/prototype-v2/index.html | grep -o 'class="fr ' | wc -l` gave **206**. A Playwright load of the board gave `{"fr":206} errors []`.
- `bash design/prototype-v2/check-kit.sh --list`: 0 hits in `screens-night.js` and `styles-night.css`.
- Touch targets: sm buttons (34 px), chips (32 px) and switches (31 px) all carry the kit's `::after` hit area. No text is under 12 px outside the WhatsApp mock.

Tests: pass (every screen rendered; the board loads with no script error).

KIT notes for the Mac (found in review, not G5's to fix):
1. On-photo status bar and glass buttons do not flip to ink under `.scrolled`. The time is white on white in light mode on night, party-host and party-guest (already a fix1 KIT REQUEST).
2. `li({ danger: true })` colours the title red but leaves the leading icon blue (privacy, "Delete my account").
3. `grp()` takes a raw `style` option, which `check-kit.sh` cannot see; inline margins can slip in that way.

What is left or risky: the fix round should add a safety-report end screen, rebuild night-empty around a real suggestion card without the light-mode glow, and bring party-new's Name field in line with the form. Then a fresh round 3 review. Round 3 is the last allowed for this group (cap 3), so the fixer should also take the cheap minors (times, the halves hint, quiet hours, "Plus Nia", the default tick on the safety reasons).

## Founder said

nothing
