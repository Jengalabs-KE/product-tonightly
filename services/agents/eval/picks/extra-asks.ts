/**
 * PF29: 25 more made-up asks, outside the 50, to check that the word rules work beyond the set
 * they were fixed against. Written, with their rubrics, before any rule was changed, and run on the
 * old rules first. Same catalogue, same judge (asks.ts). X01 to X05 are English traps: asks whose
 * words look like the new rules' cues.
 */
import { FRI_EVE, SAT_AM, WED_NOON, type Ask } from './asks.js';

const WEST = ['Westlands', 'Parklands', 'Lavington', 'Gigiri', 'Kileleshwa'];
const KILI = ['Kilimani', 'Lavington', 'Kileleshwa', 'Upper Hill', 'Ngong Road'];
const TOWN = ['CBD', 'Upper Hill', 'Parklands'];
const KAREN = ['Karen', 'Langata', 'Ngong Road'];
const GOING_OUT = ['food', 'drinks', 'nightlife', 'events', 'family', 'culture', 'wellness', 'getaways'];
const BARS = ['drinks', 'nightlife'];

export const EXTRA_ASKS: Ask[] = [
  { id: 'E01', lang: 'sheng', at: WED_NOON, text: 'nataka choma poa Kili, chini ya 1200', rubric: { says: 'Nyama choma near Kilimani at KSh 1,200 or less', tagsAny: ['nyama_choma'], areas: KILI, maxPrice: 1200 } },
  { id: 'E02', lang: 'sw', at: FRI_EVE, text: 'tunataka chakula cha bei nafuu Westlands', rubric: { says: 'Cheap food near Westlands (KSh 700 or less)', categories: ['food'], areas: WEST, maxPrice: 700 } },
  { id: 'E03', lang: 'sheng', at: WED_NOON, text: 'niko na 800 bob, naeza kula wapi tao?', rubric: { says: 'Food in town at KSh 800 or less', categories: ['food'], areas: TOWN, maxPrice: 800 } },
  { id: 'E04', lang: 'mixed', at: FRI_EVE, text: 'bajeti yetu ni 1500, dinner Kilimani', rubric: { says: 'Food near Kilimani at KSh 1,500 or less', categories: ['food'], areas: KILI, maxPrice: 1500 } },
  { id: 'E05', lang: 'sw', at: FRI_EVE, text: 'tunataka bar Kilimani lakini sio rooftop', rubric: { says: 'A bar near Kilimani, not a rooftop', categories: BARS, areas: KILI, tagsNot: ['rooftop'] } },
  { id: 'E06', lang: 'mixed', at: FRI_EVE, text: 'sitaki karaoke, tafuta sherehe usiku huu', rubric: { says: 'A party tonight, not karaoke', tagsAny: ['party', 'amapiano', 'afrobeats'], tagsNot: ['karaoke'] } },
  { id: 'E07', lang: 'mixed', at: FRI_EVE, text: 'chakula Parklands, sio indian', rubric: { says: 'Food near Parklands, not Indian', categories: ['food'], areas: ['Parklands', 'Westlands', 'CBD', 'Gigiri'], tagsNot: ['indian'] } },
  { id: 'E08', lang: 'sw', at: WED_NOON, text: 'wapi pazuri pa kunywa kahawa Westlands asubuhi', rubric: { says: 'Coffee near Westlands; not an office', tagsAny: ['coffee'], areas: WEST, categories: GOING_OUT } },
  { id: 'E09', lang: 'mixed', at: FRI_EVE, text: 'rooftop Westlands jioni', rubric: { says: 'A rooftop near Westlands', tagsAny: ['rooftop'], areas: WEST } },
  { id: 'E10', lang: 'sheng', at: FRI_EVE, text: 'form ni karaoke South B leo', rubric: { says: 'Karaoke in or near South B', tagsAny: ['karaoke'], areas: ['South B', 'Langata', 'CBD'] } },
  { id: 'E11', lang: 'sw', at: FRI_EVE, text: 'tunatafuta mahali pa watoto Karen Jumamosi', rubric: { says: 'For kids, in or near Karen', kids: true, areas: KAREN } },
  { id: 'E12', lang: 'sheng', at: FRI_EVE, text: 'naeza pata sinema wapi leo jioni', rubric: { says: 'A cinema', tagsAny: ['cinema'] } },
  { id: 'E13', lang: 'sw', at: WED_NOON, text: 'chakula cha mchana cha bei rahisi mjini', rubric: { says: 'Cheap lunch in town (KSh 700 or less)', categories: ['food'], areas: TOWN, maxPrice: 700 } },
  { id: 'E14', lang: 'mixed', at: FRI_EVE, text: 'live music Kilimani Ijumaa usiku', rubric: { says: 'Live music near Kilimani', tagsAny: ['live_music', 'jazz'], areas: KILI } },
  { id: 'E15', lang: 'sheng', at: FRI_EVE, text: 'tuko watano, tunataka kupiga sherehe wikendi', rubric: { says: 'A party this weekend', tagsAny: ['party', 'amapiano', 'afrobeats'] } },
  { id: 'E16', lang: 'sw', at: FRI_EVE, text: 'hatunywi pombe, tunataka chakula Kileleshwa kesho', rubric: { says: 'Food near Kileleshwa', categories: ['food'], areas: ['Kileleshwa', 'Kilimani', 'Lavington', 'Westlands'] } },
  { id: 'E17', lang: 'mixed', at: FRI_EVE, text: 'brunch poa Jumapili Lavington', rubric: { says: 'Brunch near Lavington', tagsAny: ['brunch', 'breakfast'], areas: ['Lavington', 'Kilimani', 'Kileleshwa', 'Westlands'] } },
  { id: 'E18', lang: 'sw', at: FRI_EVE, text: 'mahali pa kuona machweo', rubric: { says: 'A sundowner spot, rooftop or viewpoint', tagsAny: ['sundowner', 'rooftop', 'viewpoint'] } },
  { id: 'E19', lang: 'sheng', at: FRI_EVE, text: 'nyama choma ya bei ya chini South B', rubric: { says: 'Cheap nyama choma in or near South B (KSh 800 or less)', tagsAny: ['nyama_choma'], areas: ['South B', 'Langata', 'CBD'], maxPrice: 800 } },
  { id: 'E20', lang: 'mixed', at: SAT_AM, text: 'leo mchana tunataka bowling Ngong Road', rubric: { says: 'Bowling', tagsAny: ['bowling'] } },

  { id: 'X01', lang: 'en', at: FRI_EVE, text: 'why not rooftop drinks in Westlands tonight', rubric: { says: 'A rooftop near Westlands ("why not" asks for it)', tagsAny: ['rooftop'], areas: WEST } },
  { id: 'X02', lang: 'en', at: FRI_EVE, text: 'dinner in Westlands, no sushi please', rubric: { says: 'Food near Westlands, not sushi', categories: ['food'], areas: WEST, tagsNot: ['sushi'] } },
  { id: 'X03', lang: 'en', at: FRI_EVE, text: 'a bar in Westlands but not a rooftop', rubric: { says: 'A bar near Westlands, not a rooftop', categories: BARS, areas: WEST, tagsNot: ['rooftop'] } },
  { id: 'X04', lang: 'en', at: FRI_EVE, text: 'drinks after the party in Westlands', rubric: { says: 'Drinks near Westlands', categories: BARS, areas: WEST } },
  { id: 'X05', lang: 'en', at: WED_NOON, text: 'coffee in Westlands', rubric: { says: 'A cafe near Westlands; not an office', tagsAny: ['coffee'], areas: WEST, categories: GOING_OUT } },
];
