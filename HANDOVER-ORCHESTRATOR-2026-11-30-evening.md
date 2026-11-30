# Hand-over: Plansy orchestrator 2 (Mac) to orchestrator 3 (server), 30 Nov 2026

The Mac is closing. Orchestrator 2 stops. Read this, then `TRACKER.md` (log at the bottom) and `DECISIONS.md` (#33 to #38 are new today).

## Rules that changed today

- **The repo is public** (Nilay, about 11:44 UTC). Never commit a secret, key, `.env`, real person's data or client material.
- **CI never starts on its own** (Nilay: "no ci on agent runs"). `check.yml` is run by hand once per batch of merges: `gh workflow run check --ref main -f since=<last checked commit>` (empty = full run). No CI for document-only changes. Last checked commit: none yet, so the next run is a full run. Sessions check their own work locally (`pnpm check`, database tests).
- **Commit only your own paths** in the shared Mac checkout (`git commit -m ... -- <paths>`, then `git fetch && git rebase --autostash origin/main`). Never `commit -a`.
- **Launch hold:** Nilay said at about 14:50 EAT "dont launch more till review"; at about 15:30 EAT he told orchestrator 1 "launch more things on the server and on the cloud reduce local work as the mac will be closing, launch tasks". Orchestrator 1 is launching the next server and cloud sessions. Follow his latest word.

## Founder decisions made today (all in DECISIONS.md)

- #33 open-source models for every AI tier; #34 Cobalt blue brand (Brand v2, `brand/v2/`); #35 free data first, one engine, research before build; #36 all B48 WhatsApp audit answers (Simple mode default; free Tilly in 1:1 chats; paid Plan groups test-first); #37 no venue payments; #38 group loop GD-0 to GD-18 answered. **The open vote stays In / Maybe / Pass** (Nilay reversed GD-16's drop of Maybe; #17 in force; dropping Maybe is a provision for later).

## Merge queue (needs the Mac; main moves only there)

- B13 `oracle/tonightly-m-hub`, B14 `oracle/tonightly-m-plan`, B15 `oracle/tonightly-m-ask` (done), B17 `oracle/tonightly-m-me`, B26 `oracle/tonightly-discovery-live`, B27 `oracle/tonightly-vendor-import`: all were finishing review rounds at 15:30 EAT. Review each to decision 144, then queue in TRACKER for the next Mac merge.

## Work in flight when the Mac closed

- **Prototype v2 (D9)**: Mac agent told to push `design/prototype-v2/` with `design/prototype-v2/STATUS.md` (where it stopped, next steps). A cloud session continues it on `cloud/tonightly-prototype-v2`. Must include: Cobalt tokens from `brand/v2/tokens.json`; Simple mode (organiser 4 steps, friend 1 tap, tap counts in the README); open vote In / Maybe / Pass (#17; Maybe kept, see #38); booking sheet "send from my WhatsApp" option (GD-18); tabs comparison board (tabs question open: #32 vs Brand v2's Today, Explore, Plans, Crews, You). Show Nilay before any code changes, then the Reaper loop (`agency-plan/design/review/UI-REAPER.md`).
- **MVP and phases plan (`plan/13-mvp-and-phases.md`)**: Fable agent told to push its draft with a status line at the top. Finish it if unfinished (Fable).

## Waiting for the founder (bring as one review pack)

1. Prototype v2 and the tabs question.
2. `plan/13` MVP and phases decisions.
3. `knowledge/research/2026-11-30-free-sustainable-place-data.md`: 13 decisions, proposed repo rule 1 wording (not applied).
4. `knowledge/research/2026-11-30-integration-workarounds.md`: D-1 to D-12; request the D-U-N-S number this week.
5. `docs/business/03-financial-projection.md`: how much money to plan for (recommended: low case), promoted placements, month-10 gate, free venue dashboard; deck changes listed in its section 7 (deck not edited).
6. `plan/03` B47: booking-reply reader gate, per-user cap $0.50 or $0.25, host keys.
7. WG3 legal drafts in `docs/legal/` (keep or drop C-WAG-T and question 23).
8. WG-T: 6-10 crews vs stage A's cap of about 20 testers.
9. `plan/11-one-week-plan.md` (untracked, Nilay's own session "Plansy one-week build plan"; not approved).
10. GitHub settings are his; nothing to do now that CI is free.

## Still mention venue fees (fix after review)

`docs/business/00`, `05`, `docs/product/01`, `15`, `docs/legal/03`, `00`, `packages/huddle-engine/README.md`.
