// Stories for the Explore card: each kind (place, event, thing to do) in each state, plus loading and the open menu.
// The snapshot tests draw every story in light and dark. Every name and place is made up (UI plan 2.2 sample words).
// The normal stories are a signed-in person's own Explore (not shared, personalisation on), so personal
// reasons and the friends line show; a shared screen would drop them.
import type { ReactNode } from "react";
import { ExploreCard, type ExploreCardKind, type ExploreCardProps } from "./exploreCard";
import { SAMPLE_PHOTOS } from "./sample";

/** The same shape as Story in stories.tsx. */
type Story = { id: string; component: string; state: string; render: () => ReactNode };

const noop = () => undefined;
const mine = { shared: false, personalised: true, locationOn: true, onPress: noop, onPlanThis: noop, onSave: noop, onWhy: noop, onNotForMe: noop, onUndo: noop, onShare: noop, onReport: noop } as const;

const BASE: Record<ExploreCardKind, ExploreCardProps> = {
  place: {
    ...mine,
    kind: "place",
    title: "Lantern House",
    verified: true,
    photo: SAMPLE_PHOTOS.lantern,
    meta: "Rooftop grill · Westlands · KSh 1,800 a head",
    reasons: [{ code: "time.open_till", text: "Open till 23:00" }, { code: "distance.minutes", text: "12 minutes from you", personal: true }],
    social: { people: [{ name: "Wanjiru" }], text: "Wanjiru went", personal: true },
    onBook: noop,
  },
  event: {
    ...mine,
    kind: "event",
    title: "Jazz on the Terrace",
    photo: SAMPLE_PHOTOS.mercato,
    meta: "Sat 20:00 · Lantern House · KSh 1,000",
    reasons: [{ code: "time.starts_in", text: "Starts in 40 minutes" }, { code: "friends.going", text: "2 friends are going", personal: true }],
    social: { people: [{ name: "Kamau" }, { name: "Nia" }], text: "Kamau and Nia going", personal: true },
    onTickets: noop,
  },
  thing: {
    ...mine,
    kind: "thing",
    title: "Karura Forest walk",
    photo: SAMPLE_PHOTOS.thornhill,
    meta: "About 2 hours · Muthaiga · Free",
    reasons: [{ code: "time.day_part", text: "Good for a Saturday morning" }, { code: "weather.dry", text: "Dry morning, good for outdoors" }],
    social: { rating: 4.5, source: "Google", count: 860 },
    onDirections: noop,
  },
};

/** Buzz words in the shape ranking.buzzText() gives. */
const BUZZ: Record<ExploreCardKind, { pill: string; spoken: string }> = {
  place: { pill: "150+ this week", spoken: "150 plus mentions this week on Instagram and Plansy." },
  event: { pill: "Selling fast", spoken: "Selling fast: the ticket site shows few tickets left." },
  thing: { pill: "Saved by 40+", spoken: "Saved by 40 plus people on Plansy this week." },
};

/** Per state, what changes from the normal card. The warning stories also carry a buzz label, which must not show. */
const STATES: Record<string, (kind: ExploreCardKind) => Partial<ExploreCardProps>> = {
  normal: () => ({}),
  warning: (kind) => ({
    warning: kind === "place" ? "hours-stale" : kind === "event" ? "sold-out" : "not-rechecked",
    buzz: BUZZ[kind],
    ...(kind === "place" ? { social: { rating: 4.6, source: "Plansy", count: 58 } } : null),
  }),
  unconfirmed: () => ({ unconfirmed: true, verified: false, isNew: true }),
  buzz: (kind) => ({ buzz: BUZZ[kind] }),
  "no-photo": () => ({ photo: null, isNew: true }),
  hidden: () => ({ hidden: true }),
};

const KINDS: ExploreCardKind[] = ["place", "event", "thing"];
const story = (kind: ExploreCardKind, state: string, extra: Partial<ExploreCardProps>): Story => ({
  id: `ExploreCard-${kind}-${state}`,
  component: "ExploreCard",
  state: `${kind}-${state}`,
  render: () => <ExploreCard {...BASE[kind]} {...extra} />,
});

export const exploreCardStories: Story[] = [
  ...KINDS.flatMap((kind) => Object.entries(STATES).map(([state, change]) => story(kind, state, change(kind)))),
  story("place", "loading", { loading: true }),
  story("place", "menu", { menuInline: true }),
];
