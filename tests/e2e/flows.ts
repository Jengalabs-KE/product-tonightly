/**
 * The main flows F-1 to F-12 (`docs/product/11-screens-and-flows.md`), in
 * one list. Every Playwright spec and every Maestro flow is generated from
 * or checked against this file, so a flow cannot quietly lose a surface.
 *
 * All specs are pending until the screens they drive exist. `waitsFor`
 * names the workstreams (`plan/04-workstreams.md`) that unlock each one;
 * when they merge, turn the matching steps from `fixme` into real tests.
 */

export type WebSurface = "web" | "guest" | "venue" | "admin";

export interface Flow {
  id: `F-${number}`;
  slug: string;
  title: string;
  /** Screen numbers from `docs/product/11`. */
  screens: string[];
  /** Plain steps; each becomes one pending test. */
  steps: string[];
  /** Playwright projects that run this flow. */
  web: WebSurface[];
  /** Maestro runs it on iOS and Android (`plan/06`: F-1 to F-9). */
  mobile: boolean;
  /** Who does it, from the readiness matrix. */
  roles: string[];
  /** Fixture records the flow starts from (`packages/fixtures`). */
  fixtures: string[];
  waitsFor: string[];
}

export const FLOWS: readonly Flow[] = [
  {
    id: "F-1", slug: "onboarding", title: "Onboarding in under 60 seconds",
    screens: ["1", "2", "3", "4", "5", "6", "7", "8"],
    steps: [
      "First open shows the brand moment, then \"Find what's on tonight\"",
      "Sign in with a fake phone number and the code from the fake SMS",
      "Skip for now lands on Home without an account",
      "Persona start takes three taps: who, budget, neighbourhood",
      "Allergies screen saves a peanut allergy; \"none\" is one tap",
      "Diet and faith chips save vegetarian",
      "Taste picks need three tiles or a skip",
      "Home shows the Ask bar and the Tonight strip",
      "Location is asked only on the first Near me tap",
      "The whole flow takes under 60 seconds",
    ],
    web: ["web"], mobile: true, roles: ["signed-out guest", "member"],
    fixtures: ["person:wanjiru (vegetarian, peanut)", "person:tumaini (under 18)"],
    waitsFor: ["B12", "B18", "B09"],
  },
  {
    id: "F-2", slug: "home-and-ask", title: "Home and Ask",
    screens: ["8", "9", "20"],
    steps: [
      "Ask \"rooftop for 6 tonight\" and see cards in under 3 seconds from our data",
      "A \"Searching the web...\" row shows when level 2 runs, and more cards slide in",
      "Every card shows a Verified, Found or Unconfirmed label and a checked time",
      "Each card offers Book or Get tickets, Plan this, Save, Directions",
      "\"Wrong or missing?\" sits at the bottom",
      "An under-18 member never sees an 18+ venue",
    ],
    web: ["web"], mobile: true, roles: ["signed-out guest", "member"],
    fixtures: ["person:amani", "person:tumaini", "fake model recordings"],
    waitsFor: ["B13", "B15", "B18", "B25", "B28"],
  },
  {
    id: "F-3", slug: "place-page", title: "Place page",
    screens: ["16", "17", "18", "19"],
    steps: [
      "A card opens the Place page with photos, name, badges, category, area, price per head, open now",
      "Ratings by source and the freshness line show",
      "Actions: Book, Suggest to plan (only with an active Plan), Save, Review, Directions",
      "Menu tab filters by my allergies and hides unconfirmed allergen claims",
      "Reviews tab toggles network and public views with verification badges",
      "A closed venue keeps its page with a Closed notice",
      "\"Report a problem\" opens the report form",
    ],
    web: ["web"], mobile: true, roles: ["signed-out guest", "member", "venue staff (own place)"],
    fixtures: ["a place with a venue-confirmed menu", "a closed_permanently place", "an event page"],
    waitsFor: ["B13", "B18"],
  },
  {
    id: "F-4", slug: "group-plan", title: "Group plan from start to the morning after",
    screens: ["21", "22", "23", "24", "25", "26", "27", "28", "29", "30", "32", "33", "34", "35", "36", "W1", "W2", "W3", "W4"],
    steps: [
      "New plan with defaults for occasion, day, time, area and deadline",
      "Invite shares a WhatsApp link",
      "A web guest joins from the link with a fake number and a one-time code",
      "Members answer availability; the organiser sees who answered, not private answers",
      "Each member sets private needs once; no other role can see them",
      "Suggest shows \"2 of 3 left\" and marked Tilly picks",
      "Vote by list or by swipe; one Love per member",
      "The deadline locks the Plan: Deciding, then Decided with the reason",
      "Re-plan offers options and a quick re-vote after a decline",
      "The night: plan card, Square up, home safe check",
      "The morning review prompt opens the Take composer",
      "The guest sees \"Get the app\" once, after the lock",
    ],
    web: ["web", "guest"], mobile: true, roles: ["organiser", "member", "web guest"],
    fixtures: ["plan:voting-friday-tonight", "plan:locked-parklands-dinner", "plan:happened-friday-last-week", "person:dennis (web guest)"],
    waitsFor: ["B14", "B16", "B18", "B19", "B09"],
  },
  {
    id: "F-5", slug: "booking", title: "Booking by WhatsApp",
    screens: ["30", "31", "32"],
    steps: [
      "Decided screen offers \"Book this\"",
      "The booking sheet shows date, time in the window, party size, name and notes, and the route",
      "Send request records the approval, then the fake venue gets one template",
      "Tracker moves Sent, Seen, Confirmed as the scripted venue answers",
      "A counter-offer asks \"They can do 8:45. Take it?\" and needs a new tap",
      "A silent venue reaches no_reply at 45 minutes (clock moved, not waited)",
      "A deposit request shows amount, payee and the venue's rule; the sandbox prompt pays a fake till",
      "The confirmation card and calendar add reach every member",
      "A venue that has not opted in gets the self-WhatsApp route, never a message from us",
    ],
    web: ["web"], mobile: true, roles: ["organiser", "member"],
    fixtures: ["fake venues: quick_confirm, counter_offer, silent, deposit_first", "plan:booking-office-drinks", "plan:booking-board-counter"],
    waitsFor: ["B14", "B22", "B23", "B29"],
  },
  {
    id: "F-6", slug: "concierge-chat", title: "Concierge chat with Tilly",
    screens: ["20"],
    steps: [
      "Chat opens with suggestion chips",
      "Answers are cards with buttons, not long text",
      "A booking or payment step opens the normal sheet for the user's tap; Tilly never sends on its own",
      "Off-topic asks get a short polite refusal",
      "With the model provider down, chat says so and offers search",
    ],
    web: ["web"], mobile: true, roles: ["member"],
    fixtures: ["fake model: scope.guard recordings", "fake model: setDown(true)"],
    waitsFor: ["B15", "B18", "B28"],
  },
  {
    id: "F-7", slug: "review", title: "Write a Take",
    screens: ["36"],
    steps: [
      "Prompt \"How was it?\" opens the overall slider",
      "Tag chips, then optional criteria sliders",
      "Hold the mic: the draft shows with the transcript, ready to edit",
      "Add a photo and post",
      "A booking-backed visit gets the verified badge automatically",
      "A phone number in the text is hidden until checked",
    ],
    web: ["web"], mobile: true, roles: ["member"],
    fixtures: ["plan:happened-friday-last-week", "fake model recordings for the draft"],
    waitsFor: ["B17", "B18", "B30"],
  },
  {
    id: "F-8", slug: "host-a-party", title: "Host a party",
    screens: ["37", "38", "39"],
    steps: [
      "Host a party: type, name, date, location, visibility, options",
      "Share the link; a guest RSVPs on the web with answers",
      "The private address shows only after an accepted RSVP",
      "Party page lists guests, answers, chip-in and message guests",
      "A private party never appears in search, feeds or Ask",
    ],
    web: ["web", "guest"], mobile: true, roles: ["host of a party", "web guest"],
    fixtures: ["plan:party-kevin-birthday", "person:grace (web guest)"],
    waitsFor: ["B14", "B18", "B19", "B31"],
  },
  {
    id: "F-9", slug: "profile", title: "Profile",
    screens: ["40", "41", "42", "43", "44", "45"],
    steps: [
      "Header shows photo, name, area, followers, following and Follow",
      "Tabs: Reviews, Spots, Lists, About",
      "Another member sees only what the privacy settings allow",
      "Download my data and delete account work on a fixture account",
    ],
    web: ["web"], mobile: true, roles: ["member", "another member viewing"],
    fixtures: ["person:nyokabi", "person:esther (hidden from search)"],
    waitsFor: ["B17", "B18", "B37"],
  },
  {
    id: "F-10", slug: "venue-claim", title: "Venue claim on the light venue page",
    screens: ["V1", "V2", "V3", "V4", "V5", "V6", "V7", "V8"],
    steps: [
      "The claim link opens \"Is this your venue?\"",
      "Verify by code, then accept the venue terms including WhatsApp booking opt-in",
      "Listing editor checklist: hours, booking method, photos, menu, allergens",
      "Upload a menu, review the extracted dishes, confirm allergens",
      "Bookings and Reviews lists show; a reply posts under one Take",
      "A remove-or-correct request starts the 24-hour clock",
      "A member trying the venue URLs is refused",
    ],
    web: ["venue"], mobile: false, roles: ["venue staff", "member (must be refused)"],
    fixtures: ["person:moses (verified owner)", "person:peter (pending claim)", "pages: menu page"],
    waitsFor: ["B20", "B09"],
  },
  {
    id: "F-11", slug: "admin-verification", title: "Admin verification queue",
    screens: ["X1", "X2", "X3", "X4", "X5", "X6", "X7", "X8", "X9", "X10", "X11"],
    steps: [
      "The queue sorts by urgency: events in the next 48 hours first",
      "An item shows the source on the left and fields on the right, evidence highlighted",
      "Approve, edit, merge or reject with a reason",
      "Posters that ask for payment to a personal number, show children or look like a private party are queued, never auto-published",
      "Takedowns show a visible 24-hour countdown",
      "Each staff role sees only its screens; a member is refused",
    ],
    web: ["admin"], mobile: false, roles: ["curator", "moderator", "ops", "founder", "member (must be refused)"],
    fixtures: ["person:rehema (curator)", "person:tom (moderator)", "person:wairimu (ops)", "person:jabari (founder role)", "posters"],
    waitsFor: ["B21", "B02", "B26"],
  },
  {
    id: "F-12", slug: "whatsapp", title: "Plan on WhatsApp (Tonightly number)",
    screens: ["W1", "W3"],
    steps: [
      "\"Plan on WhatsApp\" opens the chat with a greeting and three buttons",
      "Start a plan: occasion and day buttons, then \"Here's your plan link to share\"",
      "The link opens the guest Plan page",
      "Reminders arrive as template messages outside the 24-hour window",
      "Forward a poster: \"Thanks, we'll check it; here's what we read\" with the fields",
      "Off-topic gets a polite refusal and the main buttons",
      "STOP ends all messages to that number",
    ],
    web: ["guest"], mobile: false, roles: ["a team phone as a user", "a team phone as a venue"],
    fixtures: ["fake WhatsApp gateway", "posters", "venue replies"],
    waitsFor: ["B22", "B06", "B19"],
  },
];

export function flow(id: Flow["id"]): Flow {
  const f = FLOWS.find((x) => x.id === id);
  if (!f) throw new Error(`no flow ${id}`);
  return f;
}

/** File name stem used by both Playwright and Maestro: "f04-group-plan". */
export function stem(f: Flow): string {
  return `f${f.id.slice(2).padStart(2, "0")}-${f.slug}`;
}
