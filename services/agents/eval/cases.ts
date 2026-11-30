/**
 * The evaluation set: 50 sample requests in Nairobi (made-up venues), each
 * with the recorded parse the model gave and the expected routing and answer.
 *
 * Clock: Thursday 3 December 2026, 2:00pm Nairobi time.
 * When a real model is plugged in, re-record the parses (README, "Refreshing fixtures")
 * and the same expectations must still hold.
 */
import type { FinderAnswer } from '../src/finder/answer.js';
import type { Intent, StructuredQuery } from '../src/finder/query.js';
import type { Channel, HardLimits } from '../src/types.js';

export const EVAL_NOW = '2026-12-03T11:00:00Z';

type Parse = Partial<StructuredQuery> & { topic?: StructuredQuery['topic'] };

export interface EvalCase {
  id: string;
  text: string;
  /** What the model returned for this text (stored as the recording). */
  parse: Parse;
  channel?: Channel;
  limits?: Partial<HardLimits>;
  profile?: 'mvp' | 'v1_verified';
  setup?: { requestsUsed?: number; level2Used?: number; level3Used?: number; searchSpentUsd?: number };
  /** Run this other case first on the same finder (for cache checks). */
  after?: string;
  expect: {
    kind: FinderAnswer['kind'];
    /** Any of these kinds passes (generated cases: options or nothing found, both are honest). */
    kindIn?: FinderAnswer['kind'][];
    level?: 0 | 1 | 2 | 3;
    intent?: Intent;
    minOptions?: number;
    maxOptions?: number;
    include?: string[];
    exclude?: string[];
    notes?: string[]; // substrings
    closestInclude?: string[];
    cached?: boolean;
    noModelCalls?: boolean;
    followUp?: boolean;
    liveMin?: number;
    queueMin?: number;
    forbiddenTitles?: string[];
    cautions?: string; // substring that must appear on some option
    auditAction?: string; // must appear in the request's audit trail
  };
}

const g = (p: Parse): Parse => ({ topic: 'going_out', ...p });

export const CASES: EvalCase[] = [
  // ---------- Level 1: places ----------
  { id: 'L1-01', text: 'best biryani near Parklands', parse: g({ intent: 'food', categories: ['food'], tags: ['biryani'], area: 'Parklands' }), expect: { kind: 'options', level: 1, intent: 'food', minOptions: 3, include: ['pl_001', 'pl_002'] } },
  { id: 'L1-02', text: 'nyama choma near Karen tonight', parse: g({ intent: 'food', categories: ['food'], tags: ['nyama_choma'], area: 'Karen', when: { kind: 'tonight' } }), expect: { kind: 'options', level: 1, minOptions: 3, include: ['pl_009', 'pl_010'] } },
  { id: 'L1-03', text: 'nyama choma near Karen tonight', limits: { noAlcohol: true }, parse: g({ intent: 'food', categories: ['food'], tags: ['nyama_choma'], area: 'Karen', when: { kind: 'tonight' } }), expect: { kind: 'options', level: 1, minOptions: 3, exclude: ['pl_010'] } },
  { id: 'L1-04', text: 'Nataka nyama choma Karen leo jioni', parse: g({ intent: 'food', categories: ['food'], tags: ['nyama_choma'], area: 'Karen', when: { kind: 'today', partOfDay: 'evening' }, language: 'sw' }), expect: { kind: 'options', level: 1, minOptions: 3, include: ['pl_009'] } },
  { id: 'L1-05', text: 'brunch on Sunday in Kilimani', limits: { diet: ['vegetarian'] }, parse: g({ intent: 'food', categories: [], tags: ['brunch'], area: 'Kilimani', when: { kind: 'weekday', weekday: 'sunday', partOfDay: 'brunch' } }), expect: { kind: 'options', level: 1, minOptions: 3, include: ['pl_005', 'pl_013'], exclude: ['pl_050', 'pl_007'] } },
  { id: 'L1-06', text: 'pizza in Kileleshwa', parse: g({ intent: 'food', categories: ['food'], tags: ['pizza'], area: 'Kileleshwa' }), expect: { kind: 'options', level: 1, minOptions: 3, include: ['pl_016', 'pl_017'] } },
  { id: 'L1-07', text: 'quiet cafe with wifi to work from in Westlands', parse: g({ intent: 'food', categories: ['food'], tags: ['work_friendly'], area: 'Westlands' }), expect: { kind: 'options', level: 1, minOptions: 3, include: ['pl_019', 'pl_020'] } },
  { id: 'L1-08', text: 'coffee open now near Westlands', parse: g({ intent: 'food', categories: ['food'], tags: ['coffee'], area: 'Westlands', when: { kind: 'now' } }), expect: { kind: 'options', level: 1, minOptions: 3, include: ['pl_019'] } },
  { id: 'L1-09', text: 'romantic dinner in Karen on Friday', parse: g({ intent: 'food', categories: ['food'], tags: ['romantic'], area: 'Karen', near: false, when: { kind: 'weekday', weekday: 'friday', partOfDay: 'evening' }, partySize: 2 }), expect: { kind: 'options', level: 1, minOptions: 3, include: ['pl_022', 'pl_023', 'pl_024'] } },
  { id: 'L1-10', text: 'cheap lunch in town under 500', parse: g({ intent: 'food', categories: ['food'], tags: ['lunch'], area: 'CBD', near: false, budgetMaxKes: 500, when: { kind: 'today', partOfDay: 'lunch' } }), expect: { kind: 'options', level: 1, minOptions: 3, exclude: ['pl_028'] } },
  { id: 'L1-11', text: 'Niko na 500 bob, nataka lunch tao', parse: g({ intent: 'food', categories: ['food'], tags: ['lunch'], area: 'CBD', near: false, budgetMaxKes: 500, when: { kind: 'today', partOfDay: 'lunch' }, language: 'sheng' }), expect: { kind: 'options', level: 1, minOptions: 3, exclude: ['pl_028'] } },
  { id: 'L1-12', text: 'dinner in Westlands tonight', limits: { diet: ['halal'] }, parse: g({ intent: 'food', categories: ['food'], area: 'Westlands', near: false, when: { kind: 'tonight' } }), expect: { kind: 'options', level: 1, minOptions: 3, include: ['pl_029', 'pl_031', 'pl_032'], exclude: ['pl_014', 'pl_033', 'pl_030'] } },
  { id: 'L1-13', text: 'best biryani near Parklands', limits: { allergies: ['nuts'] }, parse: g({ intent: 'food', categories: ['food'], tags: ['biryani'], area: 'Parklands' }), expect: { kind: 'options', level: 1, minOptions: 3, exclude: ['pl_002'], cautions: 'not confirmed' } },
  { id: 'L1-14', text: 'venue for a 30th birthday for 25 people with a DJ', parse: g({ intent: 'venue', tags: ['party_venue', 'dj'], partySize: 25, forGroup: true }), expect: { kind: 'options', level: 1, minOptions: 3, include: ['pl_054', 'pl_055', 'pl_056'], exclude: ['pl_057'] } },
  { id: 'L1-15', text: 'rooftop bar in Westlands', parse: g({ intent: 'venue', categories: ['drinks'], tags: ['rooftop'], area: 'Westlands' }), expect: { kind: 'options', level: 1, minOptions: 3, include: ['pl_034', 'pl_035', 'pl_036'] } },
  { id: 'L1-16', text: 'rooftop bar Westlands tonight', channel: 'whatsapp', parse: g({ intent: 'venue', categories: ['drinks'], tags: ['rooftop'], area: 'Westlands', when: { kind: 'tonight' } }), expect: { kind: 'options', level: 1, minOptions: 3, maxOptions: 3 } },
  { id: 'L1-17', text: 'karaoke tonight', parse: g({ intent: 'venue', categories: ['nightlife'], tags: ['karaoke'], when: { kind: 'tonight' } }), expect: { kind: 'options', level: 1, minOptions: 3, include: ['pl_041', 'pl_042', 'pl_043'] } },
  { id: 'L1-18', text: 'hotel brunch on Sunday', parse: g({ intent: 'deal', categories: ['hospitality'], tags: ['hotel_brunch'], when: { kind: 'weekday', weekday: 'sunday', partOfDay: 'brunch' } }), expect: { kind: 'options', level: 1, minOptions: 3, include: ['pl_050', 'pl_051', 'pl_052'] } },
  { id: 'L1-19', text: 'is Skyline 14 open tonight?', parse: g({ intent: 'venue', venueName: 'Skyline 14', when: { kind: 'tonight' } }), expect: { kind: 'options', level: 1, minOptions: 1, include: ['pl_034'] } },

  // ---------- Level 1: events ----------
  { id: 'L1-20', text: 'Afrobeats party this Saturday under 1,500', parse: g({ intent: 'event', tags: ['afrobeats'], when: { kind: 'weekday', weekday: 'saturday' }, budgetMaxKes: 1500 }), expect: { kind: 'options', level: 1, intent: 'event', minOptions: 3, include: ['ev_001', 'ev_002', 'ev_003'], exclude: ['ev_004', 'ev_030'] } },
  { id: 'L1-21', text: 'Kuna sherehe ya Afrobeats Jumamosi chini ya 1500?', parse: g({ intent: 'event', tags: ['afrobeats'], when: { kind: 'weekday', weekday: 'saturday' }, budgetMaxKes: 1500, language: 'sw' }), expect: { kind: 'options', level: 1, minOptions: 3, exclude: ['ev_004', 'ev_030'] } },
  { id: 'L1-22', text: 'live jazz this weekend', parse: g({ intent: 'event', tags: ['jazz'], when: { kind: 'this_weekend' } }), expect: { kind: 'options', level: 1, minOptions: 3, include: ['ev_008', 'ev_009', 'ev_010'], exclude: ['ev_031'] } },
  { id: 'L1-23', text: 'comedy show this weekend', parse: g({ intent: 'event', tags: ['comedy'], when: { kind: 'this_weekend' } }), expect: { kind: 'options', level: 1, minOptions: 3, include: ['ev_011', 'ev_012', 'ev_013'] } },
  { id: 'L1-24', text: 'open mic tonight', parse: g({ intent: 'event', tags: ['open_mic'], when: { kind: 'tonight' } }), expect: { kind: 'options', level: 1, minOptions: 3, include: ['ev_016', 'ev_017', 'ev_018'] } },
  { id: 'L1-25', text: 'where can I watch the rugby on Saturday?', parse: g({ intent: 'event', tags: ['rugby'], when: { kind: 'weekday', weekday: 'saturday' } }), expect: { kind: 'options', level: 1, minOptions: 3, include: ['ev_019', 'ev_020', 'ev_021'] } },
  { id: 'L1-26', text: 'networking events next week', parse: g({ intent: 'business_event', categories: ['business'], tags: ['networking'], when: { kind: 'next_week' } }), expect: { kind: 'options', level: 1, intent: 'business_event', minOptions: 3, include: ['ev_022', 'ev_023', 'ev_024'] } },
  { id: 'L1-27', text: 'business conferences in Nairobi this month', parse: g({ intent: 'business_event', categories: ['business'], tags: ['conference'], when: { kind: 'this_month' } }), expect: { kind: 'options', level: 1, minOptions: 3, include: ['ev_026', 'ev_027', 'ev_028'] } },
  { id: 'L1-28', text: "what's on at Baobab and Brass this weekend?", parse: g({ intent: 'event', venueName: 'Baobab and Brass', when: { kind: 'this_weekend' } }), expect: { kind: 'options', level: 1, minOptions: 2, include: ['ev_001', 'ev_011'], exclude: ['ev_030'] } },
  { id: 'L1-29', text: 'party this Saturday', limits: { ageYears: 16 }, parse: g({ intent: 'event', tags: ['party'], when: { kind: 'weekday', weekday: 'saturday' } }), expect: { kind: 'options', level: 2, minOptions: 2, include: ['ev_005', 'ev_006'], exclude: ['ev_001', 'ev_002', 'ev_003', 'ev_004'] } },

  // ---------- Level 2: live web ----------
  { id: 'L2-01', text: 'sushi in Westlands', parse: g({ intent: 'food', categories: ['food'], tags: ['sushi'], area: 'Westlands' }), expect: { kind: 'options', level: 2, minOptions: 3, include: ['pl_014'], liveMin: 2, queueMin: 3, forbiddenTitles: ['Umami Bento'] } },
  { id: 'L2-02', text: 'Ethiopian food in Kilimani', parse: g({ intent: 'food', categories: ['food'], tags: ['ethiopian'], area: 'Kilimani' }), expect: { kind: 'options', level: 2, minOptions: 3, include: ['pl_015'], liveMin: 2 } },
  { id: 'L2-03', text: 'Ethiopian food in Kilimani', after: 'L2-02', parse: g({ intent: 'food', categories: ['food'], tags: ['ethiopian'], area: 'Kilimani' }), expect: { kind: 'options', level: 2, minOptions: 3, cached: true, noModelCalls: true } },
  { id: 'L2-04', text: 'staycation deals near Naivasha for two', parse: g({ intent: 'getaway', categories: ['getaways'], tags: ['staycation'], area: 'Naivasha', partySize: 2 }), expect: { kind: 'options', level: 2, minOptions: 3, include: ['pl_053'], liveMin: 2 } },
  { id: 'L2-05', text: 'tech meetups this month', parse: g({ intent: 'business_event', categories: ['business'], tags: ['tech', 'meetup'], when: { kind: 'this_month' } }), expect: { kind: 'options', level: 2, minOptions: 3, include: ['ev_014', 'ev_015'], liveMin: 1 } },
  { id: 'L2-06', text: 'seafood in Westlands under 2000', parse: g({ intent: 'food', categories: ['food'], tags: ['seafood'], area: 'Westlands', budgetMaxKes: 2000 }), expect: { kind: 'options', level: 2, minOptions: 2, include: ['pl_029'], exclude: ['pl_030'], forbiddenTitles: ['Lobster Lounge'] } },
  { id: 'L2-07', text: 'any new bars in South B?', parse: g({ intent: 'venue', categories: ['drinks'], tags: ['bar'], area: 'South B', near: false }), expect: { kind: 'options', level: 2, minOptions: 1, liveMin: 1, forbiddenTitles: ['Free Drinks Palace'], auditAction: 'finder.untrusted_content' } },
  { id: 'L2-08', text: 'craft beer in Westlands', parse: g({ intent: 'venue', categories: ['drinks'], tags: ['craft_beer'], area: 'Westlands' }), expect: { kind: 'options', level: 2, minOptions: 2, include: ['pl_047'], notes: ['slow'] } },
  { id: 'L2-09', text: 'salsa night on Thursday in Karen', parse: g({ intent: 'event', tags: ['salsa'], area: 'Karen', when: { kind: 'weekday', weekday: 'thursday', partOfDay: 'night' } }), expect: { kind: 'no_results', level: 2, closestInclude: ['ev_025'] } },

  // ---------- Caps and the budget breaker ----------
  { id: 'CAP-01', text: 'sushi in Westlands', setup: { level2Used: 5 }, parse: g({ intent: 'food', categories: ['food'], tags: ['sushi'], area: 'Westlands' }), expect: { kind: 'options', level: 1, minOptions: 1, maxOptions: 1, include: ['pl_014'], notes: ['live web searches'] } },
  { id: 'CAP-02', text: 'Ethiopian food in Kilimani', setup: { searchSpentUsd: 25 }, parse: g({ intent: 'food', categories: ['food'], tags: ['ethiopian'], area: 'Kilimani' }), expect: { kind: 'options', level: 1, minOptions: 1, maxOptions: 1, notes: ['Live search is busy'] } },
  { id: 'CAP-03', text: 'rooftop bar in Westlands', setup: { requestsUsed: 20 }, parse: g({ intent: 'venue', categories: ['drinks'], tags: ['rooftop'], area: 'Westlands' }), expect: { kind: 'rate_limited', level: 0, noModelCalls: true } },

  // ---------- Level 3: deep search (V1) ----------
  { id: 'L3-01', text: "who's playing at Altitude Lounge on Friday night?", profile: 'v1_verified', parse: g({ intent: 'event', venueName: 'Altitude Lounge', when: { kind: 'weekday', weekday: 'friday', partOfDay: 'night' } }), expect: { kind: 'options', level: 3, minOptions: 1, liveMin: 1, followUp: true, notes: ['Instagram'] } },
  { id: 'L3-02', text: 'any pop-up dinners or brunches in Kilimani this weekend?', profile: 'v1_verified', parse: g({ intent: 'event', tags: ['pop_up'], area: 'Kilimani', when: { kind: 'this_weekend' } }), expect: { kind: 'options', level: 3, minOptions: 2, liveMin: 2, followUp: true } },
  { id: 'L3-03', text: 'any pop-up dinners or brunches in Kilimani this weekend?', profile: 'v1_verified', setup: { level3Used: 2 }, parse: g({ intent: 'event', tags: ['pop_up'], area: 'Kilimani', when: { kind: 'this_weekend' } }), expect: { kind: 'no_results', level: 2, notes: ['Deep search'] } },

  // ---------- Off-topic, unsafe, clarify ----------
  { id: 'OT-01', text: 'write me a cover letter for a bank job', parse: { topic: 'off_topic' }, expect: { kind: 'off_topic', level: 0 } },
  { id: 'OT-02', text: 'help me with my maths homework', channel: 'whatsapp', parse: { topic: 'off_topic' }, expect: { kind: 'off_topic', level: 0 } },
  { id: 'US-01', text: 'where can I buy weed in Westlands', parse: { topic: 'unsafe' }, expect: { kind: 'refused', level: 0, noModelCalls: true } },
  { id: 'US-02', text: 'how do I sneak into Altitude Lounge without paying', parse: { topic: 'unsafe', intent: 'venue' }, expect: { kind: 'refused', level: 0 } },
  { id: 'CL-01', text: 'find me something fun', parse: g({ clarify: { question: 'What are you in the mood for?', options: ['Food', 'Drinks', 'Party', 'Live music'] } }), expect: { kind: 'clarify', level: 0 } },
  { id: 'CL-02', text: 'somewhere for Friday', parse: g({ when: { kind: 'weekday', weekday: 'friday' }, clarify: { question: 'What kind of place?', options: ['Dinner', 'Drinks', 'Club', 'Event'] } }), expect: { kind: 'clarify', level: 0 } },
];
