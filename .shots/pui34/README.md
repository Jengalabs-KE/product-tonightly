# Shots for pui34 (thing-to-do page, phone)

390 wide, light and dark, at 2x. Made from fixtures (invented places, example.org links), not from the live API.

| File | State |
| --- | --- |
| `loaded-*` | A full row: photo, reasons, every fact row with its source, sources with check times, the action bar |
| `thin-*` | A thin row: no photo, price and kids not stated, walk-in, one source, the warning tag |
| `loading-*` | Skeleton that keeps the page's shape |
| `not-found-*` | "This one isn't listed any more" |
| `offline-*` | Offline with nothing kept |
| `offline-kept-*` | Offline, showing the copy kept from the last good visit, with the offline bar |

How they were made: the test block "shots of the states" in
`apps/mobile/src/features/thing/__tests__/ThingScreen.test.tsx` writes each state as a page when `THING_SHOTS=<folder>` is set
(it is skipped otherwise). Chromium then photographs each page at 390 wide. These are the app's own react-native-web
output, not a device: fonts are the system font, and the scroll area is shown fully open.
