Status: finished
Model and effort I ran as: sonnet, medium
What I did: Added keys `button-dark` and `on-button-dark` to extra.json in both kits. Light: ink #17181C fill, white text (as before). Dark: v2 grey-200 #D3D6DC fill, v2 grey-950 #17181C text.
Dark ratios: fill on page #17181C = 12.18:1 (needs 3); text on fill = 12.18:1 (needs 4.5). Light: text 17.74:1, fill on page 16.40:1.
Web `.tn-btn-dark` and native `Button` variant `dark` now read the keys. Added pair "Dark button fill on page" (ui, 3:1) to both pairs.ts (first seen failing in dark, #17181C on #17181C); "Dark button" text pair now uses the keys.
Files changed: packages/ui-{web,native}/src/tokens/extra.json, src/tokens/generated.ts, src/a11y/pairs.ts, CONTRAST.md, test/tokens.test.ts; ui-web src/styles/tokens.css, src/styles/kit.css; ui-native src/components/Button.tsx, test/__snapshots__/snapshots.test.tsx.snap; .handover/pdes13-fix1.md
Wiring files touched: none
Tests run and result:
- ui-web test: pass, Test Files 11 passed (11), Tests 996 passed (996)
- ui-native test: pass, Test Files 13 passed (13), Tests 1128 passed (1128)
- typecheck both kits: pass
- lint both kits: pass
- sync-tokens.mjs --check both kits: pass ("Tokens are up to date.")
- contrast report both kits: 170 checks, 0 fail
Self-check against the brief:
- Dark fill 3:1 on bg, both kits: yes (12.18)
- Dark button text 4.5:1, light and dark: yes (17.74 / 12.18)
- Light looks as before: yes, ink and white, pinned in tokens.test.ts
- Both kits' token tests pin light and dark values of both keys: yes
- Web and native draw from the keys: yes (kit.css line 65, Button.tsx dark variant)
- Generated files and CONTRAST.md up to date, 0 failures: yes
- No threshold, pair or test removed or weakened: yes; only added a pair, edited the "Dark button" pair to use the keys, added a test
- Native snapshot: one line changed, only the dark-theme "I'll book myself" button (fill rgb(23,24,28) -> rgb(211,214,220), text white -> rgb(23,24,28))
Known limits: web gallery snapshot did not change (no dark button in it). The `$bridge` note in extra.json was not updated to mention this key.
What is left or risky: nothing

## Founder said
nothing
