// Empty and error copy from brand/BRAND.md (voice and tone). ui-native keeps its own copy: the phone queues votes, the web does not.
// The web's offline words show only when no plan has loaded, so they say nothing about a vote.
// Errors: own it, say what happens next, one action. No jokes on errors, money or safety.

export const EMPTY_COPY = {
  "no-plans": { title: "Nothing on tonight. Yet.", body: "Start a plan and pitch a spot to your crew.", action: "Start a plan" },
  "quiet-feed": { title: "Your feed is quiet.", body: "Add friends to see where they've been.", action: "Find friends" },
  "no-results": { title: "Nothing matches all of that.", body: "Try dropping one filter.", action: "Clear filters" },
  "blank-huddle": { title: "Blank slate.", body: "Pitch the first spot.", action: "Pitch a spot" },
} as const;

export const ERROR_COPY = {
  network: { title: "You're offline", body: "We can't reach the internet. Try again.", actions: ["Try again"] },
  "booking-failed": { title: "No table yet", body: "The venue didn't confirm the table. You haven't been charged. Try another time or let Tilly find a new spot.", actions: ["Try 8:45pm", "Find another"] },
  "payment-declined": { title: "Card declined", body: "Your card was declined, so nothing was booked. Check the card or use M-Pesa.", actions: ["Use M-Pesa"] },
  // A page that did not load: what happened, then what is safe. A page that knows its own name passes `title`.
  broke: { title: "We couldn't load this page", body: "That didn't work on our side. Your votes and plans are safe.", actions: ["Try again"] },
} as const;

export type EmptyKind = keyof typeof EMPTY_COPY;
export type ErrorKind = keyof typeof ERROR_COPY;
