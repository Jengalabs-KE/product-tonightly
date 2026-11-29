# Mobile app (Expo, iOS and Android)

One code base for iOS and Android (Expo SDK 58, expo-router). It also runs on the web for quick
checks. Boots to the "Tonight" home screen in the brand colours.

## Run it

From the repo root, with the database up and env files written (`pnpm db:start && pnpm env:local`):

```bash
pnpm --filter @tonightly/mobile dev      # Expo web on http://127.0.0.1:5181 (localhost only)
pnpm --filter @tonightly/mobile start    # Expo dev server on 127.0.0.1 (simulators on this machine)
pnpm --filter @tonightly/mobile start:lan  # QR code for Expo Go on a phone on the same network
pnpm --filter @tonightly/mobile ios      # iOS simulator (Mac with Xcode)
pnpm --filter @tonightly/mobile android  # Android emulator
```

A phone can't reach `127.0.0.1`. To see live counts on a phone, set `EXPO_PUBLIC_SUPABASE_URL`
in `apps/mobile/.env.local` to your computer's network address. Without it the screen still works
and says places will show once the database is reachable.

## What is here

- `app/_layout.tsx`: loads Bricolage Grotesque and Plus Jakarta Sans, keeps the splash up until
  fonts are ready.
- `app/index.tsx`: the Tonight screen. Hero with the moon-bubble mark, "Start a plan" and
  "Ask Tilly for ideas" (not wired yet), place counts per category from the database, and the
  empty state for plans.
- `lib/theme.ts`: light and dark themes from `@tonightly/tokens`, following the phone setting.
- `assets/`: icon, splash and favicon, rendered from `brand/logo` by `node scripts/render-icons.mjs`.

## Checks

`pnpm --filter @tonightly/mobile lint | typecheck | test`.

Bundle check without a simulator:
`npx expo export --platform ios --platform android --no-bytecode --output-dir /tmp/expo-check`.
`--no-bytecode` is only needed on ARM Linux (the Hermes compiler ships as an x86 binary there);
on a Mac leave it off.
