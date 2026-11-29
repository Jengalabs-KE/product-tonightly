# @tonightly/core

Shared types and the API client for every app.

- `CATEGORIES`: our 10 top-level categories (food, drinks, nightlife, events, hospitality, business, family, culture, wellness, getaways).
- Types: `Place`, `PlaceSource`, `Event`, `User`, `Crew`, `CrewMember`, `Plan`, `Pitch`, `Vote`, `Take` (a review), `Save`.
- `createApi({ url, anonKey })`: calls the database functions over Supabase REST (`placePins`, `categoryCounts`).

Test: `pnpm --filter @tonightly/core test`.
