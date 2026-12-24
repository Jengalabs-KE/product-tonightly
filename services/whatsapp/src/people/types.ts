import type { PhoneHash } from '../privacy/hash.js';

/**
 * Free Tilly in a 1:1 WhatsApp chat (plan/13 V8, WG2, decision 36). One organiser starts a plan with one
 * message; friends send JOIN and answer with taps; at the cutoff the vote is counted and "It's on" goes to
 * everyone in. Everything here is plain JSON, so a host can keep it in a database (`PeopleStore.exportRows`).
 */

export type SessionStatus =
  /** The organiser has not yet answered Plansy's consent question. Nothing else happens. */
  | 'pending_consent'
  /** The organiser said yes but the day or time is still missing. */
  | 'needs_time'
  /** Ideas and votes are open. */
  | 'collecting'
  /** The cutoff passed and a winner is proposed; the organiser answers Book, Pick another or Walk in (or the lock time passes). */
  | 'deciding'
  /** Locked: "It's on" has gone to everyone in. */
  | 'on'
  | 'cancelled'
  /** The night is over. */
  | 'closed';

export type OptionSource = 'tilly' | 'organiser' | 'friend';

export interface PlanOption {
  id: string;
  name: string;
  area?: string;
  pricePerHead?: string;
  source: OptionSource;
  /** How well it fits the group, 0 to 100. From Tilly's rules; used only to break a tie nobody voted on. */
  fit: number;
  /** Order added, for "first option stands". */
  order: number;
}

export type ConsentState = 'pending' | 'yes' | 'no';

/** The kinds of message Tilly sends in this flow. */
export type MessageKind =
  | 'consent'
  | 'consent_no'
  | 'started'
  | 'share'
  | 'need_time'
  | 'welcome'
  | 'vote'
  | 'ack'
  | 'decide'
  | 'pick_another'
  | 'handoff'
  | 'walk_in'
  | 'its_on'
  | 'reminder'
  | 'cancelled'
  | 'status'
  | 'ended'
  | 'help';

export interface Participant {
  hash: PhoneHash;
  role: 'organiser' | 'friend';
  /** The organiser's first name from the WhatsApp profile (a plain name), for "Wanjiru's dinner". Friends' names are never kept. */
  firstName?: string;
  consent: ConsentState;
  /** After consent: still in, or "can't make it". */
  rsvp: 'in' | 'out';
  /** The option this person picked (one pick, Simple mode). Picking is also saying "I'm in". */
  vote?: string;
  /** Ideas this person gave (each friend may give a few). */
  ideas: number;
  /** Messages Tilly sent this person for this plan, and what they were. Never more than the cap. */
  sent: number;
  sentKinds: MessageKind[];
  /** The person sent STOP: nothing more is sent. */
  stopped?: boolean;
  joinedAt: string;
  /** They said "running late" on the reminder. */
  late?: boolean;
}

export interface HandoffRecord {
  /** `book` hands the plan to the booking flow; `walk_in` records that the crew will walk in. */
  kind: 'book' | 'walk_in';
  at: string;
  ref?: string;
  placeName: string;
  partySize: number;
}

export interface Session {
  id: string;
  /** The code friends send in "JOIN <code>". */
  code: string;
  status: SessionStatus;
  organiser: PhoneHash;
  occasion: string;
  /** Local day (YYYY-MM-DD) named before the time was known. */
  dayHint?: string;
  startsAt?: string;
  createdAt: string;
  ideasCloseAt?: string;
  cutoffAt?: string;
  lockAt?: string;
  reminderAt?: string;
  /** "Take everyone's suggestions": friends may add places. */
  takeSuggestions: boolean;
  /** "Let Tilly pick": one pick, the organiser's tap locks it. */
  letTillyPick: boolean;
  options: PlanOption[];
  participants: Record<string, Participant>;
  /** The proposed or locked place. */
  winnerId?: string;
  /** Why this one: the rule that picked it ("most picks", "organiser's pick broke the tie", "best fit", "first option, nobody picked"). */
  winnerReason?: WinnerReason;
  /** Tilly's vote refresh went out when ideas closed. */
  ideasClosed?: boolean;
  lockedAt?: string;
  lockedBy?: 'organiser' | 'time';
  itsOnSent?: boolean;
  reminderSent?: boolean;
  handoff?: HandoffRecord;
  /** An "also try" list is open for the organiser (Pick another). */
  pickingAnother?: boolean;
  cancelledAt?: string;
  /** What the idea cap and the option cap refused, for the count only. */
  refused: { ideas: number; options: number };
}

export type WinnerReason = 'most_picks' | 'organiser_pick' | 'best_fit' | 'first_nobody_picked' | 'tilly_pick' | 'organiser_chose';

export interface PeopleConfig {
  /** Messages a friend may get for one plan (plan/13: 4). */
  friendCap: number;
  /** A safety net for the organiser, who is not a friend and needs more (the decision, booking news). */
  organiserCap: number;
  /** Most friends in one plan. */
  maxFriends: number;
  maxOptions: number;
  /** Ideas one friend may give. */
  ideasPerFriend: number;
  /** Minutes between the cutoff and the automatic lock (plan/12 K2). */
  lockGraceMin: number;
  /** The group hears at least this many minutes before the start, or the organiser's wait is skipped (plan/12 K2). */
  lockBeforeStartMin: number;
  /** Reminder lead time before the plan, in minutes. */
  reminderLeadMin: number;
  /** A plan this close or closer cannot start (plan/12: nobody can answer in time). */
  minLeadMin: number;
}

export const DEFAULT_PEOPLE_CONFIG: PeopleConfig = {
  friendCap: 4,
  organiserCap: 12,
  maxFriends: 40,
  maxOptions: 8,
  ideasPerFriend: 2,
  lockGraceMin: 15,
  lockBeforeStartMin: 5,
  reminderLeadMin: 180,
  minLeadMin: 45,
};

/** What can happen to a session. The service turns a WhatsApp message into one of these. */
export type Input =
  | { type: 'join'; from: PhoneHash; hasChatConsent: boolean }
  | { type: 'consent'; from: PhoneHash; answer: 'yes' | 'no' }
  | { type: 'time'; from: PhoneHash; startsAt?: string; dayHint?: string; problem?: 'past' | 'unreadable' }
  | { type: 'rsvp'; from: PhoneHash; answer: 'in' | 'out' }
  | { type: 'vote'; from: PhoneHash; optionId: string }
  | { type: 'idea'; from: PhoneHash; name: string }
  | { type: 'ask_status'; from: PhoneHash }
  | { type: 'late'; from: PhoneHash }
  | { type: 'organiser'; from: PhoneHash; action: OrganiserAction }
  | { type: 'stop'; from: PhoneHash }
  | { type: 'tick' };

export type OrganiserAction =
  | { kind: 'lock_now' }
  | { kind: 'book' }
  | { kind: 'walk_in' }
  | { kind: 'pick_another' }
  | { kind: 'choose'; optionId: string }
  | { kind: 'tilly_pick' }
  | { kind: 'cancel' }
  | { kind: 'change_time'; startsAt?: string; problem?: 'past' | 'unreadable' };

/** What the service must do after a transition. */
export type Effect =
  | { type: 'send'; to: PhoneHash; kind: MessageKind; sentIndex: number; vars?: Record<string, string | number> }
  | { type: 'consent'; who: PhoneHash; answer: 'yes' | 'no' }
  | { type: 'handoff'; handoff: HandoffRecord; organiser: PhoneHash; sessionId: string; slot: string; optionName: string }
  | { type: 'member_event'; event: 'joined' | 'cant_make_it' | 'back_in' | 'running_late'; who: PhoneHash }
  /** A send the budget refused (logged as a count only). */
  | { type: 'capped'; to: PhoneHash; kind: MessageKind };

export interface Env {
  now: Date;
  tz: string;
  cfg: PeopleConfig;
}

export interface Refusal {
  reason: string;
}

export interface Result {
  session: Session;
  effects: Effect[];
  /** Set when the input was refused (not a member, wrong person, wrong time). Nothing changed except possibly a count. */
  refused?: Refusal;
}
