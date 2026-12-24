# PT3: testers kept apart from demo data

Status: finished. Not checked by a reviewer yet.
Ran as: the model the brief set, effort medium.
Branch: the one this session was given (ends `tester-mark-demo-reset-hb32zt`), from main at `43482c62a`.
Migration: one, `20261224070000_pt3_01_account_marks.sql`. New setting: none. Staging was not touched.

The backup and restore lines are left out: they are task pt3a, already on main.

## What changed for people

- A made-up person's name always ends "(demo)", as a made-up venue's does: "Plano (demo)". It shows wherever the name shows, because it is in the name itself. Nobody else can wear the label.
- A demo reset now exists. There was none on main. It clears the demo people and their plans and leaves everyone else's rows alone.
- The two venues and the event of the takedown drill on staging now end "(demo)" too. They were live there with no label.

## How it works

- **The mark** (`account_marks`): one per account, "tester" or "demo", never both, never changed. A tester gets it when their invite code signs them in. It lasts as long as the account; the code's own row goes after 30 days. The migration marks testers who already used a code, and the three demo people by their fixed made-up numbers.
- **Demo reset** (`apps/api/scripts/demo-reset.mjs`, dry run unless `--apply`): starts from the demo mark, never from names or titles. It compares every row that belongs to anyone else before and after each removal. If one changed, that removal is undone and listed as kept.
- **Demo plans script**: marks its people, stops if a demo number is a tester's or staff's, and never reuses a plan that anyone else joined. The "View as" page hides such a plan.
- **Invite codes**: can't be made for, or used by, a demo person.
- **Local seeds** (console, phone preview, notifications, guest page, fixtures): refuse a database that holds a tester.
- Avatars show "P" for "Plano (demo)", not "P(".

## Tests run

Only the changed files and those beside them, not the full suite.

```
API: demo reset, demo plans, tester codes, staff codes, seeded sign-in   Test Files 5 passed (5)   Tests 75 passed (75)
Web: view-as, demo plans list, invite                                    Test Files 4 passed (4)   Tests 56 passed (56)
Web kit: kit3, v2                                                        Test Files 2 passed (2)   Tests 341 passed (341)
Phone kit: kit3, v2                                                      Test Files 2 passed (2)   Tests 322 passed (322)
Fixtures                                                                 Test Files 2 passed (2)   Tests 37 passed (37)
pgTAP: 001 1921 ok, 004 58, 006 70, 008 25, 012 49, pf37a 37, pt3a 23, pfgdel 29, pxleftshare 23; 0 not ok
infra/staging/test-staging.sh                                            215 lines ok, 0 FAIL
Type checks: API, web, phone, console, fixtures, notify, both kits       no errors
Lint on the changed files                                                no errors
```

012 and pt3a each had one "not ok" on the database the API tests had already filled. On a clean database both pass, as counted above. The pgTAP runs came before the last block of the migration (marking demo people already there) was added; that block does nothing on an empty database, and was tried by hand on one with an old demo account.

By hand on a local database: the reset through the real command (dry run, apply, a refused name), the console seed and the fixtures refused beside a tester, the drill seed.

## Done when

- **A demo reset leaves tester rows unchanged:** yes. The test compares every row in every table that names the tester or their plans, before and after, with the tester inside a demo plan and a demo person inside the tester's plan.
- Equal counts after a restore, a deleted person stays deleted, a restore over a full database refused: task pt3a.

## Known limits

- A demo person or plan that a tester is tied to stays after a reset, with its label. That is on purpose.
- Fixed in pt3-fix1: a guest who joined a demo plan by its link now counts as someone else, so the plan stays and is not shown on "View as".
- Testers can still open and join a demo plan by its link. They are not blocked, only the label tells them.
- Other accounts made through the open test sign-in are neither tester nor demo. They have no label, and the reset leaves them.
- Local seed people (console, phone preview) carry no label. Those seeds can't run beside a tester.
- The reset was timed on a small database only. It reads everyone's rows once per plan and person.
- Not run: browser tests, a real phone, the takedown drill's later steps.

## What is left

- A reviewer's check, then landing.
- On the server, by a person: deploy (the migration marks and labels the demo people), then a dry run of the reset before the first `--apply`. Nothing to install.
- `docs/legal/19-tester-privacy-check.md` lists what we store. It needs one line for the tester mark: `account_marks`, seen by nobody in the app, gone with the account. Left for its owner.

## Lines for shared files

STATUS.md:

> ## 24 Dec 2026: testers kept apart from demo data (pt3), built, waiting for its check
>
> Testers and made-up people carry a lasting mark. Made-up people are named "(demo)" everywhere. A new demo reset clears demo people and plans and undoes any step that would change someone else's row. One database step: 20261224070000. See `.handover/pt3.md`.

## Founder said

Nothing.
