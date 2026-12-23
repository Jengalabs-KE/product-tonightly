# pwalk11: walk 11 of 16 (phone app: the night, the bill, Takes and Activity)

Status: finished

Report: `.review/pwalk11-r1.md`. Blockers 0, majors 3, minors 7. Rows walked 7 of 7, to walk again 3.
Commit walked: `9f6e3dfc7f785c47a50a99e0ec2a627a6d82a830`.
Model and effort: the model the brief set, at effort high. Its name is left out because this repository may not name an AI tool.

## Done when

- Every row has a result: yes, 7 of 7.
- Each row not walked has its reason: none was left out.
- The counts at the top agree with the table: yes. Major C touches two rows and is counted once.
- Every process and database started is stopped: yes. Preview server, job worker, local database and Docker are stopped; the extra checkout is removed.

## Known limits

- pxnight2 and pftakem are not in the walked commit, so the home-safe, take and feed rows need another walk.
- Done by API or SQL, not by hand: making and locking the plans, moving a plan to an earlier night, calling a plan off, leaving a plan, the guest's payment, one person's privacy setting, and the seeded friends.
- Notifications were delivered once through the notify service with a mock sender. Nothing left the machine.
- One early directions run opened the public map and ride sites with a made-up place. After that, outside sites were blocked.
- Push, contacts, location, the share sheet, haptics and app links need a real phone.
- The gaps in dark theme and keyboard checks are listed in the report.

## Set-up notes for the next walk

- The first page now has "Create account" and "Sign in"; `continue-phone` in the old walk script is gone.
- Only plans made with a preset, mode, shape or options have a working guest link.
- The preview and the job worker do not deliver notifications. Real items reach Activity only after the notify service has run.

## What is left

- Fix majors A, B and C, then walk Square up and Take again.
- Walk home-safe again after pxnight2, and take and the feed after pftakem.

No security or privacy fault was found. Nilay typed nothing in this session.
