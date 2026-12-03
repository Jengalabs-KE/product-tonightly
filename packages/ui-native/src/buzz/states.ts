import type { BuzzSheetLike, BuzzTextLike } from "./types";

/**
 * The buzz states to design and test (docs/product/19: none, held, Talked about, rising, Selling fast, Saved on
 * Plansy). The words are exactly what ranking.buzzText() and ranking.buzzSheet() return for these labels
 * (packages/ranking/test/buzz-sheet.test.ts checks the same sentences). Made-up places and sources only.
 */
export type BuzzState = { id: string; title: string; text: BuzzTextLike | null; sheet: BuzzSheetLike | null; ticketHref?: string };

const FOOTER = "Counted from public posts and Plansy activity in the last 7 days. Updated 2 hours ago. Venues cannot pay for this.";
const families = [
  { family: "press", text: "News and guides: 3 pieces from 2 outlets" },
  { family: "whatsapp", text: "Posters: forwarded by 6 people" },
  { family: "plansy", text: "Plansy: 38 people saved, reviewed or shared it" },
];
const links = [{ family: "press", source: "City guide (test)", url: "https://cityguide.example/best", when: "3 hours ago" }];

const hot: BuzzTextLike = {
  icon: "flame",
  pill: "120+ this week",
  line: "120+ mentions this week · news and guides, Plansy",
  spoken: "120 plus mentions this week on news and guides and Plansy.",
};
const rising: BuzzTextLike = {
  icon: "flame",
  pill: "40+ this week",
  line: "40+ mentions this week · news and guides, Plansy · up from last week",
  spoken: "40 plus mentions this week on news and guides and Plansy, up from last week.",
};
const sellingFast: BuzzTextLike = {
  icon: "ticket",
  pill: "Selling fast",
  line: "Selling fast · Tickets (test)",
  spoken: "Selling fast: Tickets (test) shows few tickets left.",
};
const saved: BuzzTextLike = {
  icon: "bookmark",
  pill: "Saved by 40+",
  line: "Saved by 40+ people on Plansy this week",
  spoken: "Saved by 40 plus people on Plansy this week.",
};

export const BUZZ_STATES: BuzzState[] = [
  { id: "none", title: "No buzz: nothing shows", text: null, sheet: null },
  { id: "held", title: "Held for a person: nothing shows", text: null, sheet: null },
  { id: "hot", title: "Talked about (hot)", text: hot, sheet: { title: "Where this buzz comes from", text: hot, ticketLine: null, families, links, footer: FOOTER } },
  { id: "rising", title: "Talked about and rising", text: rising, sheet: { title: "Where this buzz comes from", text: rising, ticketLine: null, families, links, footer: FOOTER } },
  {
    id: "selling-fast", title: "Selling fast", text: sellingFast, ticketHref: "https://tickets.example.test/e/1",
    sheet: { title: "Where this buzz comes from", text: sellingFast, ticketLine: "Tickets (test) shows few tickets left · checked 40 minutes ago", families: [], links: [], footer: FOOTER },
  },
  { id: "saved", title: "Saved on Plansy", text: saved, sheet: { title: "Where this buzz comes from", text: saved, ticketLine: null, families: [families[2]!], links: [], footer: FOOTER } },
];
