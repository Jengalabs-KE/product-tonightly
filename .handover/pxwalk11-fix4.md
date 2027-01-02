# pxwalk11-fix4: Home safe, when the phone does not save

Status: started

Model and effort: as the brief set them. The model's name is left out of the repository and given to the orchestrator in the chat.

## What changed

Start: `5b27396cf`. The review of round 4 is copied to `.review/pxwalk11-r4.md`. Only the phone app changed: no server file, no database step, no new package.

1. Home safe, when the phone does not save: the page's words and the phone's alerts go together, for every change of the check. The page says what is so, in the place of its other notices (`useHomeSafe.ts`, `homeAlerts.ts`).
2. "I'm home" on Home safe and on the night page goes out at once, whatever the phone does with it. The page says what became of it, with the button to try again and the trusted contact's own call and text where they are needed. Once sent it is not sent again (`unsaved.ts`, `homeSafeTell.ts`, `TryOrCall` in `parts.tsx`).
3. The other sentences: the table below.
4. The minors of round 4: 2 (the words on the card), 3 (a closed page), 4 (`STATUS.md`), 5 (`.handover/pxwalk11-fix3.md`).

Two things beside the brief, both needed for "never twice":
- When the crew already knows, from another phone, the website or an earlier start, Home safe says so also while the check is on here, and the alerts go.
- The trusted contact is on the page as soon as it is typed in, and the page says so when it could not be kept or removed.

## The sentences

"Refused": the phone will not save. "Late": it has not answered yet.

| Where | Sentence | Refused | Late |
| --- | --- | --- | --- |
| Home safe | "First check at ..." and "We ask once more at ..." | Only the times the phone has kept, with their alerts. None when the check is off | The time, and "Setting the alert on your phone…"; after 5 seconds ", on this page only" |
| Home safe | "We'll ask again at ..." after "Not yet" | Not said | The same as the line above |
| Home safe | The switch | As the phone has kept it | As tapped; it goes back if the save is refused |
| Home safe | Turning the check on | "Your phone couldn't save this, so the check is off. Free some space, then turn it on again." | Nothing until the answer |
| Home safe | Turning it off | "Your phone couldn't save this, so the check is still on. Free some space, then turn it off again." | Nothing until the answer; the alerts are away meanwhile |
| Home safe | Another time, "Not yet" | "Your phone couldn't save this, so nothing changed. Free some space, then try again." | Nothing until the answer |
| Home safe | "Your phone didn't set the alerts, so the check waits here in Plansy. ..." | Only while a kept check has no alert | After 5 seconds, until the alert is set. It now says "check notifications", as they may be on |
| The plan updates card | "Saved. Your phone will alert you for this check." | Gone once there is no alert. "Saved" is the answer to the card, kept by the server | Gone until the alert is set |
| The plan updates card | "Saved. Your phone didn't set the alert. Check notifications for Plansy in its settings." | Only while a kept check has no alert | Gives way to "Saved. Change it any time in Settings." |
| Both pages | "Your crew knows you're home." / "Your crew can see it on the night card." | Only once the crew was told | The same; it does not wait for the phone |
| Both pages | "Saved, but your crew hasn't been told yet: ... We'll keep trying while Plansy is open." | Not said. "We couldn't tell them. Try again, or call or text them yourself." | The same words as refused until it is kept, then "We'll keep trying ..." |
| Both pages | "Still couldn't reach Plansy. We'll keep trying while Plansy is open." | Not said, as above | Only once it is kept |
| Night page | "The check is on: 10pm", "The check is off. ..." | What the phone has kept | Not said until the phone has answered |
| Night page | "You're home. Not posted to your crew yet." | "Your crew wasn't told." | The same words as refused until it is kept |
| Night page | The home safe line of the reminders | The time the phone has kept | Not there until the phone has answered |
| Every screen | The line about an "I'm home" the crew has not had | "We couldn't tell your crew you're home. Open the plan to try again, or call or text them yourself." | The same, until it is kept |
| Home safe | The trusted contact, "Kept on this phone only" | "Your phone couldn't save this contact. You can use it on this page now. Free some space, then save it again." Or, when it is removed: "Your phone couldn't remove this contact, so it is still here. Try again." | It can be used at once |
| Both pages | "A copy. Saved 5 min ago." | The time of the copy that is there | Not there until it is read |
