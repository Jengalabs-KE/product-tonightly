/**
 * Shared domain types for the Tilly agents service.
 *
 * Places and events here are the service's view of the place-data service.
 * The real records live in the place-data pipeline (another workstream); this
 * service only reads them through the tool interfaces in `tools/`.
 */

export const CATEGORIES = [
  'food',
  'drinks',
  'nightlife',
  'events',
  'hospitality',
  'business',
  'family',
  'culture',
  'wellness',
  'getaways',
] as const;
export type Category = (typeof CATEGORIES)[number];

/** Verified: venue/organiser confirmed or passed the queue. Found: extracted from a source. Unconfirmed: new, not checked. */
export type TrustLabel = 'verified' | 'found' | 'unconfirmed';

export type Diet = 'vegetarian' | 'vegan' | 'halal' | 'gluten_free' | 'kosher';

/** Hard limits never traded away for a better score (doc 07, rule 5). */
export interface HardLimits {
  diet: Diet[];
  allergies: string[]; // e.g. "nuts", "shellfish"
  noAlcohol: boolean; // faith or personal choice
  ageYears?: number; // only used to filter age-limited events
  budgetMaxKes?: number; // per person
  /** Areas (ids) the person can't travel to. A place in one is out; a place with no known area is never shown as clear of them. */
  cantTravelAreaIds?: string[];
}

export const NO_LIMITS: HardLimits = { diet: [], allergies: [], noAlcohol: false };

export interface OpeningHours {
  /** 0 = Sunday. */
  days: number[];
  open: string; // "HH:MM"
  close: string; // "HH:MM"; earlier than open means past midnight
  /** One city date, "YYYY-MM-DD": a special day (a holiday, a closure) that replaces the weekly hours. `days` is empty. */
  date?: string;
  /** With `date`: closed all that day. */
  closed?: boolean;
}

export type BookingMethod =
  | { kind: 'whatsapp'; venueRef: string; optedIn: boolean }
  | { kind: 'partner'; partner: string; venueRef: string }
  | { kind: 'phone'; venueRef: string }
  | { kind: 'walk_in' };

export interface SourceLink {
  url: string;
  label: string; // "Venue page", "Ticket page", "Instagram post"
  seenAt: string; // ISO
}

export interface Place {
  id: string;
  name: string;
  city: string;
  area: string;
  /** The area's id, when known; the no-go areas of a person are ids. */
  areaId?: string;
  category: Category;
  tags: string[]; // normalised vocabulary: "biryani", "rooftop", "karaoke"
  /** "Rooftop bar", "Sushi": the place's own type, when the data has one. */
  subcategory?: string;
  diet: Diet[]; // diets the venue clearly serves
  allergenNotes?: string[]; // "nut-heavy menu"
  alcoholFocus: boolean; // bars and clubs where drinks are the point
  avgSpendKes?: number; // per person; undefined = price not listed
  ageMin?: number;
  capacity?: number;
  hours: OpeningHours[];
  booking: BookingMethod;
  rating?: number; // 0-5, ours
  trust: TrustLabel;
  confidence: number; // 0-1
  checkedAt: string; // ISO
  /** The last check by a person or the venue; null: never. Left out: `checkedAt` counts as one. Old: its hours are said as "usually". */
  verifiedAt?: string | null;
  sources: SourceLink[];
  /** Plain notices the card must show ("Opening soon: check the date before you go."). */
  notices?: string[];
  /** The listing's status, when the catalog knows it ("open", "opening_soon"). */
  status?: string;
  /** Approximate point for travel time; area centroid is enough. */
  location?: { lat: number; lng: number };
}

/** The place has not opened: never suggested or picked. Asked for by name, it is shown with its notice. */
export const isNotOpenYet = (p: Pick<Place, 'status'>): boolean => p.status === 'opening_soon';

export type EventStatus = 'scheduled' | 'sold_out' | 'cancelled' | 'postponed' | 'moved' | 'expected';

export interface TonightEvent {
  id: string;
  title: string;
  city: string;
  category: Category;
  tags: string[];
  venueId?: string; // a place id when matched
  venueName: string;
  area: string;
  start: string; // ISO
  end?: string; // ISO
  priceMinKes?: number; // 0 = free; undefined = not listed
  ticketUrl?: string;
  ageMin?: number;
  status: EventStatus;
  trust: TrustLabel;
  confidence: number;
  checkedAt: string;
  /** The last real check; null: never. Left out: `checkedAt` counts as one. */
  verifiedAt?: string | null;
  sources: SourceLink[];
  /** Cautions the catalogue adds (an area advisory's message, ps30). Each becomes a caution on the option. */
  notices?: string[];
}

/** The ten kinds of things to do (Explore spec). */
export const THING_KINDS = [
  'outdoors',
  'wildlife',
  'sights_and_culture',
  'active_and_sport',
  'games_and_fun',
  'classes_and_making',
  'wellness',
  'family_and_kids',
  'shows_and_screens',
  'views_and_sundowners',
] as const;
export type ThingKind = (typeof THING_KINDS)[number];

/**
 * A thing to do: offered on most days (a forest walk, a museum, go-karting). A fixed date and start
 * time makes it an event; somewhere only to eat or drink is a place.
 */
export interface ThingToDo {
  id: string;
  name: string;
  city: string;
  area: string;
  kind: ThingKind;
  tags: string[];
  setting: 'indoor' | 'outdoor';
  /** Good with children. */
  kids: boolean;
  ageMin?: number;
  /** Per person; 0 = free; undefined = price not listed. */
  pricePerHeadKes?: number;
  /** "About 2 hours" on the card. */
  durationMinutes?: number;
  hours: OpeningHours[];
  bookable: boolean;
  trust: TrustLabel;
  checkedAt: string; // ISO
  sources: SourceLink[];
}

export type Channel = 'app' | 'web' | 'whatsapp';

/** The minimum the agents know about a user. No names or phone numbers. */
export interface UserContext {
  userId: string;
  city: string;
  channel: Channel;
  limits: HardLimits;
  signedIn: boolean;
  phoneVerified: boolean;
  /** Optional typed area when location consent is not given. */
  homeArea?: string;
  /** False when live web search is not offered (signed-out visitors). Default: allowed. */
  liveWebAllowed?: boolean;
}
