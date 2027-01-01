/**
 * Fixed copy for replies inside the 24-hour window (service messages). Every reply the
 * number sends comes from here or from the template catalogue: no free-form model text,
 * so the number cannot drift into acting as a general assistant.
 *
 * Messages to venues always say they come from an AI assistant (docs/product/07, rule 3).
 */
export const NOTICE_VERSIONS = {
  join: 'wa-join-v1',
  poster: 'wa-poster-v1',
  stop: 'wa-stop-v1',
  venueOptIn: 'venue-optin-v1',
  /** Not words anybody saw: why a yes ended when its number was forgotten. */
  accountDeleted: 'account-deleted-v1',
  silent: 'silent-12-months-v1',
  numberRemoved: 'number-removed-v1',
} as const;

const AI = "Tilly (Plansy's AI booking assistant)";

export const copy = {
  // People
  joined: (firstName: string | undefined, occasion: string, when: string) =>
    `${firstName ? `Hi ${firstName}, you're` : "You're"} in the ${occasion} plan, ${when}. ` +
    "We'll send plan updates and reminders here. Reply STOP any time to stop them.",
  waitingInLine: (occasion: string, position: number) =>
    `The ${occasion} plan has its most people going, so you're number ${position} in line for a seat. We'll tell you here if one comes free.`,
  alreadyIn: (occasion: string) => `You're already in the ${occasion} plan. Tap below to vote.`,
  /** JOIN once the plan is decided: where and when, and no vote to offer. */
  joinedDecided: (firstName: string | undefined, occasion: string, decided: string) =>
    `${firstName ? `Hi ${firstName}, you're` : "You're"} in the ${occasion} plan. ${decided} ` +
    "We'll send plan updates and reminders here. Reply STOP any time to stop them.",
  alreadyInDecided: (occasion: string, decided: string) => `You're already in the ${occasion} plan. ${decided}`,
  itsOn: (place: string | undefined, when: string | undefined) =>
    place ? `It's on at ${place}${when ? `, ${when}` : ''}.` : when ? `It's on ${when}.` : 'Open the plan in the app for the place and time.',
  unknownCode: 'That plan code didn\'t work. Check the link from your crew, or open the plan in the app.',
  planClosed: (occasion: string) => `The ${occasion} plan has ended, so it can't take new votes.`,
  notTakingNew: "This plan isn't taking new people. Ask the organiser.",
  planFull: 'That plan is full (40 people). Ask the organiser to start another one.',
  notInPlan: "You're not in that plan yet. Open the invite link from your crew to join.",
  voteMenu: (occasion: string, left: number) =>
    `Pick a spot to vote on for the ${occasion} plan.${left > 0 ? ` ${left} left to vote on.` : ''}`,
  votePrompt: (place: string, detail: string) => `${place}\n${detail}\n\nAre you in?`,
  voteSaved: (vote: 'in' | 'maybe' | 'pass', place: string, tally: { in: number; maybe: number; pass: number }) =>
    `Got it: ${vote === 'in' ? "you're in on" : vote === 'maybe' ? 'maybe on' : 'pass on'} ${place}. ` +
    `So far: ${tally.in} in, ${tally.maybe} maybe, ${tally.pass} pass.`,
  voteLocked: (place: string) => `Voting has closed. It's on at ${place}.`,
  voteCalledOff: (event: string, how: 'cancelled' | 'postponed') => `Voting has closed, but ${event} was ${how}. Check with the organiser.`,
  noPitches: 'Nobody has pitched a spot yet. Pitch the first one in the app.',
  cantMakeIt: (occasion: string) => `No worries, you're out of the ${occasion} plan. Tap below if that changes.`,
  backIn: (occasion: string) => `Welcome back. You're in the ${occasion} plan again.`,
  runningLate: "Thanks. Tilly will let the crew know you're running late.",
  counterAccepted: 'Done. Tilly is confirming the new time with the venue.',
  counterDeclined: 'OK. Tilly will line up other options in the plan.',
  counterNotYours: 'Only the organiser can change the booking.',
  counterStale: 'The venue has changed its offer since that message. Check the latest one from Tilly.',
  counterGone: 'That booking has moved on. Check the plan in the app for the latest.',

  // Posters
  posterAsk:
    'Thanks for the poster. Can we use posters you send us to add events to Plansy? ' +
    'We read the event details and keep them with a link to the source. We never share your number.',
  posterThanks: "Thanks! We're reading the poster now. The event will show as \"Unconfirmed\" until we check it.",
  posterDeclined: "OK, we won't use it. The image has been deleted.",
  posterExpired: 'That poster expired before you answered, so we deleted it. Send it again any time.',
  posterWrongType: 'Please send the poster as a photo (JPG or PNG).',
  posterTooBig: 'That file is too big. Please send a smaller photo of the poster.',
  posterRateLimited: "That's a lot of posters today. Thanks! Send more tomorrow.",

  // Scope guard
  help: (appLink: string) =>
    'This is the Plansy plans number. Here you can join and vote on plans, get reminders and booking updates, ' +
    `and forward event posters. To find places or ask Tilly anything else, open the app: ${appLink}`,
  offTopic: (appLink: string) =>
    `I can only help with your Plansy plans here: votes, bookings, reminders and posters. For anything else, open the app: ${appLink} Reply STOP to stop messages.`,
  findInApp: (appLink: string) => `Tilly can find that for you in the app: ${appLink}`,
  unsupported: 'I can read text, button taps and photos of posters here. For anything else, open the Plansy app.',

  // Opt-out
  stopped: "Done. You won't get any more messages from Plansy on WhatsApp. Reply START to turn them back on.",
  started: "Welcome back. Plan updates are on again. Reply STOP any time to stop them.",

  // Venues (always say AI)
  venueThanksConfirmed: (size: number, day: string, time: string, guest: string, code: string) =>
    `${AI}: thank you! Table for ${size} on ${day} at ${time} for ${guest} is confirmed. Booking code ${code}.`,
  venueThanksDeclined: `${AI}: thanks for letting us know. We'll tell the guest.`,
  venueAskTime: `${AI}: what time could you do instead? For example "9pm" or "21:30".`,
  venueConfirmCounter: (time: string, day: string) =>
    `${AI}: thanks. We'll check ${time} on ${day} with the guest and reply here shortly.`,
  venueTapToConfirm: (size: number, day: string, time: string, guest: string) =>
    `${AI}: thank you. To confirm, please tap Yes for this booking: table for ${size} on ${day} at ${time}, guest name ${guest}.`,
  venueHandedToHuman: `${AI}: thanks. A Plansy team member will reply here shortly.`,
  venueCounterAccepted: (time: string, day: string, size: number, guest: string) =>
    `${AI}: the guest is happy with ${time} on ${day}. Please confirm the table for ${size} for ${guest}.`,
  venueClosed: `${AI}: this booking request has closed. Thank you.`,
  venueStopped: `${AI}: done. Plansy won't send you booking requests any more. Reply START to turn them back on.`,
  venueOffOnPage: `${AI}: booking requests are switched off on your Plansy venue page. Turn them on there to get them again.`,
  venueStarted: `${AI}: thank you. Booking requests are on again. Reply STOP any time to stop them.`,
  venueNoBooking: `${AI}: thanks. There's no open booking request from us right now.`,
  /** Someone who is not a known venue wrote to the venue number. */
  venueLineOnly: (peopleLink: string) =>
    `This number is only for venue bookings. To plan a night out with friends, message Plansy here: ${peopleLink}`,

  // Venue claims (the claimant sends CLAIM <code> from the venue's own WhatsApp)
  claimVerified: (venue: string, optedIn: boolean) =>
    `Thanks. Your claim of ${venue} on Plansy is confirmed. You can now edit the listing on the venue page.` +
    (optedIn ? ` ${AI} will send booking requests to this number. Reply STOP any time to stop them.` : ''),
  claimWrongNumber: (venue: string) =>
    `That code is for ${venue}, but this isn't the WhatsApp number on its listing. Send it from the venue's own WhatsApp, or verify another way on the venue page.`,
  claimNeedsReview: (venue: string) =>
    `Thanks. ${venue} is already claimed on Plansy, so our team will check your claim and reply on the venue page within a day.`,
  optInConfirmed: (venue: string) =>
    `Thanks. ${AI} will now send booking requests for ${venue} to this number, 9am to 9pm. Reply STOP any time to stop them.`,
  optInCodeRight: (venue: string) => `Thanks. That's the right code for ${venue}.`,
  /** Added when the number sent STOP before: the code does not lift it. */
  claimStillStopped: (startLink?: string) =>
    startLink
      ? `This number sent STOP, so we won't send booking requests to it. To turn them on, send START here: ${startLink}`
      : "This number sent STOP, so we won't send booking requests to it. Reply START to turn them on.",
  /** The same line as on the venue page (VENUE_TERMS_NOT_FINAL in packages/contracts). */
  venueTermsNotFinal: 'Our venue terms are not final yet; we will write to you',
  claimUnknown: "That claim code didn't work or has expired. Start again on the venue page to get a new one.",
} as const;
