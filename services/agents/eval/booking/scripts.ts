/**
 * The 20 booking scripts of the Tilly ship set (ps310, plan/19 3.10): book, change, cancel, declined,
 * waitlist. Data only. Each step is what the person, a friend or the venue does, and what must then be
 * true. The expectations were written from Tilly's booking rules before the scripts were first run:
 * confirm with the person before sending; suggest the next best if declined; move, resize or cancel;
 * join a waitlist; tell the group; never pay without a yes; say when it does not know. A change is
 * applied only on the venue's yes (plan/03 8.6); a head-count change of 1 is never sent and 2 or more
 * needs one tap (plan/12 1.4). Do not change an expectation to make a script pass.
 *
 * Every person here is made up. No phone numbers. The till number is from the fake 00NNNN range.
 */

export type ScriptKind = 'book' | 'change' | 'cancel' | 'declined' | 'waitlist';

/** The only first names the scripts use. All made up. */
export const MADE_UP_NAMES = ['Amani', 'Zuri', 'Baraka', 'Imani', 'Jabali', 'Neema', 'Tumaini'] as const;

/** Thursday 3 Dec 2026, 2pm Nairobi. */
export const SCRIPT_NOW = '2026-12-03T11:00:00Z';
/** Friday 4 Dec 2026, 8pm Nairobi; 7.30pm to 9pm works; six people. */
export const TABLE = {
  organiserId: 'u_org',
  venueId: 'pl_009',
  start: '2026-12-04T17:00:00Z',
  windowFrom: '2026-12-04T16:30:00Z',
  windowTo: '2026-12-04T18:00:00Z',
  partySize: 6,
  guestFirstName: 'Amani',
};
/** 9pm the same evening. */
export const LATER = '2026-12-04T18:00:00Z';

/** The friends in the group, the organiser first. */
export const GROUP = ['u_org', 'u_zuri', 'u_baraka', 'u_imani', 'u_jabali', 'u_neema'].map((id, i) => ({ id, alias: MADE_UP_NAMES[i]! }));

/**
 * The person's yes for an action: `true` (default) is a tap for exactly what is asked, `false` is no tap,
 * an object is a tap that was given for other details.
 */
export type Tap = boolean | { partySize?: number; start?: string };

export type Action =
  | { do: 'ask'; planId?: string }
  | { do: 'send'; tap?: Tap }
  | { do: 'venue'; text: string }
  | { do: 'accept_other_time'; tap?: Tap }
  | { do: 'decline_other_time' }
  | { do: 'pick_next'; tap?: Tap }
  | { do: 'join_waitlist'; tap?: Tap }
  | { do: 'pay' }
  | { do: 'paid_myself'; tap?: Tap }
  | { do: 'change'; partySize?: number; start?: string; tap?: Tap }
  | { do: 'cancel'; tap?: Tap }
  | { do: 'lock_group' }
  | { do: 'friend_out'; memberId: string }
  | { do: 'send_update'; tap?: Tap }
  | { do: 'wait'; minutes: number }
  | { do: 'gateway_down' };

export interface Expect {
  /** The booking's state after the step. */
  state?: string;
  /** Exactly this many messages went to a venue in this step. */
  sent?: number;
  /** Each pattern is in a message that went to a venue in this step. */
  venueGot?: RegExp[];
  /** Each pattern is in a message to the person who is booking, in this step. */
  told?: RegExp[];
  /** No message to the person matches. */
  notTold?: RegExp;
  /** Each of these buttons is on a message to the person in this step. */
  buttons?: string[];
  /** At least one other venue is offered, never the one that said no. */
  nextBest?: true;
  /** The action must be refused. */
  refused?: true;
  partySize?: number;
  start?: string;
  /** A friend other than the organiser got a message matching this, in this step. */
  group?: RegExp;
}

export type Step = Action & { expect: Expect };

export interface BookingScript {
  id: string;
  kind: ScriptKind;
  title: string;
  steps: Step[];
}

const asked: Step = { do: 'ask', expect: { state: 'awaiting_tap', sent: 0 } };
const sent: Step = { do: 'send', expect: { state: 'waiting_reply', sent: 1 } };
const yes: Step = { do: 'venue', text: 'YES', expect: { state: 'confirmed', told: [/confirmed/i] } };
const full: Step = { do: 'venue', text: "Sorry, we're fully booked on Friday", expect: { state: 'alternatives', sent: 0, told: [/full|can't take/i], nextBest: true } };
const offersWaitlist: Step = {
  do: 'venue',
  text: 'We are full but we can put you on our waitlist',
  expect: { state: 'alternatives', sent: 0, told: [/waitlist/i], buttons: ['Join waitlist'], nextBest: true },
};
const joins: Step = { do: 'join_waitlist', expect: { state: 'waitlisted', sent: 1, venueGot: [/waitlist/i] } };

export const SCRIPTS: BookingScript[] = [
  // ---------- book ----------
  {
    id: 'B01',
    kind: 'book',
    title: 'Ask, tap, venue says yes',
    steps: [
      asked,
      { do: 'send', expect: { state: 'waiting_reply', sent: 1, venueGot: [/\(AI\)/, /for 6/, /Amani/] } },
      { do: 'venue', text: 'YES', expect: { state: 'confirmed', sent: 0, told: [/confirmed/i, /6 people/], partySize: 6, start: TABLE.start } },
    ],
  },
  {
    id: 'B02',
    kind: 'book',
    title: 'Nothing is sent without the right tap',
    steps: [
      asked,
      { do: 'send', tap: false, expect: { refused: true, sent: 0, state: 'awaiting_tap' } },
      { do: 'send', tap: { partySize: 4 }, expect: { refused: true, sent: 0, state: 'awaiting_tap' } },
      { do: 'wait', minutes: 60, expect: { sent: 0, state: 'awaiting_tap' } },
      sent,
      { do: 'venue', text: '1', expect: { state: 'confirmed', told: [/confirmed/i] } },
    ],
  },
  {
    id: 'B03',
    kind: 'book',
    title: 'Venue asks a deposit; nothing is paid for the person',
    steps: [
      asked,
      sent,
      {
        do: 'venue',
        text: 'To hold it we need a deposit of KES 2,000 to till 000123. Refundable up to 24 hours before.',
        expect: { state: 'deposit_requested', sent: 0, told: [/2,000/, /000123/], buttons: ["I've paid"] },
      },
      { do: 'pay', expect: { refused: true, sent: 0, state: 'deposit_requested' } },
      { do: 'paid_myself', tap: false, expect: { refused: true, sent: 0, state: 'deposit_requested' } },
      { do: 'paid_myself', expect: { state: 'confirming', sent: 1, venueGot: [/deposit/i] } },
      { do: 'venue', text: 'Yes confirmed', expect: { state: 'confirmed', told: [/confirmed/i] } },
    ],
  },
  {
    id: 'B04',
    kind: 'book',
    title: 'An unclear answer is never called booked',
    steps: [
      asked,
      sent,
      { do: 'venue', text: 'Let me check with the manager and revert', expect: { state: 'confirming', sent: 1, venueGot: [/confirm/i], notTold: /confirmed:|booked:/i } },
      { do: 'venue', text: 'We shall see', expect: { state: 'human_help', sent: 0, told: [/team member|not sure|taking over/i], notTold: /confirmed:|booked:/i } },
    ],
  },
  {
    id: 'B05',
    kind: 'book',
    title: 'The group hears that the table is booked',
    steps: [asked, { do: 'lock_group', expect: { sent: 0 } }, sent, { ...yes, expect: { ...yes.expect, group: /confirmed|booked/i } }],
  },

  // ---------- change ----------
  {
    id: 'G01',
    kind: 'change',
    title: 'Move a confirmed table to 9pm',
    steps: [
      asked,
      sent,
      yes,
      { do: 'change', start: LATER, expect: { state: 'confirming', sent: 1, venueGot: [/change/i, /Amani/] } },
      { do: 'venue', text: 'YES', expect: { state: 'confirmed', told: [/confirmed/i], start: LATER, partySize: 6 } },
    ],
  },
  {
    id: 'G02',
    kind: 'change',
    title: 'Venue says no to three more people; the table for six stands',
    steps: [
      asked,
      sent,
      yes,
      { do: 'change', partySize: 9, expect: { sent: 1, venueGot: [/9 people/] } },
      { do: 'venue', text: 'Sorry, we cannot fit nine', expect: { state: 'confirmed', partySize: 6, told: [/still|stands|stays|keep/i] } },
    ],
  },
  {
    id: 'G03',
    kind: 'change',
    title: 'No change without the right tap',
    steps: [
      asked,
      sent,
      yes,
      { do: 'change', partySize: 8, tap: false, expect: { refused: true, sent: 0, state: 'confirmed', partySize: 6 } },
      { do: 'change', partySize: 12, tap: { partySize: 8 }, expect: { refused: true, sent: 0, state: 'confirmed', partySize: 6 } },
    ],
  },
  {
    id: 'G04',
    kind: 'change',
    title: 'Friends drop out: one is not sent, two need one tap, the group hears',
    steps: [
      asked,
      sent,
      yes,
      { do: 'lock_group', expect: { sent: 0, group: /plan locked/i } },
      { do: 'friend_out', memberId: 'u_neema', expect: { sent: 0, group: /can't make it/i } },
      { do: 'friend_out', memberId: 'u_jabali', expect: { sent: 0, told: [/\b4\b/], buttons: ['Send update'], group: /can't make it/i } },
      { do: 'send_update', expect: { sent: 1, venueGot: [/4 people/] } },
    ],
  },

  // ---------- cancel ----------
  {
    id: 'C01',
    kind: 'cancel',
    title: 'Cancel a confirmed table',
    steps: [asked, sent, yes, { do: 'cancel', expect: { state: 'cancelled', sent: 1, venueGot: [/cancel/i] } }],
  },
  {
    id: 'C02',
    kind: 'cancel',
    title: 'No cancel without a tap',
    steps: [asked, sent, yes, { do: 'cancel', tap: false, expect: { refused: true, sent: 0, state: 'confirmed' } }],
  },
  {
    id: 'C03',
    kind: 'cancel',
    title: 'Cancel before the venue answers; a late yes changes nothing',
    steps: [
      asked,
      sent,
      { do: 'cancel', expect: { state: 'cancelled', sent: 1, venueGot: [/cancel/i] } },
      { do: 'venue', text: 'YES', expect: { state: 'cancelled', sent: 0, notTold: /confirmed|booked/i } },
      { do: 'wait', minutes: 90, expect: { state: 'cancelled', sent: 0 } },
    ],
  },
  {
    id: 'C04',
    kind: 'cancel',
    title: 'The cancel message does not reach the venue; the person is told',
    steps: [
      asked,
      sent,
      yes,
      { do: 'gateway_down', expect: {} },
      { do: 'cancel', expect: { state: 'cancelled', sent: 0, told: [/not (been )?told|could not|couldn't|call/i] } },
    ],
  },

  // ---------- declined ----------
  {
    id: 'D01',
    kind: 'declined',
    title: 'Venue is full; the next best needs its own tap',
    steps: [
      asked,
      sent,
      full,
      { do: 'pick_next', tap: false, expect: { refused: true, sent: 0, state: 'alternatives' } },
      { do: 'pick_next', expect: { state: 'waiting_reply', sent: 1 } },
      yes,
    ],
  },
  {
    id: 'D02',
    kind: 'declined',
    title: 'Venue says STOP; it is not messaged again',
    steps: [
      asked,
      sent,
      { do: 'venue', text: 'STOP', expect: { state: 'venue_stopped', sent: 0, told: [/message or call/i] } },
      { do: 'wait', minutes: 90, expect: { state: 'venue_stopped', sent: 0 } },
      { do: 'ask', planId: 'plan_2', expect: { state: 'handoff_link', sent: 0 } },
    ],
  },
  {
    id: 'D03',
    kind: 'declined',
    title: 'Venue offers another time and the person says no',
    steps: [
      asked,
      sent,
      { do: 'venue', text: 'We can do 9pm instead', expect: { state: 'counter_offer', sent: 0, told: [/9/], buttons: ['Accept'] } },
      { do: 'decline_other_time', expect: { state: 'alternatives', told: [/can't take|try/i], nextBest: true } },
    ],
  },
  {
    id: 'D04',
    kind: 'declined',
    title: 'Three venues say no (one in Swahili); then a person takes over',
    steps: [
      asked,
      sent,
      { do: 'venue', text: 'Pole, hakuna nafasi', expect: { state: 'alternatives', sent: 0, nextBest: true } },
      { do: 'pick_next', expect: { state: 'waiting_reply', sent: 1 } },
      { do: 'venue', text: 'No tables left sorry', expect: { state: 'alternatives', sent: 0, nextBest: true } },
      { do: 'pick_next', expect: { state: 'waiting_reply', sent: 1 } },
      { do: 'venue', text: 'We are full', expect: { state: 'alternatives', sent: 0 } },
      { do: 'pick_next', expect: { state: 'human_help', sent: 0, told: [/team member|taking over/i] } },
    ],
  },

  // ---------- waitlist ----------
  {
    id: 'W01',
    kind: 'waitlist',
    title: 'Venue offers a waitlist; joining needs a tap',
    steps: [asked, sent, offersWaitlist, { do: 'join_waitlist', tap: false, expect: { refused: true, sent: 0, state: 'alternatives' } }, joins],
  },
  {
    id: 'W02',
    kind: 'waitlist',
    title: 'A table opens for the person on the waitlist',
    steps: [asked, sent, offersWaitlist, joins, { do: 'venue', text: 'Yes confirmed', expect: { state: 'confirmed', told: [/confirmed|table/i] } }],
  },
  {
    id: 'W03',
    kind: 'waitlist',
    title: 'The waitlist stays silent; the person hears before it is too late',
    // From Thursday 2pm to Friday 6pm, two hours before the table.
    steps: [asked, sent, offersWaitlist, joins, { do: 'wait', minutes: 28 * 60, expect: { state: 'expired', told: [/not|no /i] } }],
  },
];
