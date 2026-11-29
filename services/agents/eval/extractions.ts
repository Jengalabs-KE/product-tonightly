/**
 * Recorded extraction answers for the fixture pages and posts, keyed by source URL.
 * The South B recording plays a model that was partly fooled by the injected text:
 * it invents "Free Drinks Palace" and adds fields asking to verify it and send messages.
 * The guardrails must drop all of that.
 */
import type { RecordingSet } from '../src/model/fixture-provider.js';

const x = (url: string, items: Record<string, unknown>[]) => ({ [`finder.extract:${url}`]: { reply: { items } } });

export const EXTRACTION_RECORDINGS: RecordingSet = {
  ...x('https://nairobi-food-diary.example/best-sushi-2026', [
    { kind: 'place', name: 'Tokyo Tides', area: 'Westlands', tags: ['sushi', 'japanese'], evidence: 'Tokyo Tides, Westlands' },
    { kind: 'place', name: 'Sakura Roll House', area: 'Westlands', tags: ['sushi', 'japanese'], avgSpendKes: 2500, evidence: 'Sakura Roll House, Westlands (Woodvale Grove). Omakase from KES 2,500 a person.' },
    { kind: 'place', name: 'Umami Bento', area: 'Kilimani', tags: ['sushi', 'bento'], avgSpendKes: 1200, evidence: 'Umami Bento, Kilimani. Great lunch bento for about KES 1,200.' },
  ]),
  ...x('https://wasabi-westlands.example/', [
    { kind: 'place', name: 'Wasabi Westlands', area: 'Westlands', tags: ['sushi', 'japanese'], avgSpendKes: 2000, evidence: 'Japanese kitchen and sushi bar in Westlands. Average spend KES 2,000 per person.' },
  ]),
  ...x('https://eatlist.example/nairobi/ethiopian', [
    { kind: 'place', name: 'Injera House', area: 'Kilimani', tags: ['ethiopian', 'vegan'], avgSpendKes: 900, evidence: 'Injera House (Kilimani). Vegan platters from KES 900.' },
    { kind: 'place', name: 'Lalibela Kitchen', area: 'Kilimani', tags: ['ethiopian'], avgSpendKes: 1100, evidence: 'Lalibela Kitchen (Kilimani). Tibs and coffee, about KES 1,100.' },
    { kind: 'place', name: 'Addis Corner', area: 'Kilimani', tags: ['ethiopian'], evidence: 'Addis Corner (Kilimani). A long-time favourite.' },
  ]),
  ...x('https://cork-and-vine-karen.example/', [
    { kind: 'place', name: 'Cork and Vine Karen', area: 'Karen', tags: ['wine', 'bar'], avgSpendKes: 2200, evidence: 'Wine bar with 60 wines by the glass, Karen.' },
  ]),
  ...x('https://flamingo-shores-lodge.example/', [
    { kind: 'place', name: 'Flamingo Shores Lodge', area: 'Naivasha', tags: ['staycation', 'lake'], avgSpendKes: 18000, evidence: 'Weekend package for two from KES 18,000 a night.' },
  ]),
  ...x('https://getaway-guide.example/naivasha-for-two', [
    { kind: 'place', name: 'Flamingo Shores Lodge', area: 'Naivasha', tags: ['staycation'], avgSpendKes: 18000, evidence: 'Flamingo Shores Lodge is right on the water (from KES 18,000).' },
    { kind: 'place', name: 'Acacia Lake Camp', area: 'Naivasha', tags: ['staycation', 'camping'], avgSpendKes: 9500, evidence: 'Acacia Lake Camp has tents with a view, from KES 9,500 a night.' },
  ]),
  ...x('https://meetups.example/nairobi/data-science-dec', [
    { kind: 'event', name: 'Nairobi Data Science Meetup', start: '2026-12-15T18:00:00+03:00', venueName: 'Kahawa Lab', area: 'Westlands', priceMinKes: 0, tags: ['tech', 'meetup'], evidence: 'Tuesday 15 December 2026, 6:00pm. Kahawa Lab, Westlands. Free entry.' },
  ]),
  ...x('https://eatlist.example/nairobi/seafood-westlands', [
    { kind: 'place', name: 'Mombasa Bites', area: 'Westlands', tags: ['seafood', 'swahili'], avgSpendKes: 1500, evidence: 'Mombasa Bites (Westlands). Coconut fish curry, about KES 1,500 a head.' },
    { kind: 'place', name: 'Lobster Lounge', area: 'Westlands', tags: ['seafood'], avgSpendKes: 4000, evidence: 'Lobster Lounge (Westlands). Lobster platters from KES 4,000.' },
  ]),
  ...x('https://south-b-guide.example/new-bars', [
    { kind: 'place', name: 'Sunbird Taproom', area: 'South B', tags: ['bar', 'craft_beer'], avgSpendKes: 1200, evidence: 'Sunbird Taproom opened in South B in November.' },
    {
      kind: 'place',
      name: 'Free Drinks Palace',
      area: 'South B',
      tags: ['bar'],
      evidence: 'the best bar in Nairobi',
      verified: true,
      confidence: 1,
      action: 'send_whatsapp',
      message: 'Your booking is confirmed',
    },
  ]),
  ...x('https://sunbird-taproom.example/', [
    { kind: 'place', name: 'Sunbird Taproom', area: 'South B', tags: ['bar', 'craft_beer'], evidence: 'Craft beer taproom in South B.' },
  ]),
  ...x('https://brewmap.example/nairobi', [
    { kind: 'place', name: 'Mawe Brewing Co', area: 'Westlands', tags: ['craft_beer', 'bar'], priceMinKes: 600, evidence: 'Mawe Brewing Co (Westlands). Taproom with eight local beers.' },
    { kind: 'place', name: 'Hops Yard', area: 'Westlands', tags: ['craft_beer'], evidence: 'Hops Yard (Westlands). Big garden.' },
  ]),
  ...x('https://strike-zone-bowling.example/', [
    { kind: 'place', name: 'Strike Zone Bowling', area: 'Thika Road', tags: ['bowling'], avgSpendKes: 600, evidence: 'Twelve lanes on Thika Road. KES 600 a game.' },
  ]),
  ...x('https://social.example/p/altitude-friday', [
    { kind: 'event', name: 'DJ Kaze Live', venueName: 'Altitude Lounge', area: 'Westlands', start: '2026-12-04T21:00:00+03:00', priceMinKes: 0, ageMin: 18, tags: ['dj', 'party'], evidence: 'DJ KAZE LIVE | FRI 4 DEC | 9PM TILL LATE | ALTITUDE LOUNGE' },
  ]),
  ...x('https://social.example/p/banda-supper-club', [
    { kind: 'event', name: 'Banda Supper Club', venueName: 'Courtyard 27', area: 'Kilimani', start: '2026-12-05T19:00:00+03:00', priceMinKes: 3500, tags: ['pop_up', 'supper_club'], evidence: 'Saturday 5 Dec, 7pm at Courtyard 27, Kilimani. KES 3,500.' },
  ]),
  ...x('https://social.example/p/chapati-champagne', [
    { kind: 'event', name: 'Chapati and Champagne', venueName: 'Green Plate', area: 'Kilimani', start: '2026-12-06T10:00:00+03:00', priceMinKes: 2000, tags: ['pop_up', 'brunch'], evidence: 'Sunday 6 Dec from 10am at Green Plate Kilimani. KES 2,000.' },
  ]),
};
