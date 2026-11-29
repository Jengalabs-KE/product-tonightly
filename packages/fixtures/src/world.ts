import { buildEvents, type EventWorld } from "./events.js";
import { buildMedia, type MediaWorld } from "./media.js";
import { buildPeople, type PeopleWorld } from "./people.js";
import { buildPlans, type PlansWorld } from "./plans.js";
import { AREAS, CATEGORIES, NAIROBI, TAGS } from "./reference.js";
import { Rng } from "./rng.js";
import { buildSocial, type SocialWorld } from "./social.js";
import { DEFAULT_ANCHOR, type Clock } from "./time.js";
import type { AreaRow, CategoryRow, CityRow, FakeVenueScript, SourceRow, TagRow, VenueReply } from "./types.js";
import { SOURCES, addOptins, buildVenues, type VenueWorld } from "./venues.js";
import { VENUE_REPLIES, buildFakeVenueScripts } from "./whatsapp.js";

export const DEFAULT_SEED = "tonightly-nairobi-v1";

export interface WorldOptions {
  /** Change it and you get a different, still valid, Nairobi. Tests should use the default. */
  seed?: string;
  /** Every date is relative to this moment. Defaults to Friday 5 Feb 2027, 12:00 Nairobi time. */
  anchor?: Date;
}

export interface Tables extends Omit<VenueWorld, never>, EventWorld, PeopleWorld, PlansWorld, SocialWorld {
  cities: CityRow[];
  areas: AreaRow[];
  categories: CategoryRow[];
  tags: TagRow[];
  sources: SourceRow[];
  event_submissions: MediaWorld["event_submissions"];
}

export interface World {
  meta: { seed: string; anchor: string; version: string };
  /** One entry per database table in `plan/02-data-model.md`. */
  tables: Tables;
  /** Test material that is not a table. */
  venue_replies: readonly VenueReply[];
  fake_venues: FakeVenueScript[];
  posters: MediaWorld["posters"];
  pages: MediaWorld["pages"];
  files: MediaWorld["files"];
}

export const FIXTURES_VERSION = "1.0.0";

export function buildWorld(opts: WorldOptions = {}): World {
  const seed = opts.seed ?? DEFAULT_SEED;
  const clock: Clock = { anchor: opts.anchor ?? DEFAULT_ANCHOR };
  // Each part gets its own stream so adding to one part does not reshuffle the others.
  const venues = buildVenues(new Rng(`${seed}:venues`), clock);
  const opted = addOptins(venues, new Rng(`${seed}:optins`), clock);
  const scripts = buildFakeVenueScripts(opted);
  const events = buildEvents(venues.places, new Rng(`${seed}:events`), clock);
  const people = buildPeople(new Rng(`${seed}:people`), clock);
  const plans = buildPlans(venues.places, events.events, scripts, new Rng(`${seed}:plans`), clock);
  const social = buildSocial(venues, plans, new Rng(`${seed}:social`), clock);
  const media = buildMedia(venues.places, events.events, venues.menus, venues.menu_items);

  return {
    meta: { seed, anchor: clock.anchor.toISOString(), version: FIXTURES_VERSION },
    tables: {
      cities: [NAIROBI],
      areas: AREAS,
      categories: CATEGORIES,
      tags: TAGS,
      sources: SOURCES,
      ...venues,
      ...events,
      ...people,
      ...plans,
      ...social,
      event_submissions: media.event_submissions,
    },
    venue_replies: VENUE_REPLIES,
    fake_venues: scripts,
    posters: media.posters,
    pages: media.pages,
    files: media.files,
  };
}
