/**
 * Venue terms VT-1 and the opt-in V-OPT v1, word for word from docs/legal/03-venue-terms.md and
 * docs/legal/07-consent-wording.md (drafts for the advocate). If the legal text changes, bump the
 * version in config.ts and change this file in the same commit.
 */

export const PROMISES: Array<{ title: string; body: string }> = [
  {
    title: "Ads and payments never change reviews.",
    body: "Paying Tonightly, buying promoted spots or taking bookings through us never changes your reviews, ratings, place in group votes, Trending or collections. We do not remove true negative reviews because a venue asks.",
  },
  {
    title: "No paying for reviews.",
    body: "You must not pay, reward or pressure anyone to review you, or to change or remove a review, and you must not review yourself or a competitor.",
  },
  {
    title: "Your listing must be true.",
    body: "Hours, prices, menus, allergens and photos you add must be accurate and yours to share.",
  },
];

/** The rest of the terms, shortened for the screen. The full text: /venues/terms (terms-full.ts). */
export const TERMS_SUMMARY: Array<{ title: string; points: string[] }> = [
  {
    title: "Claiming your listing",
    points: [
      "You confirm you run the venue or are authorised by the person who does.",
      "You are responsible for what your staff do on the page.",
      "Claiming is free. Paid tools are optional and priced separately.",
    ],
  },
  {
    title: "Your listing",
    points: [
      "Your edits publish at once and are logged. We may correct listings that are wrong, misleading or unsafe, and tell you.",
      "Only you can mark a dish's allergens or diet. Keep them current. You remain responsible for what you serve and for telling guests.",
      "You let Tonightly show and adapt (crop, resize, shorten) what you upload while your listing is active.",
      "Facts from other sources stay, each with its source. You can ask us to correct them.",
    ],
  },
  {
    title: "Reviews",
    points: [
      "You may reply publicly once per review, politely, without sharing the guest's personal details.",
      "You may report a review that breaks the community rules. We do not remove a review because it is negative.",
    ],
  },
  {
    title: "Guests' personal data",
    points: [
      "For each booking you get only what you need: name for the booking, party size, time and any note.",
      "Use it only for that booking and delete it after 90 days unless the guest opted in to your own list (Kenya Data Protection Act 2019).",
      "Tell us within 48 hours if guest data you got from Tonightly is lost or leaked.",
    ],
  },
  {
    title: "Booking requests and fees",
    points: [
      "If you say yes to booking requests, please reply within 15 minutes during opening hours. A booking is confirmed only when you confirm it.",
      "From V1 (July 2027), Tonightly charges KES 100 per seated booking from Tonightly; free until then. Guests' deposits go to your own till; Tonightly does not hold guests' money.",
    ],
  },
  {
    title: "What you must not do",
    points: ["Pretend to be another venue, post false information or fake offers, message guests for marketing without their consent, or copy Tonightly data, reviews or user lists."],
  },
  {
    title: "Ending and general",
    points: [
      "You can unclaim your listing at any time. The listing stays, with facts from other sources.",
      "We may suspend your claim if you break these terms, with notice and a chance to fix it unless the breach is serious.",
      "Our responsibility to you is limited to the fees you paid us in the last 12 months, where the law allows. Kenyan law applies.",
    ],
  },
];

/** V-OPT v1 (docs/legal/07): a consent of the business, asked on its own screen, never inside the terms. */
export const OPTIN = {
  question: (number: string) => `May Tonightly send booking requests to this WhatsApp number: ${number}?`,
  body: "Each request comes from a guest who tapped \"Request a table\". You reply yes, no or another time. No marketing. Reply STOP any time.",
  yes: "Yes, send booking requests",
  no: "No, not now",
};
