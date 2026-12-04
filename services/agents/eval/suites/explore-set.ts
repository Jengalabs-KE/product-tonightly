/**
 * 80 Asks for the Explore request (plan row pex44): what each one must become, by rules alone.
 *
 * Each Ask has the window, the date, the day parts, the kinds and the filters the one Explore request
 * must carry for it, at a fixed clock: Thursday 3 Dec 2026, 14:00 in Nairobi, unless the case sets
 * its own. English, Swahili, Sheng and mixed; at least 27 of the 80 are not plain English.
 *
 * The expected values come from the Explore spec (windows, day parts, the worked Asks), not from
 * what the rules happen to give. No person, phone number or private place is named.
 */
import type { DayPart, ExploreFilters, ExploreKind, ExploreWindowName } from '../../src/finder/explore.js';

export interface ExploreAskCase {
  id: string;
  lang: 'en' | 'sw' | 'sheng' | 'mixed';
  text: string;
  /** The clock for this Ask, when it is not the set's own. */
  now?: string;
  /** Picks for a Plan: the request must go out as `for: { plan }`. */
  planId?: string;
  expect: {
    window: ExploreWindowName;
    /** Only with window `day`. */
    date?: string;
    /** Absent: the request names no day part. */
    dayParts?: DayPart[];
    kinds: ExploreKind[];
    /** Absent: no filter at all. */
    filters?: ExploreFilters;
    /** Area slugs, or `near_me`. Absent: the whole city. */
    where?: string[] | 'near_me';
    /** Slugs the request's categories must hold. */
    categories?: string[];
  };
}

/** Thursday 3 Dec 2026, 14:00 in Nairobi (the same clock as the other sets). */
export const EXPLORE_ASKS_NOW = '2026-12-03T11:00:00Z';

const ALL: ExploreKind[] = ['place', 'event', 'activity'];
const DO: ExploreKind[] = ['place', 'activity'];
const PLACE: ExploreKind[] = ['place'];
const EVENT: ExploreKind[] = ['event'];
const NIGHT: DayPart[] = ['sundowner', 'evening', 'late'];

const FRI = '2026-12-04';
const SAT = '2026-12-05';
const SUN = '2026-12-06';

export const EXPLORE_ASKS: ExploreAskCase[] = [
  // ----- English -----
  { id: 'XA-001', lang: 'en', text: 'something to do Saturday afternoon with kids, outdoors, under 1,500', expect: { window: 'day', date: SAT, dayParts: ['afternoon'], kinds: DO, filters: { kids: true, setting: 'outdoor', pricePerHeadMax: 1500 } } },
  { id: 'XA-002', lang: 'en', text: "what's on now near me", expect: { window: 'now', kinds: ALL, where: 'near_me' } },
  { id: 'XA-003', lang: 'en', text: 'tonight in Westlands, four of us, under 2,000', expect: { window: 'tonight', kinds: ALL, filters: { groupSize: 4, pricePerHeadMax: 2000 }, where: ['westlands'] } },
  { id: 'XA-004', lang: 'en', text: 'a museum tomorrow morning', expect: { window: 'tomorrow', dayParts: ['morning'], kinds: DO, categories: ['sights_and_culture'] } },
  // 18:30: today's day half is over, so the request goes out as tonight.
  { id: 'XA-005', lang: 'en', text: "what's on today", now: '2026-12-03T15:30:00Z', expect: { window: 'tonight', kinds: ALL } },
  { id: 'XA-006', lang: 'en', text: 'dinner Saturday evening for six people', planId: 'plan_demo_1', expect: { window: 'day', date: SAT, dayParts: ['evening'], kinds: PLACE, filters: { groupSize: 6 } } },
  // Asked on Thursday afternoon: Thursday morning is next week's.
  { id: 'XA-007', lang: 'en', text: 'dance class Thursday morning in Karen', expect: { window: 'day', date: '2026-12-10', dayParts: ['morning'], kinds: ['event', 'activity'], where: ['karen'], categories: ['dance'] } },
  { id: 'XA-008', lang: 'en', text: 'things to do this weekend', expect: { window: 'weekend', kinds: DO } },
  { id: 'XA-009', lang: 'en', text: 'free things to do today', expect: { window: 'today', kinds: DO, filters: { free: true } } },
  { id: 'XA-010', lang: 'en', text: 'indoor activities for kids tomorrow afternoon', expect: { window: 'tomorrow', dayParts: ['afternoon'], kinds: DO, filters: { kids: true, setting: 'indoor' } } },
  { id: 'XA-011', lang: 'en', text: 'date idea for Friday evening', expect: { window: 'day', date: FRI, dayParts: ['evening'], kinds: ALL, filters: { groupSize: 2 }, categories: ['date_idea'] } },
  { id: 'XA-012', lang: 'en', text: 'go karting on Sunday', expect: { window: 'day', date: SUN, kinds: DO, categories: ['active_and_sport'] } },
  { id: 'XA-013', lang: 'en', text: 'hiking tomorrow morning', expect: { window: 'tomorrow', dayParts: ['morning'], kinds: DO, categories: ['outdoors'] } },
  { id: 'XA-014', lang: 'en', text: 'free picnic spot this weekend', expect: { window: 'weekend', kinds: DO, filters: { free: true } } },
  { id: 'XA-015', lang: 'en', text: 'late night food', expect: { window: 'tonight', dayParts: ['late'], kinds: PLACE } },
  { id: 'XA-016', lang: 'en', text: 'sundowner spot in Karen', expect: { window: 'tonight', dayParts: ['sundowner'], kinds: DO, where: ['karen'] } },
  { id: 'XA-017', lang: 'en', text: 'sunset views tomorrow', expect: { window: 'tomorrow', dayParts: ['sundowner'], kinds: DO, categories: ['views_and_sundowners'] } },
  { id: 'XA-018', lang: 'en', text: 'where can I take the kids on Sunday morning', expect: { window: 'day', date: SUN, dayParts: ['morning'], kinds: DO, filters: { kids: true } } },
  { id: 'XA-019', lang: 'en', text: "what's happening this weekend", expect: { window: 'weekend', kinds: ALL } },
  { id: 'XA-020', lang: 'en', text: 'tomorrow evening, something chill for two, not too pricey', expect: { window: 'tomorrow', dayParts: ['evening'], kinds: ALL, filters: { groupSize: 2 } } },
  { id: 'XA-021', lang: 'en', text: 'events tomorrow night', expect: { window: 'tomorrow', dayParts: NIGHT, kinds: EVENT } },
  { id: 'XA-022', lang: 'en', text: 'live jazz Friday night', expect: { window: 'day', date: FRI, dayParts: NIGHT, kinds: EVENT, categories: ['jazz'] } },
  { id: 'XA-023', lang: 'en', text: 'brunch on Sunday in Kilimani', expect: { window: 'day', date: SUN, kinds: PLACE, where: ['kilimani'], categories: ['brunch'] } },
  { id: 'XA-024', lang: 'en', text: 'rooftop bar in Westlands tonight', expect: { window: 'tonight', kinds: PLACE, where: ['westlands'], categories: ['rooftop'] } },
  { id: 'XA-025', lang: 'en', text: 'a quiet place to read this afternoon', expect: { window: 'today', dayParts: ['afternoon'], kinds: PLACE } },
  { id: 'XA-026', lang: 'en', text: 'comedy show this weekend', expect: { window: 'weekend', kinds: EVENT, categories: ['comedy'] } },
  { id: 'XA-027', lang: 'en', text: 'pottery studio Saturday morning', expect: { window: 'day', date: SAT, dayParts: ['morning'], kinds: DO, categories: ['classes_and_making'] } },
  { id: 'XA-028', lang: 'en', text: 'yoga tomorrow morning in Lavington', expect: { window: 'tomorrow', dayParts: ['morning'], kinds: DO, where: ['lavington'], categories: ['wellness'] } },
  { id: 'XA-029', lang: 'en', text: 'spa on Sunday', expect: { window: 'day', date: SUN, kinds: DO, categories: ['wellness'] } },
  { id: 'XA-030', lang: 'en', text: 'cinema tonight', expect: { window: 'tonight', kinds: DO, categories: ['shows_and_screens'] } },
  { id: 'XA-031', lang: 'en', text: 'escape room for 5 people tomorrow evening', expect: { window: 'tomorrow', dayParts: ['evening'], kinds: DO, filters: { groupSize: 5 }, categories: ['games_and_fun'] } },
  { id: 'XA-032', lang: 'en', text: 'mini golf with the kids this Saturday', expect: { window: 'day', date: SAT, kinds: DO, filters: { kids: true } } },
  { id: 'XA-033', lang: 'en', text: 'swimming for kids today', expect: { window: 'today', kinds: DO, filters: { kids: true } } },
  { id: 'XA-034', lang: 'en', text: 'something to do right now', expect: { window: 'now', kinds: DO } },
  { id: 'XA-035', lang: 'en', text: "what's on near me tonight", expect: { window: 'tonight', kinds: ALL, where: 'near_me' } },
  { id: 'XA-036', lang: 'en', text: 'free events this weekend', expect: { window: 'weekend', kinds: EVENT, filters: { free: true } } },
  { id: 'XA-037', lang: 'en', text: 'outdoor lunch tomorrow', expect: { window: 'tomorrow', kinds: PLACE, filters: { setting: 'outdoor' } } },
  { id: 'XA-038', lang: 'en', text: 'anything on for a group of 8 tonight, under 3,000 each', expect: { window: 'tonight', kinds: ALL, filters: { groupSize: 8, pricePerHeadMax: 3000 } } },
  { id: 'XA-039', lang: 'en', text: 'wildlife on Saturday', expect: { window: 'day', date: SAT, kinds: DO, categories: ['wildlife'] } },
  { id: 'XA-040', lang: 'en', text: 'bowling tonight in Westlands', expect: { window: 'tonight', kinds: DO, where: ['westlands'], categories: ['games_and_fun'] } },
  { id: 'XA-041', lang: 'en', text: 'trampoline park Sunday afternoon', expect: { window: 'day', date: SUN, dayParts: ['afternoon'], kinds: DO, categories: ['games_and_fun'] } },
  { id: 'XA-042', lang: 'en', text: 'late drinks on Friday', expect: { window: 'day', date: FRI, dayParts: ['late'], kinds: PLACE } },
  { id: 'XA-043', lang: 'en', text: 'clubbing Saturday late', expect: { window: 'day', date: SAT, dayParts: ['late'], kinds: PLACE } },
  { id: 'XA-044', lang: 'en', text: 'daytime things to do on Sunday', expect: { window: 'day', date: SUN, dayParts: ['morning', 'afternoon'], kinds: DO } },
  // 01:00 on Sunday: Saturday's night is still going, and "tonight" means it.
  { id: 'XA-045', lang: 'en', text: 'what is on tonight', now: '2026-12-05T22:00:00Z', expect: { window: 'tonight', kinds: ALL } },
  // Saturday 11:00: asked during the weekend.
  { id: 'XA-046', lang: 'en', text: 'things to do this weekend with kids', now: '2026-12-05T08:00:00Z', expect: { window: 'weekend', kinds: DO, filters: { kids: true } } },

  // ----- Swahili -----
  { id: 'XA-047', lang: 'sw', text: 'kitu cha kufanya Jumamosi mchana na watoto, nje, chini ya 1500', expect: { window: 'day', date: SAT, dayParts: ['afternoon'], kinds: DO, filters: { kids: true, setting: 'outdoor', pricePerHeadMax: 1500 } } },
  { id: 'XA-048', lang: 'sw', text: 'wikendi ndefu, kitu cha kufanya nje', expect: { window: 'weekend', kinds: DO, filters: { setting: 'outdoor' } } },
  { id: 'XA-049', lang: 'sw', text: 'makumbusho kesho asubuhi', expect: { window: 'tomorrow', dayParts: ['morning'], kinds: DO, categories: ['sights_and_culture'] } },
  { id: 'XA-050', lang: 'sw', text: 'kuna nini leo usiku Westlands', expect: { window: 'tonight', kinds: ALL, where: ['westlands'] } },
  { id: 'XA-051', lang: 'sw', text: 'chakula cha jioni kesho Kilimani, watu wanne, chini ya 2000', expect: { window: 'tomorrow', dayParts: ['evening'], kinds: PLACE, filters: { groupSize: 4, pricePerHeadMax: 2000 }, where: ['kilimani'] } },
  { id: 'XA-052', lang: 'sw', text: 'mahali pa kupeleka watoto Jumapili asubuhi bila malipo', expect: { window: 'day', date: SUN, dayParts: ['morning'], kinds: DO, filters: { kids: true, free: true } } },
  // "Kesho kutwa" is the day after tomorrow: Saturday.
  { id: 'XA-053', lang: 'sw', text: 'kesho kutwa kuna nini?', expect: { window: 'day', date: SAT, kinds: ALL } },
  { id: 'XA-054', lang: 'sw', text: 'sherehe usiku wa leo', expect: { window: 'tonight', kinds: EVENT, categories: ['party'] } },
  { id: 'XA-055', lang: 'sw', text: 'sinema kesho jioni', expect: { window: 'tomorrow', dayParts: ['evening'], kinds: DO, categories: ['shows_and_screens'] } },
  { id: 'XA-056', lang: 'sw', text: 'nini kinaendelea wikendi hii', expect: { window: 'weekend', kinds: ALL } },
  { id: 'XA-057', lang: 'sw', text: 'mambo ya kufanya leo mchana ndani, mvua inanyesha', expect: { window: 'today', dayParts: ['afternoon'], kinds: DO, filters: { setting: 'indoor' } } },
  { id: 'XA-058', lang: 'sw', text: 'kuogelea na watoto Jumapili mchana', expect: { window: 'day', date: SUN, dayParts: ['afternoon'], kinds: DO, filters: { kids: true }, categories: ['active_and_sport'] } },
  { id: 'XA-059', lang: 'sw', text: 'machweo leo, mahali pazuri pa kutazama', expect: { window: 'tonight', dayParts: ['sundowner'], kinds: DO, categories: ['views_and_sundowners'] } },
  { id: 'XA-060', lang: 'sw', text: 'muziki wa live Ijumaa usiku', expect: { window: 'day', date: FRI, dayParts: NIGHT, kinds: EVENT, categories: ['live_music'] } },

  // ----- Sheng -----
  { id: 'XA-061', lang: 'sheng', text: 'vitu za kudo Sato arvo na watoi, nje, budget 1.5k', expect: { window: 'day', date: SAT, dayParts: ['afternoon'], kinds: DO, filters: { kids: true, setting: 'outdoor', pricePerHeadMax: 1500 } } },
  { id: 'XA-062', lang: 'sheng', text: 'form ni gani leo usiku Westi', expect: { window: 'tonight', kinds: ALL, where: ['westlands'] } },
  { id: 'XA-063', lang: 'sheng', text: 'ni nini iko Sato usiku', expect: { window: 'day', date: SAT, dayParts: NIGHT, kinds: ALL } },
  { id: 'XA-064', lang: 'sheng', text: 'place ya kuchill na dem wangu Furahiday jioni', expect: { window: 'day', date: FRI, dayParts: ['evening'], kinds: ALL, filters: { groupSize: 2 }, categories: ['date_idea'] } },
  { id: 'XA-065', lang: 'sheng', text: 'movie leo usiku tao', expect: { window: 'tonight', kinds: DO, where: ['cbd'], categories: ['shows_and_screens'] } },
  { id: 'XA-066', lang: 'sheng', text: 'kuna form ya bure wikendi hii', expect: { window: 'weekend', kinds: ALL, filters: { free: true } } },
  { id: 'XA-067', lang: 'sheng', text: 'go kart na mabeshte kesho arvo', expect: { window: 'tomorrow', dayParts: ['afternoon'], kinds: DO, categories: ['active_and_sport'] } },
  { id: 'XA-068', lang: 'sheng', text: 'kuparty leit Sato', expect: { window: 'day', date: SAT, dayParts: ['late'], kinds: EVENT, categories: ['party'] } },
  { id: 'XA-069', lang: 'sheng', text: 'nataka kupeleka watoi mahali poa Sunde asubuhi', expect: { window: 'day', date: SUN, dayParts: ['morning'], kinds: DO, filters: { kids: true } } },
  { id: 'XA-070', lang: 'sheng', text: 'sundowner Furahiday na mabeshte, tuko sita', expect: { window: 'day', date: FRI, dayParts: ['sundowner'], kinds: DO, filters: { groupSize: 6 }, categories: ['views_and_sundowners'] } },
  { id: 'XA-071', lang: 'sheng', text: 'sai kuna nini mtaani', expect: { window: 'now', kinds: ALL, where: 'near_me' } },
  { id: 'XA-072', lang: 'sheng', text: 'hiko kesho mapema', expect: { window: 'tomorrow', dayParts: ['morning'], kinds: DO, categories: ['outdoors'] } },

  // ----- Mixed -----
  { id: 'XA-073', lang: 'mixed', text: 'Nataka something to do kesho afternoon with kids', expect: { window: 'tomorrow', dayParts: ['afternoon'], kinds: DO, filters: { kids: true } } },
  { id: 'XA-074', lang: 'mixed', text: 'Tuko wanne, dinner Westlands leo usiku under 2,000', expect: { window: 'tonight', kinds: PLACE, filters: { groupSize: 4, pricePerHeadMax: 2000 }, where: ['westlands'] } },
  { id: 'XA-075', lang: 'mixed', text: 'Museum ama gallery Jumapili mchana', expect: { window: 'day', date: SUN, dayParts: ['afternoon'], kinds: DO, categories: ['sights_and_culture'] } },
  { id: 'XA-076', lang: 'mixed', text: 'Free events wikendi hii Nairobi', expect: { window: 'weekend', kinds: EVENT, filters: { free: true } } },
  { id: 'XA-077', lang: 'mixed', text: 'Picnic na familia Jumamosi, nje', expect: { window: 'day', date: SAT, kinds: DO, filters: { setting: 'outdoor' }, categories: ['outdoors'] } },
  { id: 'XA-078', lang: 'mixed', text: 'Yoga kesho asubuhi Lavington', expect: { window: 'tomorrow', dayParts: ['morning'], kinds: DO, where: ['lavington'], categories: ['wellness'] } },
  { id: 'XA-079', lang: 'mixed', text: 'Date idea ya Ijumaa jioni, under 5k', expect: { window: 'day', date: FRI, dayParts: ['evening'], kinds: ALL, filters: { groupSize: 2, pricePerHeadMax: 5000 }, categories: ['date_idea'] } },
  { id: 'XA-080', lang: 'mixed', text: 'Leo kuna nini indoor? Mvua inanyesha', expect: { window: 'today', kinds: ALL, filters: { setting: 'indoor' } } },
];
