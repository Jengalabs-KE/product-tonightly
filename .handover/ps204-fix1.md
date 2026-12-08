Status: finished
Model and effort I ran as: sonnet, medium
What I did: A photo added by an edit now starts with consent off unless the same request sends `photoConsent: true` (API). The composer unticks the box when a photo is added, and `updateBody` always sends the tick when the edit adds a new photo path.
Files changed: apps/api/src/modules/takes/takes.ts, apps/api/src/modules/takes/contract.ts, apps/api/src/modules/takes/test/photo-consent.test.ts, apps/mobile/src/features/takes/model.ts, apps/mobile/src/features/takes/Composer.tsx, apps/mobile/src/features/takes/__tests__/photoConsent.test.ts, docs/product/08-places-data-plan.md, .handover/ps204-fix1.md
Wiring files touched: none
Tests run and result:
- pnpm install --frozen-lockfile: ran (only the ignored-build-scripts note)
- build (api and mobile deps): pass
- typecheck contracts, api, mobile: pass
- lint contracts, api, mobile: pass
- mobile `vitest run photoConsent.test.ts didYouGo.test.tsx`: pass, "Test Files 2 passed (2), Tests 25 passed (25)"
- mobile `vitest run reskin.test.tsx screens.test.tsx` (these render the composer): pass, "Test Files 2 passed (2), Tests 73 passed (73)"
Database tests owed (server gate): apps/api/src/modules/takes/test/photo-consent.test.ts (the whole file; changed: "an edit can give it later; a photo added afterwards starts off, the earlier one stays on", new "swapping a consented photo for a new one without the tick leaves no photo on the place page", new "an edit that adds a photo and sends photoConsent: true shows both")
Self-check against the brief:
- Edit adds a photo without photoConsent: new photo off, earlier stays on: `consent = body.photoConsent === true` in updateTake; test owed.
- Swap without photoConsent leaves no photo: same line; swap test owed.
- Add photo with photoConsent: true shows both: new photos inserted on, then the photoConsent update covers all; test owed.
- Adding in composer unticks, removing does not: `withAddedPhotos` in model.ts, used in Composer.tsx; mobile test passes.
- Re-tick after adding sent as true: mobile test passes.
- Added and left unticked sent as false: mobile test passes.
- Words-only edit sends no photoConsent: mobile test passes.
- Doc 08 "## Photos" point 3 has the new sentence.
Known limits: A client that adds a photo by API without consent leaves a Take with mixed consent, which the author's view reads as off. The database test could not run here (no database).
What is left or risky: nothing. In the composer, a photo added while the box is ticked unticks it even if the author wanted it on; they tick again (intended).

## Founder said
nothing
