/**
 * Made-up Nairobi venues for tests and the evaluation set.
 * Every name is invented; any match to a real business is an accident.
 * No phone numbers: venues are reached through an opaque `venueRef`.
 */
import type { BookingMethod, Category, Diet, OpeningHours, Place, TrustLabel } from '../types.js';
import { areaByName } from './areas.js';

const ALL_DAYS = [0, 1, 2, 3, 4, 5, 6];
export const H = {
  allDay: [{ days: ALL_DAYS, open: '11:00', close: '23:00' }] as OpeningHours[],
  bar: [{ days: ALL_DAYS, open: '16:00', close: '02:00' }] as OpeningHours[],
  club: [{ days: [4, 5, 6], open: '18:00', close: '04:00' }] as OpeningHours[],
  coffee: [{ days: ALL_DAYS, open: '07:00', close: '18:00' }] as OpeningHours[],
  brunch: [{ days: ALL_DAYS, open: '08:00', close: '17:00' }] as OpeningHours[],
  lunch: [{ days: [1, 2, 3, 4, 5, 6], open: '07:00', close: '17:00' }] as OpeningHours[],
  dinner: [{ days: ALL_DAYS, open: '17:00', close: '23:30' }] as OpeningHours[],
  hotel: [{ days: ALL_DAYS, open: '06:00', close: '23:59' }] as OpeningHours[],
  events: [{ days: ALL_DAYS, open: '10:00', close: '02:00' }] as OpeningHours[],
};

interface Opts {
  diet?: Diet[];
  allergenNotes?: string[];
  alcoholFocus?: boolean;
  avgSpendKes?: number;
  ageMin?: number;
  capacity?: number;
  hours?: OpeningHours[];
  booking?: BookingMethod;
  rating?: number;
  trust?: TrustLabel;
  confidence?: number;
  checkedAt?: string;
}

function slug(s: string): string {
  return s.toLowerCase().replace(/&/g, 'and').replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
}

function p(id: string, name: string, area: string, category: Category, tags: string[], o: Opts = {}): Place {
  const a = areaByName(area);
  const checkedAt = o.checkedAt ?? '2026-11-28T08:00:00Z';
  return {
    id,
    name,
    city: 'Nairobi',
    area,
    category,
    tags,
    diet: o.diet ?? [],
    allergenNotes: o.allergenNotes,
    alcoholFocus: o.alcoholFocus ?? false,
    avgSpendKes: o.avgSpendKes,
    ageMin: o.ageMin,
    capacity: o.capacity,
    hours: o.hours ?? H.allDay,
    booking: o.booking ?? { kind: 'whatsapp', venueRef: `venue:${id}`, optedIn: true },
    rating: o.rating ?? 4.2,
    trust: o.trust ?? 'verified',
    confidence: o.confidence ?? 0.9,
    checkedAt,
    sources: [{ url: `https://${slug(name)}.example/`, label: 'Venue page', seenAt: checkedAt }],
    location: a ? { lat: a.lat, lng: a.lng } : undefined,
  };
}

export const PLACES: Place[] = [
  // Food: biryani, Parklands
  p('pl_001', 'Spice Route Kitchen', 'Parklands', 'food', ['biryani', 'indian', 'curry', 'dinner'], { diet: ['halal', 'vegetarian'], avgSpendKes: 1200, rating: 4.5 }),
  p('pl_002', 'Diamond Biryani House', 'Parklands', 'food', ['biryani', 'indian'], { diet: ['halal'], avgSpendKes: 900, allergenNotes: ['nut-heavy menu'], rating: 4.6 }),
  p('pl_003', 'Highridge Tiffin Room', 'Parklands', 'food', ['biryani', 'indian', 'vegetarian'], { diet: ['vegetarian', 'vegan'], avgSpendKes: 700, rating: 4.3 }),
  p('pl_004', 'Biryani Junction', 'Parklands', 'food', ['biryani', 'swahili'], { diet: ['halal'], avgSpendKes: 800, rating: 4.1 }),

  // Food: brunch
  p('pl_005', 'Jacaranda Terrace', 'Kilimani', 'food', ['brunch', 'breakfast', 'garden', 'jazz'], { diet: ['vegetarian'], avgSpendKes: 1800, hours: H.brunch, rating: 4.4 }),
  p('pl_006', 'Mvule Garden Cafe', 'Lavington', 'food', ['brunch', 'coffee', 'garden', 'kids'], { diet: ['vegetarian'], avgSpendKes: 1500, hours: H.brunch }),
  p('pl_007', 'Sunday Social', 'Westlands', 'food', ['brunch', 'cocktails'], { avgSpendKes: 2500, hours: H.brunch }),

  // Food: nyama choma, Karen and Langata
  p('pl_008', 'Mtaa Grill House', 'Langata', 'food', ['nyama_choma', 'grill'], { avgSpendKes: 1400, hours: H.allDay }),
  p('pl_009', 'Savanna Smoke', 'Karen', 'food', ['nyama_choma', 'grill', 'garden'], { avgSpendKes: 2000, rating: 4.5 }),
  p('pl_010', 'Kiboko Choma Garden', 'Karen', 'food', ['nyama_choma', 'live_music', 'bar'], { avgSpendKes: 1600, alcoholFocus: true, ageMin: 18 }),
  p('pl_011', 'Ngong Hills Choma', 'Karen', 'food', ['nyama_choma', 'grill', 'family'], { avgSpendKes: 1300, diet: ['halal'] }),

  // Food: vegetarian and vegan
  p('pl_012', 'Lavington Leaf Cafe', 'Lavington', 'food', ['vegan', 'vegetarian', 'coffee', 'open_mic'], { diet: ['vegan', 'vegetarian', 'gluten_free'], avgSpendKes: 1100, hours: H.allDay }),
  p('pl_013', 'Green Plate', 'Kilimani', 'food', ['vegetarian', 'healthy', 'brunch'], { diet: ['vegetarian', 'vegan'], avgSpendKes: 900, hours: H.brunch }),

  // Food: one-of-a-kind in the database (forces live search)
  p('pl_014', 'Tokyo Tides', 'Westlands', 'food', ['sushi', 'japanese'], { avgSpendKes: 3000, hours: H.dinner }),
  p('pl_015', 'Addis Corner', 'Kilimani', 'food', ['ethiopian'], { diet: ['vegan', 'vegetarian'], avgSpendKes: 1000 }),

  // Food: pizza, Kileleshwa
  p('pl_016', 'Forno Kileleshwa', 'Kileleshwa', 'food', ['pizza', 'italian'], { avgSpendKes: 1300 }),
  p('pl_017', 'Slice and Stone', 'Kileleshwa', 'food', ['pizza'], { avgSpendKes: 1100 }),
  p('pl_018', 'Lupo Pizza Bar', 'Kilimani', 'food', ['pizza', 'cocktails'], { avgSpendKes: 1600 }),

  // Food: work-friendly coffee
  p('pl_019', 'Daily Grind', 'Westlands', 'food', ['coffee', 'wifi', 'work_friendly'], { avgSpendKes: 800, hours: H.coffee }),
  p('pl_020', 'Kahawa Lab', 'Westlands', 'food', ['coffee', 'wifi', 'work_friendly', 'meetup_space'], { avgSpendKes: 600, hours: H.coffee }),
  p('pl_021', 'Bean and Book', 'Parklands', 'food', ['coffee', 'wifi', 'work_friendly', 'books', 'open_mic'], { avgSpendKes: 700, hours: [{ days: ALL_DAYS, open: '07:00', close: '22:00' }] }),

  // Food: romantic, Karen
  p('pl_022', 'Karen Manor Candlelight', 'Karen', 'food', ['romantic', 'fine_dining', 'garden'], { avgSpendKes: 4500, hours: H.dinner, rating: 4.7 }),
  p('pl_023', 'Ember and Oak', 'Karen', 'food', ['romantic', 'steak', 'wine', 'jazz'], { avgSpendKes: 3800, hours: H.dinner }),
  p('pl_024', 'The Glasshouse Karen', 'Karen', 'food', ['romantic', 'fine_dining'], { avgSpendKes: 4200, hours: H.dinner }),

  // Food: cheap lunch, CBD
  p('pl_025', 'Tao Lunch Hub', 'CBD', 'food', ['lunch', 'local', 'cheap_eats'], { avgSpendKes: 350, diet: ['halal'], hours: H.lunch, booking: { kind: 'whatsapp', venueRef: 'venue:pl_025', optedIn: false } }),
  p('pl_026', 'Kibanda Bora', 'CBD', 'food', ['lunch', 'local', 'cheap_eats'], { avgSpendKes: 300, hours: H.lunch, booking: { kind: 'walk_in' } }),
  p('pl_027', 'Uji and Chapati Corner', 'CBD', 'food', ['lunch', 'local', 'breakfast', 'cheap_eats'], { avgSpendKes: 250, hours: H.lunch, booking: { kind: 'walk_in' } }),
  p('pl_028', 'City Grill Express', 'CBD', 'food', ['lunch', 'grill'], { avgSpendKes: 950, hours: H.lunch }),

  // Food: seafood, Westlands
  p('pl_029', 'Coral Coast Kitchen', 'Westlands', 'food', ['seafood', 'swahili', 'dinner'], { avgSpendKes: 1800, diet: ['halal'], hours: H.dinner }),
  p('pl_030', 'Pearl Oyster Bar', 'Westlands', 'food', ['seafood', 'wine'], { avgSpendKes: 3500, hours: H.dinner }),

  // Food: halal dinner, Westlands
  p('pl_031', 'Zaatar Grill', 'Westlands', 'food', ['middle_eastern', 'grill', 'dinner'], { diet: ['halal'], avgSpendKes: 1600, hours: H.dinner }),
  p('pl_032', 'Saffron House', 'Westlands', 'food', ['indian', 'dinner'], { diet: ['halal', 'vegetarian'], avgSpendKes: 1700, hours: H.dinner }),
  p('pl_033', 'Smokehouse 44', 'Westlands', 'food', ['bbq', 'dinner'], { avgSpendKes: 2200, hours: H.dinner }),

  // Drinks: rooftops, Westlands and Parklands
  p('pl_034', 'Skyline 14', 'Westlands', 'drinks', ['rooftop', 'cocktails', 'views', 'afrobeats'], { alcoholFocus: true, avgSpendKes: 2200, ageMin: 18, hours: H.bar, rating: 4.4 }),
  p('pl_035', 'Altitude Lounge', 'Westlands', 'drinks', ['rooftop', 'cocktails', 'dj', 'afrobeats'], { alcoholFocus: true, avgSpendKes: 2500, ageMin: 18, hours: H.bar }),
  p('pl_036', 'Cloud Nine Terrace', 'Parklands', 'drinks', ['rooftop', 'cocktails'], { alcoholFocus: true, avgSpendKes: 1800, ageMin: 18, hours: H.bar }),

  // Nightlife and drinks: Kilimani
  p('pl_037', 'Baobab and Brass', 'Kilimani', 'nightlife', ['live_music', 'afrobeats', 'dj', 'comedy'], { alcoholFocus: true, avgSpendKes: 1500, ageMin: 18, capacity: 200, hours: H.bar }),
  p('pl_038', 'Happy Pint Kilimani', 'Kilimani', 'drinks', ['happy_hour', 'sports', 'screening', 'open_mic'], { alcoholFocus: true, avgSpendKes: 1200, hours: H.bar }),
  p('pl_039', 'Lime and Tonic', 'Kilimani', 'drinks', ['happy_hour', 'cocktails'], { alcoholFocus: true, avgSpendKes: 1500, hours: H.bar }),
  p('pl_040', 'Sundowner Deck', 'Kilimani', 'drinks', ['happy_hour', 'rooftop'], { alcoholFocus: true, avgSpendKes: 1400, hours: H.bar }),

  // Nightlife: karaoke
  p('pl_041', 'Mic Drop Karaoke', 'Westlands', 'nightlife', ['karaoke'], { alcoholFocus: true, avgSpendKes: 1200, hours: [{ days: [4, 5, 6], open: '18:00', close: '02:00' }] }),
  p('pl_042', 'Sing Along Lounge', 'Kilimani', 'nightlife', ['karaoke', 'comedy'], { alcoholFocus: true, avgSpendKes: 1000, hours: H.bar }),
  p('pl_043', 'Echo Box', 'Ngong Road', 'nightlife', ['karaoke'], { alcoholFocus: true, avgSpendKes: 900, hours: H.bar }),

  // Drinks: sports
  p('pl_044', 'Kick-off Sports Bar', 'Westlands', 'drinks', ['sports', 'screening', 'rugby'], { alcoholFocus: true, avgSpendKes: 1300, hours: [{ days: ALL_DAYS, open: '11:00', close: '01:00' }] }),
  p('pl_045', 'Touchline Pub', 'Kileleshwa', 'drinks', ['sports', 'screening'], { alcoholFocus: true, avgSpendKes: 1000, hours: [{ days: ALL_DAYS, open: '11:00', close: '01:00' }] }),

  // Drinks: wine, Karen (only one, forces live search)
  p('pl_046', 'Grape Escape Wine Bar', 'Karen', 'drinks', ['wine'], { alcoholFocus: true, avgSpendKes: 2500, hours: H.bar }),

  // Drinks: craft beer (only one)
  p('pl_047', 'Hops Yard', 'Westlands', 'drinks', ['craft_beer'], { alcoholFocus: true, avgSpendKes: 1400, hours: H.bar }),

  // Nightlife: jazz and salsa
  p('pl_048', 'Velvet Jazz Room', 'Westlands', 'nightlife', ['jazz', 'live_music'], { alcoholFocus: true, avgSpendKes: 2000, hours: H.bar }),
  p('pl_049', 'Casa Salsa', 'Westlands', 'nightlife', ['salsa', 'dance'], { alcoholFocus: true, avgSpendKes: 1200, hours: H.club }),

  // Hospitality: partner hotels
  p('pl_050', 'Acacia Grand Hotel', 'Upper Hill', 'hospitality', ['hotel_brunch', 'brunch', 'pool', 'day_pass', 'networking'], { avgSpendKes: 4000, hours: H.hotel, booking: { kind: 'partner', partner: 'demo-reservations', venueRef: 'partner:acacia' } }),
  p('pl_051', 'Riverside Palm Hotel', 'Westlands', 'hospitality', ['hotel_brunch', 'pool', 'day_pass'], { avgSpendKes: 3500, hours: H.hotel, booking: { kind: 'partner', partner: 'demo-reservations', venueRef: 'partner:riverside' } }),
  p('pl_052', 'Gigiri Garden Hotel', 'Gigiri', 'hospitality', ['hotel_brunch', 'day_pass', 'pool', 'spa'], { avgSpendKes: 3800, hours: H.hotel }),

  // Getaways (only one, forces live search)
  p('pl_053', 'Lakeview Cottage', 'Naivasha', 'getaways', ['staycation', 'lake'], { avgSpendKes: 12000, hours: H.hotel, booking: { kind: 'phone', venueRef: 'venue:pl_053' } }),

  // Party and private-hire venues
  p('pl_054', 'Loft 9 Events Space', 'Westlands', 'events', ['private_hire', 'party_venue', 'dj', 'meetup_space'], { capacity: 60, avgSpendKes: 2500, hours: H.events }),
  p('pl_055', 'Courtyard 27', 'Kilimani', 'events', ['private_hire', 'party_venue', 'dj', 'garden'], { capacity: 40, avgSpendKes: 2000, hours: H.events }),
  p('pl_056', 'The Den Karen', 'Karen', 'events', ['private_hire', 'party_venue', 'dj'], { capacity: 30, avgSpendKes: 3000, hours: H.events }),
  p('pl_057', 'Small Room Bistro', 'Kilimani', 'food', ['private_hire', 'party_venue'], { capacity: 12, avgSpendKes: 2200, hours: H.dinner }),

  // Low-confidence record (never counts as "good" on its own)
  p('pl_058', 'Night Owl Bar', 'South B', 'drinks', ['bar'], { alcoholFocus: true, trust: 'unconfirmed', confidence: 0.45, hours: H.bar, checkedAt: '2026-08-01T08:00:00Z' }),
];
