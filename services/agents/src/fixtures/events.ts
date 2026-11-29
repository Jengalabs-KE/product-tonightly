/**
 * Made-up Nairobi events around the evaluation date (Thursday 3 Dec 2026).
 * Ticket links use the reserved `.example` domain.
 */
import type { Category, EventStatus, TonightEvent, TrustLabel } from '../types.js';

interface Opts {
  venueId?: string;
  end?: string;
  priceMinKes?: number;
  ageMin?: number;
  status?: EventStatus;
  trust?: TrustLabel;
  confidence?: number;
  checkedAt?: string;
  noTicketLink?: boolean;
}

function e(
  id: string,
  title: string,
  venueName: string,
  area: string,
  start: string,
  category: Category,
  tags: string[],
  o: Opts = {},
): TonightEvent {
  const s = title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
  const checkedAt = o.checkedAt ?? '2026-12-03T06:00:00Z';
  return {
    id,
    title,
    city: 'Nairobi',
    category,
    tags,
    venueId: o.venueId,
    venueName,
    area,
    start,
    end: o.end,
    priceMinKes: o.priceMinKes,
    ticketUrl: o.noTicketLink ? undefined : `https://tickets.example/e/${s}`,
    ageMin: o.ageMin,
    status: o.status ?? 'scheduled',
    trust: o.trust ?? 'verified',
    confidence: o.confidence ?? 0.9,
    checkedAt,
    sources: [{ url: `https://tickets.example/e/${s}`, label: 'Ticket page', seenAt: checkedAt }],
  };
}

const SAT = '2026-12-05';
const FRI = '2026-12-04';
const SUN = '2026-12-06';
const THU = '2026-12-03';

export const EVENTS: TonightEvent[] = [
  // Afrobeats, Saturday
  e('ev_001', 'Afro Saturdays', 'Baobab and Brass', 'Kilimani', `${SAT}T20:00:00+03:00`, 'nightlife', ['afrobeats', 'dj', 'party'], { venueId: 'pl_037', priceMinKes: 1000, ageMin: 18 }),
  e('ev_002', 'Amapiano vs Afrobeats', 'Altitude Lounge', 'Westlands', `${SAT}T21:00:00+03:00`, 'nightlife', ['afrobeats', 'amapiano', 'dj', 'party'], { venueId: 'pl_035', priceMinKes: 1500, ageMin: 18 }),
  e('ev_003', 'Lagos to Nairobi Night', 'Skyline 14', 'Westlands', `${SAT}T21:00:00+03:00`, 'nightlife', ['afrobeats', 'party'], { venueId: 'pl_034', priceMinKes: 1200, ageMin: 18 }),
  e('ev_004', 'Afrobeats Premium Gala', 'Riverside Palm Hotel', 'Westlands', `${SAT}T20:00:00+03:00`, 'nightlife', ['afrobeats', 'party'], { venueId: 'pl_051', priceMinKes: 2500, ageMin: 18 }),
  e('ev_005', 'Afro Dance Jam (all ages)', 'Courtyard 27', 'Kilimani', `${SAT}T14:00:00+03:00`, 'events', ['afrobeats', 'dance', 'party', 'family'], { venueId: 'pl_055', priceMinKes: 500 }),
  e('ev_006', 'Saturday Skate and Beats', 'Mvule Garden Cafe', 'Lavington', `${SAT}T13:00:00+03:00`, 'family', ['party', 'dj', 'family'], { venueId: 'pl_006', priceMinKes: 300 }),
  e('ev_030', 'Afro Fusion Live', 'Baobab and Brass', 'Kilimani', `${SAT}T22:00:00+03:00`, 'nightlife', ['afrobeats', 'party', 'live_music'], { venueId: 'pl_037', priceMinKes: 1200, ageMin: 18, status: 'sold_out' }),

  // Jazz, this weekend
  e('ev_008', 'Friday Jazz Sessions', 'Velvet Jazz Room', 'Westlands', `${FRI}T20:00:00+03:00`, 'nightlife', ['jazz', 'live_music'], { venueId: 'pl_048', priceMinKes: 1500 }),
  e('ev_009', 'Sunday Jazz Brunch', 'Jacaranda Terrace', 'Kilimani', `${SUN}T11:00:00+03:00`, 'food', ['jazz', 'brunch', 'live_music'], { venueId: 'pl_005', priceMinKes: 2000 }),
  e('ev_010', 'Saturday Night Jazz Quartet', 'Ember and Oak', 'Karen', `${SAT}T19:30:00+03:00`, 'nightlife', ['jazz', 'live_music'], { venueId: 'pl_023', priceMinKes: 2500 }),
  e('ev_031', 'Jazz at Dusk', 'Velvet Jazz Room', 'Westlands', `${SAT}T18:00:00+03:00`, 'nightlife', ['jazz', 'live_music'], { venueId: 'pl_048', priceMinKes: 1000, status: 'cancelled' }),

  // Comedy, this weekend
  e('ev_011', 'Laugh Factory Friday', 'Baobab and Brass', 'Kilimani', `${FRI}T19:00:00+03:00`, 'nightlife', ['comedy'], { venueId: 'pl_037', priceMinKes: 1000, ageMin: 18 }),
  e('ev_012', 'Stand-up Saturday', 'Courtyard 27', 'Kilimani', `${SAT}T19:00:00+03:00`, 'events', ['comedy'], { venueId: 'pl_055', priceMinKes: 800 }),
  e('ev_013', 'Vichekesho Sunday (Swahili comedy)', 'Sing Along Lounge', 'Kilimani', `${SUN}T18:00:00+03:00`, 'events', ['comedy', 'swahili'], { venueId: 'pl_042', priceMinKes: 500 }),

  // Tech meetups, December (two only: live search adds more)
  e('ev_014', 'Nairobi JS Meetup', 'Kahawa Lab', 'Westlands', '2026-12-08T18:00:00+03:00', 'business', ['tech', 'meetup'], { venueId: 'pl_020', priceMinKes: 0 }),
  e('ev_015', 'Product Builders Night', 'Loft 9 Events Space', 'Westlands', '2026-12-10T18:30:00+03:00', 'business', ['tech', 'meetup', 'networking'], { venueId: 'pl_054', priceMinKes: 0 }),

  // Open mic, tonight (Thursday)
  e('ev_016', 'Thursday Open Mic', 'Bean and Book', 'Parklands', `${THU}T19:00:00+03:00`, 'culture', ['open_mic', 'poetry', 'live_music'], { venueId: 'pl_021', priceMinKes: 0 }),
  e('ev_017', 'Poetry and Open Mic', 'Lavington Leaf Cafe', 'Lavington', `${THU}T19:30:00+03:00`, 'culture', ['open_mic', 'poetry'], { venueId: 'pl_012', priceMinKes: 300 }),
  e('ev_018', 'Acoustic Open Mic', 'Happy Pint Kilimani', 'Kilimani', `${THU}T20:00:00+03:00`, 'nightlife', ['open_mic', 'live_music'], { venueId: 'pl_038', priceMinKes: 0 }),

  // Rugby screenings, Saturday
  e('ev_019', 'Rugby Sevens Live Screening', 'Kick-off Sports Bar', 'Westlands', `${SAT}T14:00:00+03:00`, 'events', ['rugby', 'screening', 'sports'], { venueId: 'pl_044', priceMinKes: 0, noTicketLink: true }),
  e('ev_020', 'Sevens Saturday on the Big Screen', 'Touchline Pub', 'Kileleshwa', `${SAT}T14:00:00+03:00`, 'events', ['rugby', 'screening', 'sports'], { venueId: 'pl_045', priceMinKes: 0, noTicketLink: true }),
  e('ev_021', 'Rugby and Wings', 'Happy Pint Kilimani', 'Kilimani', `${SAT}T14:00:00+03:00`, 'events', ['rugby', 'screening', 'sports'], { venueId: 'pl_038', priceMinKes: 500, noTicketLink: true }),

  // Networking, next week
  e('ev_022', 'Founders and Funders Breakfast', 'Acacia Grand Hotel', 'Upper Hill', '2026-12-07T07:30:00+03:00', 'business', ['networking', 'startups'], { venueId: 'pl_050', priceMinKes: 2500 }),
  e('ev_023', 'Women in Tech Mixer', 'Loft 9 Events Space', 'Westlands', '2026-12-09T18:00:00+03:00', 'business', ['networking', 'women_in_tech'], { venueId: 'pl_054', priceMinKes: 0 }),
  e('ev_024', 'Young Professionals Networking', 'Altitude Lounge', 'Westlands', '2026-12-11T18:30:00+03:00', 'business', ['networking'], { venueId: 'pl_035', priceMinKes: 1000 }),

  // Salsa, Friday only (the Thursday-in-Karen request finds nothing)
  e('ev_025', 'Salsa Friday', 'Casa Salsa', 'Westlands', `${FRI}T20:00:00+03:00`, 'nightlife', ['salsa', 'dance'], { venueId: 'pl_049', priceMinKes: 800 }),

  // Conferences, December
  e('ev_026', 'Nairobi Fintech Expo', 'Riverside Convention Hall', 'Upper Hill', '2026-12-15T09:00:00+03:00', 'business', ['expo', 'conference', 'fintech'], { priceMinKes: 5000, end: '2026-12-16T17:00:00+03:00' }),
  e('ev_027', 'East Africa AgriTech Summit', 'Riverside Convention Hall', 'Upper Hill', '2026-12-17T09:00:00+03:00', 'business', ['conference', 'summit', 'agritech'], { priceMinKes: 3500 }),
  e('ev_028', 'Retail and Hospitality Expo', 'Acacia Grand Hotel', 'Upper Hill', '2026-12-12T10:00:00+03:00', 'business', ['expo', 'conference', 'retail'], { venueId: 'pl_050', priceMinKes: 1000 }),

  // Family, Sunday
  e('ev_029', 'Family Fun Day', 'Gigiri Garden Hotel', 'Gigiri', `${SUN}T10:00:00+03:00`, 'family', ['family', 'kids', 'outdoor'], { venueId: 'pl_052', priceMinKes: 1000 }),
];
