import type { Category } from "./categories";

/** ISO 8601 timestamp string as sent by the API. */
export type Timestamp = string;
export type Uuid = string;

export interface LngLat {
  lng: number;
  lat: number;
}

export type PlaceStatus = "open" | "closed_temporarily" | "closed_permanently" | "unverified";

/** Where a fact came from. Licence is stored per source row (see docs/product data plan). */
export type PlaceSourceName = "overture" | "osm" | "google" | "partner" | "venue" | "user";

export interface PlaceSourceIds {
  overture?: string;
  osm?: string;
  /** Google place ID: the only Google field we may keep. */
  google?: string;
  [source: string]: string | undefined;
}

/** Opening hours by weekday (0 = Monday), each as "HH:MM-HH:MM" ranges. */
export type OpeningHours = Partial<Record<0 | 1 | 2 | 3 | 4 | 5 | 6, string[]>>;

export interface Place {
  id: Uuid;
  name: string;
  category: Category;
  subcategory: string | null;
  location: LngLat;
  address: string | null;
  phone: string | null;
  website: string | null;
  hours: OpeningHours | null;
  /** 1 (cheap) to 4 (top end); null when unknown. */
  priceLevel: 1 | 2 | 3 | 4 | null;
  sourceIds: PlaceSourceIds;
  /** 0 to 1: how sure we are the place exists and the facts are right. */
  confidence: number | null;
  status: PlaceStatus;
  firstSeen: Timestamp;
  lastSeen: Timestamp;
}

/** The light shape the map and lists use. */
export interface PlacePin {
  id: Uuid;
  name: string;
  category: Category;
  subcategory: string | null;
  location: LngLat;
  address: string | null;
}

export interface PlaceSource {
  placeId: Uuid;
  source: PlaceSourceName;
  sourceId: string;
  licence: string;
  fetchedAt: Timestamp;
  rawFacts: Record<string, unknown>;
}

export interface Event {
  id: Uuid;
  placeId: Uuid | null;
  title: string;
  category: Category;
  startsAt: Timestamp;
  endsAt: Timestamp | null;
  ticketUrl: string | null;
  priceFrom: number | null;
  currency: string | null;
  source: PlaceSourceName;
  sourceId: string | null;
}

export interface User {
  id: Uuid;
  handle: string;
  displayName: string;
  avatarUrl: string | null;
  homeCity: string | null;
  createdAt: Timestamp;
}

/** A group of friends who go out together. */
export interface Crew {
  id: Uuid;
  name: string;
  createdBy: Uuid;
  createdAt: Timestamp;
}

export type CrewRole = "owner" | "member";

export interface CrewMember {
  crewId: Uuid;
  userId: Uuid;
  role: CrewRole;
  joinedAt: Timestamp;
}

export type PlanStatus = "deciding" | "decided" | "booked" | "happening" | "done" | "cancelled";

/** One night out: who, when, and (once decided) where. */
export interface Plan {
  id: Uuid;
  crewId: Uuid | null;
  createdBy: Uuid;
  title: string;
  startsAt: Timestamp | null;
  status: PlanStatus;
  decidedPitchId: Uuid | null;
  createdAt: Timestamp;
}

/** A suggestion inside a plan: a place or an event someone (or the concierge) puts forward. */
export interface Pitch {
  id: Uuid;
  planId: Uuid;
  placeId: Uuid | null;
  eventId: Uuid | null;
  pitchedBy: Uuid | null;
  /** True when the AI concierge made the suggestion. */
  byConcierge: boolean;
  note: string | null;
  createdAt: Timestamp;
}

export type VoteValue = "yes" | "no" | "maybe";

export interface Vote {
  pitchId: Uuid;
  userId: Uuid;
  value: VoteValue;
  createdAt: Timestamp;
}

/** A review. */
export interface Take {
  id: Uuid;
  placeId: Uuid;
  userId: Uuid;
  planId: Uuid | null;
  /** 1 to 5. */
  rating: number;
  body: string | null;
  visitedOn: string | null;
  createdAt: Timestamp;
}

export interface Save {
  userId: Uuid;
  placeId: Uuid;
  createdAt: Timestamp;
}
