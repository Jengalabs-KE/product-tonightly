/**
 * Scripted chats for the free 1:1 plan flow (plan/13 V8, WG2): English, Swahili and Sheng. Each chat is a
 * list of turns by an organiser and up to three friends, and the step it must reach. They run on the
 * simulator through the real gateway (evals/people-run.ts), scored by rules: the step, the time, the
 * place, the head count, plus checks that hold for every chat (the message cap, nothing before JOIN,
 * nothing after STOP, nothing to a venue).
 *
 * Every name, place and number is made up. "Now" is Thursday 3 Dec 2026, 9:00 in Nairobi.
 * Times are UTC; Nairobi is UTC+3 (Friday 8pm = 17:00Z).
 */
export type Who = 'org' | 'f1' | 'f2' | 'f3';
export type Lang = 'en' | 'sw' | 'sheng';

export type TapSpec = 'yes' | 'no' | 'out' | 'back' | 'book' | 'walk' | 'other' | 'lock' | 'late' | { vote: string } | { pick: string };

export type Turn =
  | { who: Who; say: string }
  | { who: Who; join: true }
  | { who: Who; tap: TapSpec }
  /** Move the clock to this UTC instant and run the timers. */
  | { at: string };

export type Step = 'none' | 'consent_pending' | 'declined' | 'asked_time' | 'collecting' | 'deciding' | 'on' | 'handed_off' | 'walk_in' | 'cancelled';

export interface Expect {
  step: Step;
  occasion?: string;
  startsAt?: string;
  takeSuggestions?: boolean;
  letTillyPick?: boolean;
  /** Counted as in (said yes to the notice and not out). */
  in?: number;
  out?: number;
  winner?: string;
  winnerReason?: string;
  /** An option with this name is on the list. */
  hasOption?: string;
  handoffs?: number;
}

export interface ChatCase {
  id: string;
  lang: Lang;
  about: string;
  turns: Turn[];
  expect: Expect;
}

const org = (say: string): Turn => ({ who: 'org', say });
const yes = (who: Who): Turn => ({ who, tap: 'yes' });
const join = (who: Who): Turn => ({ who, join: true });
const F = {
  fri8: '2026-12-04T17:00:00.000Z',
  fri13: '2026-12-04T10:00:00.000Z',
  fri19: '2026-12-04T16:00:00.000Z',
  fri21: '2026-12-04T18:00:00.000Z',
  fri16: '2026-12-04T13:00:00.000Z',
  fri10am: '2026-12-04T07:00:00.000Z',
  sat13: '2026-12-05T10:00:00.000Z',
  sat14: '2026-12-05T11:00:00.000Z',
  sat16: '2026-12-05T13:00:00.000Z',
  sat19: '2026-12-05T16:00:00.000Z',
  sat1930: '2026-12-05T16:30:00.000Z',
  sat21: '2026-12-05T18:00:00.000Z',
  sat22: '2026-12-05T19:00:00.000Z',
  sun11: '2026-12-06T08:00:00.000Z',
  sun12: '2026-12-06T09:00:00.000Z',
  sun13: '2026-12-06T10:00:00.000Z',
  thu21: '2026-12-03T18:00:00.000Z',
};

/** The crew joins a plan that is already open: two friends, both say yes. */
const crew = (): Turn[] => [join('f1'), yes('f1'), join('f2'), yes('f2')];
/** The cutoff for a Friday 8pm plan made on Thursday morning: Friday 12:00 in Nairobi. */
const CUTOFF = '2026-12-04T09:00:00.000Z';
const AFTER_LOCK = '2026-12-04T09:20:00.000Z';

export const PEOPLE_CASES: ChatCase[] = [
  // ---- One message starts a plan with that time (English) -------------------------------------------------
  { id: 'en-01', lang: 'en', about: 'the brief example', turns: [org("start our planning session for dinner Friday at 8, take everyone's suggestions"), yes('org')], expect: { step: 'collecting', occasion: 'dinner', startsAt: F.fri8, takeSuggestions: true, in: 1 } },
  { id: 'en-02', lang: 'en', about: 'lunch tomorrow, 1pm', turns: [org("let's plan lunch tomorrow at 1pm"), yes('org')], expect: { step: 'collecting', occasion: 'lunch', startsAt: F.fri13 } },
  { id: 'en-03', lang: 'en', about: 'drinks on Saturday', turns: [org('can we plan drinks Saturday 7pm'), yes('org')], expect: { step: 'collecting', occasion: 'drinks', startsAt: F.sat19 } },
  { id: 'en-04', lang: 'en', about: 'a party, Tilly picks', turns: [org('plan a birthday party Saturday at 9pm, let Tilly pick'), yes('org')], expect: { step: 'collecting', occasion: 'party', startsAt: F.sat21, letTillyPick: true } },
  { id: 'en-05', lang: 'en', about: 'brunch with am', turns: [org('help me organise brunch on Sunday at 11am'), yes('org')], expect: { step: 'collecting', occasion: 'brunch', startsAt: F.sun11 } },
  { id: 'en-06', lang: 'en', about: 'nyama choma, 1 with no am or pm', turns: [org('start a plan for nyama choma Sunday 1pm'), yes('org')], expect: { step: 'collecting', occasion: 'nyama choma', startsAt: F.sun13 } },
  { id: 'en-07', lang: 'en', about: 'coffee 4pm tomorrow', turns: [org("we're planning coffee tomorrow 4pm"), yes('org')], expect: { step: 'collecting', occasion: 'coffee', startsAt: F.fri16 } },
  { id: 'en-08', lang: 'en', about: 'tonight at 9', turns: [org('start planning night out tonight at 9'), yes('org')], expect: { step: 'collecting', occasion: 'night out', startsAt: F.thu21 } },
  // ---- Swahili ----------------------------------------------------------------------------------------------
  { id: 'sw-01', lang: 'sw', about: 'saa mbili usiku', turns: [org('tupange dinner Ijumaa saa mbili usiku'), yes('org')], expect: { step: 'collecting', occasion: 'dinner', startsAt: F.fri8 } },
  { id: 'sw-02', lang: 'sw', about: 'saa moja jioni', turns: [org('tunataka kupanga chakula cha jioni kesho saa moja jioni'), yes('org')], expect: { step: 'collecting', occasion: 'dinner', startsAt: F.fri19 } },
  { id: 'sw-03', lang: 'sw', about: 'saa saba mchana', turns: [org('nisaidie kupanga lunch Jumamosi saa saba mchana'), yes('org')], expect: { step: 'collecting', occasion: 'lunch', startsAt: F.sat13 } },
  { id: 'sw-04', lang: 'sw', about: 'drinks, everyone suggests', turns: [org('anzisha mpango wa vinywaji Jumamosi saa tatu usiku, wote wapendekeze'), yes('org')], expect: { step: 'collecting', occasion: 'drinks', startsAt: F.sat21, takeSuggestions: true } },
  { id: 'sw-05', lang: 'sw', about: 'saa sita mchana is noon', turns: [org('tupange nyama choma Jumapili saa sita mchana'), yes('org')], expect: { step: 'collecting', occasion: 'nyama choma', startsAt: F.sun12 } },
  { id: 'sw-06', lang: 'sw', about: 'saa nne asubuhi is 10 in the morning', turns: [org('tuanze kupanga kahawa kesho saa nne asubuhi'), yes('org')], expect: { step: 'collecting', occasion: 'coffee', startsAt: F.fri10am } },
  { id: 'sw-07', lang: 'sw', about: 'saa nne usiku is 10 at night', turns: [org('tupange sherehe Jumamosi saa nne usiku'), yes('org')], expect: { step: 'collecting', occasion: 'party', startsAt: F.sat22 } },
  { id: 'sw-08', lang: 'sw', about: 'Tilly chooses (chagua wewe)', turns: [org('tunapanga dinner kesho saa mbili, chagua wewe'), yes('org')], expect: { step: 'collecting', occasion: 'dinner', startsAt: F.fri8, letTillyPick: true } },
  // ---- Sheng ------------------------------------------------------------------------------------------------
  { id: 'sh-01', lang: 'sheng', about: 'tuplan dinner', turns: [org('tuplan dinner Ijumaa saa mbili'), yes('org')], expect: { step: 'collecting', occasion: 'dinner', startsAt: F.fri8 } },
  { id: 'sh-02', lang: 'sheng', about: 'tuseti kuchoma', turns: [org('tuseti kuchoma Jumamosi 2pm'), yes('org')], expect: { step: 'collecting', occasion: 'nyama choma', startsAt: F.sat14 } },
  { id: 'sh-03', lang: 'sheng', about: 'everyone suggests', turns: [org('tuweke plan ya drinks kesho 8pm, kila mtu apendekeze'), yes('org')], expect: { step: 'collecting', occasion: 'drinks', startsAt: F.fri8, takeSuggestions: true } },
  { id: 'sh-04', lang: 'sheng', about: 'night out, saa tatu', turns: [org('tuplan kutoka usiku Ijumaa saa tatu'), yes('org')], expect: { step: 'collecting', occasion: 'night out', startsAt: F.fri21 } },
  { id: 'sh-05', lang: 'sheng', about: 'saa kumi jioni is 4pm', turns: [org('tushikane kuchill Jumamosi saa kumi jioni'), yes('org')], expect: { step: 'collecting', occasion: 'hangout', startsAt: F.sat16 } },
  { id: 'sh-06', lang: 'sheng', about: 'saa saba, tuplan lunch', turns: [org('tuplan lunch kesho, saa saba'), yes('org')], expect: { step: 'collecting', occasion: 'lunch', startsAt: F.fri13 } },
  { id: 'sh-07', lang: 'sheng', about: 'half past seven', turns: [org('twende tuplan dinner Jumamosi 7:30pm'), yes('org')], expect: { step: 'collecting', occasion: 'dinner', startsAt: F.sat1930 } },
  { id: 'sh-08', lang: 'sheng', about: 'leo usiku', turns: [org('tuset up drinks leo usiku saa tatu'), yes('org')], expect: { step: 'collecting', occasion: 'drinks', startsAt: F.thu21 } },
  // ---- The time is missing or has passed ------------------------------------------------------------------------
  { id: 'en-09', lang: 'en', about: 'asks for the time, then gets it', turns: [org("let's plan dinner Friday"), yes('org'), org('8pm')], expect: { step: 'collecting', occasion: 'dinner', startsAt: F.fri8 } },
  { id: 'sw-09', lang: 'sw', about: 'asks for the time in Swahili', turns: [org('tupange chakula cha jioni Ijumaa'), yes('org'), org('saa mbili')], expect: { step: 'collecting', startsAt: F.fri8 } },
  { id: 'sh-09', lang: 'sheng', about: 'asks, then 8pm', turns: [org('tuplan drinks kesho'), yes('org'), org('8pm')], expect: { step: 'collecting', occasion: 'drinks', startsAt: F.fri8 } },
  { id: 'en-10', lang: 'en', about: 'a time that has passed is not accepted', turns: [org('plan dinner today at 9am'), yes('org'), org('tomorrow 8pm')], expect: { step: 'collecting', startsAt: F.fri8 } },
  { id: 'en-11', lang: 'en', about: 'never says the time: stays asked', turns: [org("let's plan dinner"), yes('org')], expect: { step: 'asked_time' } },
  // ---- Consent and STOP --------------------------------------------------------------------------------------
  { id: 'en-12', lang: 'en', about: 'the organiser says no to the notice', turns: [org('start planning dinner Friday at 8'), { who: 'org', tap: 'no' }], expect: { step: 'declined' } },
  { id: 'sw-10', lang: 'sw', about: 'the organiser says hapana', turns: [org('tupange dinner Ijumaa saa mbili'), org('hapana')], expect: { step: 'declined' } },
  { id: 'en-13', lang: 'en', about: 'a friend says no: counted out, nothing more', turns: [org('start planning dinner Friday at 8'), yes('org'), join('f1'), { who: 'f1', tap: 'no' }], expect: { step: 'collecting', in: 1 } },
  { id: 'sw-11', lang: 'sw', about: 'a friend types hapana', turns: [org('tupange dinner Ijumaa saa mbili'), yes('org'), join('f1'), { who: 'f1', say: 'hapana' }], expect: { step: 'collecting', in: 1 } },
  { id: 'en-14', lang: 'en', about: 'a friend types STOP after joining', turns: [org('start planning dinner Friday at 8'), yes('org'), join('f1'), yes('f1'), { who: 'f1', say: 'STOP' }, { at: CUTOFF }, { at: AFTER_LOCK }], expect: { step: 'on', in: 1 } },
  { id: 'sh-10', lang: 'sheng', about: 'a friend says acha kunitumia messages', turns: [org('tuplan dinner Ijumaa saa mbili'), yes('org'), join('f1'), yes('f1'), { who: 'f1', say: 'acha kunitumia messages' }], expect: { step: 'collecting', in: 1 } },
  { id: 'en-15', lang: 'en', about: 'the organiser types STOP: the plan ends', turns: [org('start planning dinner Friday at 8'), yes('org'), ...crew(), { who: 'org', say: 'STOP' }], expect: { step: 'cancelled' } },
  // ---- Ideas and votes ----------------------------------------------------------------------------------------------
  { id: 'en-16', lang: 'en', about: 'a friend adds a place; it counts as their pick', turns: [org("start planning dinner Friday at 8, take everyone's suggestions"), yes('org'), join('f1'), yes('f1'), { who: 'f1', say: 'that rooftop on Ngong Rd' }], expect: { step: 'collecting', hasOption: 'Rooftop on Ngong Rd', in: 2 } },
  { id: 'sw-12', lang: 'sw', about: 'a friend adds a place in Swahili', turns: [org('tupange dinner Ijumaa saa mbili, kila mtu apendekeze'), yes('org'), join('f1'), { who: 'f1', say: 'ndio' }, { who: 'f1', say: 'twende Kilimani Bistro' }], expect: { step: 'collecting', hasOption: 'Kilimani Bistro', in: 2 } },
  { id: 'sh-11', lang: 'sheng', about: 'a friend adds a place in Sheng', turns: [org('tuplan dinner Ijumaa saa mbili, kila mtu apendekeze'), yes('org'), join('f1'), yes('f1'), { who: 'f1', say: 'ongeza Mama Pima kwa Westlands' }], expect: { step: 'collecting', hasOption: 'Mama Pima Kwa Westlands', in: 2 } },
  { id: 'en-17', lang: 'en', about: 'ideas are off when the organiser did not ask for them', turns: [org('start planning dinner Friday at 8'), yes('org'), join('f1'), yes('f1'), { who: 'f1', say: 'what about Mama Rocks' }], expect: { step: 'collecting', in: 2 } },
  { id: 'en-18', lang: 'en', about: 'most picks wins at the cutoff', turns: [org("start planning dinner Friday at 8, take everyone's suggestions"), yes('org'), ...crew(), { who: 'f1', tap: { vote: 'kikos-kitchen' } }, { who: 'f2', tap: { vote: 'kikos-kitchen' } }, { who: 'org', tap: { vote: 'saffron-yard' } }, { at: CUTOFF }], expect: { step: 'deciding', winner: "Kiko's Kitchen", winnerReason: 'most_picks', in: 3 } },
  { id: 'en-19', lang: 'en', about: 'a tie goes to the organiser\'s pick', turns: [org('start planning dinner Friday at 8'), yes('org'), join('f1'), yes('f1'), { who: 'f1', tap: { vote: 'mercato-verde' } }, { who: 'org', tap: { vote: 'saffron-yard' } }, { at: CUTOFF }], expect: { step: 'deciding', winner: 'Saffron Yard', winnerReason: 'organiser_pick' } },
  { id: 'en-20', lang: 'en', about: 'a tie the organiser is not in goes to the best fit', turns: [org('start planning dinner Friday at 8'), yes('org'), ...crew(), { who: 'f1', tap: { vote: 'mercato-verde' } }, { who: 'f2', tap: { vote: 'kikos-kitchen' } }, { at: CUTOFF }], expect: { step: 'deciding', winner: "Kiko's Kitchen", winnerReason: 'best_fit' } },
  { id: 'en-21', lang: 'en', about: 'nobody picks: the first option stands', turns: [org('start planning dinner Friday at 8'), yes('org'), ...crew(), { at: CUTOFF }], expect: { step: 'deciding', winner: 'Saffron Yard', winnerReason: 'first_nobody_picked', in: 3 } },
  { id: 'en-22', lang: 'en', about: 'let Tilly pick: the best fit', turns: [org('plan dinner Friday at 8, let Tilly pick'), yes('org'), ...crew(), { at: CUTOFF }], expect: { step: 'deciding', winner: 'Saffron Yard', winnerReason: 'tilly_pick' } },
  { id: 'sw-13', lang: 'sw', about: 'a friend types a number to vote', turns: [org('tupange dinner Ijumaa saa mbili'), yes('org'), join('f1'), yes('f1'), { who: 'f1', say: '2' }, { at: CUTOFF }], expect: { step: 'deciding', winner: "Kiko's Kitchen", winnerReason: 'most_picks' } },
  // ---- Out, back in, late ------------------------------------------------------------------------------------------
  { id: 'sw-14', lang: 'sw', about: 'siwezi kuja: counted out', turns: [org('tupange dinner Ijumaa saa mbili'), yes('org'), ...crew(), { who: 'f2', say: 'siwezi kuja' }], expect: { step: 'collecting', in: 2, out: 1 } },
  { id: 'sh-12', lang: 'sheng', about: 'nimo: back in after out', turns: [org('tuplan dinner Ijumaa saa mbili'), yes('org'), ...crew(), { who: 'f2', tap: 'out' }, { who: 'f2', say: 'nimo' }], expect: { step: 'collecting', in: 3, out: 0 } },
  { id: 'en-23', lang: 'en', about: "can't make it, typed", turns: [org('start planning dinner Friday at 8'), yes('org'), ...crew(), { who: 'f1', say: "sorry can't make it" }], expect: { step: 'collecting', in: 2, out: 1 } },
  { id: 'sh-13', lang: 'sheng', about: 'nitachelewa does not change the plan', turns: [org('tuplan dinner Ijumaa saa mbili'), yes('org'), ...crew(), { who: 'f1', say: 'nitachelewa kidogo' }], expect: { step: 'collecting', in: 3 } },
  { id: 'en-24', lang: 'en', about: "who's coming is answered, not counted", turns: [org('start planning dinner Friday at 8'), yes('org'), ...crew(), { who: 'f1', say: "who's coming?" }], expect: { step: 'collecting', in: 3 } },
  // ---- Organiser commands ----------------------------------------------------------------------------------------------
  { id: 'en-25', lang: 'en', about: 'lock now', turns: [org('start planning dinner Friday at 8'), yes('org'), ...crew(), { who: 'org', say: 'lock now' }], expect: { step: 'deciding', winner: 'Saffron Yard' } },
  { id: 'sh-14', lang: 'sheng', about: 'funga kura', turns: [org('tuplan dinner Ijumaa saa mbili'), yes('org'), ...crew(), { who: 'org', say: 'funga kura' }], expect: { step: 'deciding' } },
  { id: 'en-26', lang: 'en', about: 'cancel', turns: [org('start planning dinner Friday at 8'), yes('org'), ...crew(), { who: 'org', say: 'cancel' }], expect: { step: 'cancelled' } },
  { id: 'sw-15', lang: 'sw', about: 'ghairi', turns: [org('tupange dinner Ijumaa saa mbili'), yes('org'), ...crew(), { who: 'org', say: 'ghairi' }], expect: { step: 'cancelled' } },
  { id: 'en-27', lang: 'en', about: 'change the time', turns: [org('start planning dinner Friday at 8'), yes('org'), { who: 'org', say: 'change time to 9pm' }], expect: { step: 'collecting', startsAt: F.fri21 } },
  { id: 'sw-16', lang: 'sw', about: 'badilisha saa', turns: [org('tupange dinner Ijumaa saa mbili'), yes('org'), { who: 'org', say: 'badilisha saa tatu usiku' }], expect: { step: 'collecting', startsAt: F.fri21 } },
  // ---- Book, walk in, hand-off -----------------------------------------------------------------------------------------
  { id: 'en-28', lang: 'en', about: 'Book by tap hands the plan to booking', turns: [org('start planning dinner Friday at 8'), yes('org'), ...crew(), { at: CUTOFF }, { who: 'org', tap: 'book' }], expect: { step: 'handed_off', handoffs: 1, in: 3 } },
  { id: 'en-29', lang: 'en', about: 'Book typed', turns: [org('start planning dinner Friday at 8'), yes('org'), ...crew(), { at: CUTOFF }, { who: 'org', say: 'book it' }], expect: { step: 'handed_off', handoffs: 1 } },
  { id: 'sw-17', lang: 'sw', about: 'weka booking tafadhali', turns: [org('tupange dinner Ijumaa saa mbili'), yes('org'), ...crew(), { at: CUTOFF }, { who: 'org', say: 'weka booking tafadhali' }], expect: { step: 'handed_off', handoffs: 1 } },
  { id: 'en-30', lang: 'en', about: 'walk in: no booking is handed over', turns: [org('start planning dinner Friday at 8'), yes('org'), ...crew(), { at: CUTOFF }, { who: 'org', tap: 'walk' }], expect: { step: 'walk_in', handoffs: 0 } },
  { id: 'sw-18', lang: 'sw', about: 'tutaenda tu', turns: [org('tupange dinner Ijumaa saa mbili'), yes('org'), ...crew(), { at: CUTOFF }, { who: 'org', say: 'tutaenda tu' }], expect: { step: 'walk_in', handoffs: 0 } },
  { id: 'en-31', lang: 'en', about: 'pick another, then Book', turns: [org('start planning dinner Friday at 8'), yes('org'), ...crew(), { at: CUTOFF }, { who: 'org', tap: 'other' }, { who: 'org', tap: { pick: 'mercato-verde' } }, { who: 'org', tap: 'book' }], expect: { step: 'handed_off', winner: 'Mercato Verde', winnerReason: 'organiser_chose', handoffs: 1 } },
  { id: 'en-32', lang: 'en', about: 'the organiser is silent: the leader is locked 15 minutes later', turns: [org('start planning dinner Friday at 8'), yes('org'), ...crew(), { who: 'f1', tap: { vote: 'kikos-kitchen' } }, { at: CUTOFF }, { at: AFTER_LOCK }], expect: { step: 'on', winner: "Kiko's Kitchen", handoffs: 0 } },
  { id: 'en-33', lang: 'en', about: 'a late joiner after the lock is told it is on', turns: [org('start planning dinner Friday at 8'), yes('org'), join('f1'), yes('f1'), { at: CUTOFF }, { at: AFTER_LOCK }, join('f2'), yes('f2')], expect: { step: 'on', in: 3 } },
  { id: 'en-34', lang: 'en', about: 'chatter from a friend does not break the cap', turns: [org('start planning dinner Friday at 8'), yes('org'), join('f1'), yes('f1'), { who: 'f1', say: 'hello' }, { who: 'f1', say: 'hey' }, { who: 'f1', say: 'lol' }, { who: 'f1', say: 'random words here' }, { who: 'f1', say: 'ok' }, { at: CUTOFF }, { at: AFTER_LOCK }], expect: { step: 'on', in: 2 } },
  { id: 'sw-19', lang: 'sw', about: 'a friend who never answers the notice gets nothing more', turns: [org('tupange dinner Ijumaa saa mbili'), yes('org'), join('f1'), { who: 'f1', say: 'niko ndani' }, { at: CUTOFF }, { at: AFTER_LOCK }], expect: { step: 'on', in: 1 } },
  { id: 'en-35', lang: 'en', about: 'a message that is not about plans starts nothing', turns: [org('what is the weather like in Nairobi on Friday')], expect: { step: 'none' } },
];
