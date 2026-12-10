# pdes03 shots: the phone frame

Before: the starting commit (ad6fffa). After: the last commit of pdes03-fix1. Same names in `before/` and `after/`.
Mobile web build, made-up data only (the test fakes), JPEG at 2x: 786 px wide for 393 x 852, 640 px wide for 320 x 640.
Taken with `apps/mobile/src/shell/dev/shots-pdes03.mjs` (one port, 5186, stopped after).

| Name | What it shows |
| --- | --- |
| `cold-open-<w>-<theme>` | The first paint on a slow network (400 ms latency, 50 KB/s), 0.7 s after the first byte. |
| `today-bottom-<w>-<theme>` | Today scrolled to the end, with the tab bar. |
| `plans-top-<w>-<theme>` | Plans at rest: in "before", the two party buttons above the tab bar. |
| `plans-bottom-<w>-<theme>` | Plans scrolled to the end. |
| `offline-<w>-<theme>` | Plans after the connection drops: the offline bar. |
| `not-found-<w>-<theme>` | An unknown link. |
| `error-<w>-<theme>` | The error screen (the fake API sends a malformed Plans list, and the screen fails to draw). |

Read with care:

- **Cold open on web is still white at the first byte.** The web build's output is `"single"` (in `app.json`), so
  Expo ignores `app/+html.tsx`. After the change the bundle paints the page colour as its first act, but on a slow
  network the template shows first. Fix (outside this part): set the page colour in the single-page template, or switch
  the web output to `"static"`, where `+html.tsx` already does it. Named in the hand-over.
- **Today** still stops above the tab bar (as before): its screen draws its own scroll view in `features/tonight`, and
  the shell keeps its scene above the bar until that screen takes `useTabBarInset`. Same for Explore.
- **The native splash and its 180 ms cross-fade** cannot be shot from the web build.
- The offline time is the machine's clock when the fake API last answered.
