/**
 * The weekly summary as a file, made from the same counts as the console's page, then the testers'
 * feedback by screen (pt5). It holds no name or number we know of, and nothing sends it anywhere.
 */
import { feedbackLines, type ScreenFeedback } from "./feedback";
import { FEWER, HELD, SPLIT_FROM, type Figure, type Typical, type WeeklySummary } from "./summary";

/** Marks where the feedback by screen starts (pt5). */
export const FEEDBACK_MARK = "<!-- feedback-by-screen -->";

const ONE_DAY = 24 * 60;

/** "45 min", "2 h 30 min", "3 days 4 h". A held-back time does not say how many plans there were. */
export function duration(minutes: Typical): string {
  if (minutes === HELD) return HELD;
  if (minutes === FEWER) return `not shown (${FEWER} plans)`;
  if (minutes < 60) return `${minutes} min`;
  if (minutes < ONE_DAY) return `${Math.floor(minutes / 60)} h${minutes % 60 ? ` ${minutes % 60} min` : ""}`;
  const days = Math.floor(minutes / ONE_DAY);
  const hours = Math.floor((minutes % ONE_DAY) / 60);
  return `${days} ${days === 1 ? "day" : "days"}${hours ? ` ${hours} h` : ""}`;
}

export interface Section {
  title: string;
  /** Column headings. The first column is the label. */
  head: string[];
  rows: string[][];
}

const row = (label: string, ...values: (Figure | string)[]) => [label, ...values.map(String)];

/** The tables, in the order the page and the file show them. */
export function sections(s: WeeklySummary): Section[] {
  return [
    {
      title: "Plans",
      head: ["", "Plans"],
      rows: [row("Started a plan", s.started), row('Reached "It\'s on"', s.reached), row('Stopped before "It\'s on"', s.stopped)],
    },
    {
      title: 'Reached "It\'s on", by way of deciding',
      head: ["Way", "Plans", "Typical time to \"It's on\""],
      rows: [
        row("Simply decide", s.reachedByWay.simply, duration(s.medianMinutes.simply)),
        row("Full vote", s.reachedByWay.full, duration(s.medianMinutes.full)),
        row("I decide", s.reachedByWay.idecide, duration(s.medianMinutes.idecide)),
        row("One place, RSVP (nothing to choose)", s.reachedByWay.rsvp, duration(s.medianMinutes.rsvp)),
        row("All", s.reached, duration(s.medianMinutes.all)),
      ],
    },
    {
      title: 'How long from starting to "It\'s on"',
      head: ["Time", "Plans"],
      rows: [
        row("Under 1 hour", s.timeToOn.under1h),
        row("1 to 6 hours", s.timeToOn.h1to6),
        row("6 to 24 hours", s.timeToOn.h6to24),
        row("1 to 3 days", s.timeToOn.d1to3),
        row("Over 3 days", s.timeToOn.over3d),
      ],
    },
    {
      title: "Where the others stopped",
      head: ["Stopped at", "Plans"],
      rows: [
        row("No friend answered", s.stoppedAt.noFriend),
        row("A friend answered, but the plan had no place", s.stoppedAt.noPlace),
        row("A friend answered, nobody voted or picked", s.stoppedAt.noVote),
        row("Friends voted or said yes or no, not decided", s.stoppedAt.notDecided),
      ],
    },
    {
      title: "How the stopped plans stand",
      head: ["Now", "Plans"],
      rows: [row("Still open", s.stoppedHow.open), row("Called off", s.stoppedHow.calledOff), row("Expired", s.stoppedHow.expired)],
    },
    {
      title: "Group sizes",
      head: ["People on the plan", "Plans"],
      rows: [
        row("Fewer than 5 people", s.groupSizes.under5),
        row("5 to 8", s.groupSizes.from5to8),
        row("9 to 12", s.groupSizes.from9to12),
        row("13 or more", s.groupSizes.from13),
      ],
    },
    {
      title: "Guests",
      head: ["", "Count"],
      rows: [row("People who joined as guests", s.guests.people), row("Plans with a guest", s.guests.plans)],
    },
    {
      title: "Bookings",
      head: ["", "Bookings"],
      rows: [row("Asked for", s.bookings.asked), row("Confirmed", s.bookings.confirmed)],
    },
    {
      title: "Not recorded today",
      head: ["", "Value"],
      rows: s.notRecorded.map((n) => row(n.what, "not recorded")),
    },
  ];
}

export const NOTES = [
  "Each plan counts as one group, so a group that starts two plans in a week is counted twice. Group size is everyone on the plan, invited people included.",
  "A plan belongs to the week it was started in. The counts are as things stand when the summary is made, so an open week can still change.",
  '"fewer than 5" means 1 to 4. "held back" means a number left out so that nobody can work out a small one. It can be any number, 0 included.',
  `Reached and stopped are shown only from ${SPLIT_FROM} plans started, and confirmed only from ${SPLIT_FROM} bookings asked for, and only if neither side is 1 to 4. A list under a total below 5 is held back whole, and so is any list whose small rows could be worked out.`,
  "The list of times is shown only if none of its rows is small. A typical time is shown only next to a number of 5 or more plans, and plans with a guest only next to a number of 5 or more guests. Both guest numbers are held back when nearly everyone on the plans is a guest.",
  "Feedback is in the testers' own words, under the screen they sent it from. No name is kept with it here, but words can say who wrote them. Email addresses, phone numbers and links are taken out when it is sent. Feedback of a deleted account is gone.",
  "Parties are not counted. Walk-ins and bookings never sent are not counted as asked for. Plans removed with a deleted account are gone from the counts.",
];

/** A week with no plan still holds its splits back, by rule: say there is nothing behind them. */
export const EMPTY_WEEK = 'No plan was started in this week, so there is nothing to count. Where a table says "held back", nothing is behind it.';

const title = (s: WeeklySummary) => `Plansy test groups: ${s.week.monday} to ${s.week.sunday}`;

export function fileName(s: WeeklySummary): string {
  return `plansy-week-${s.week.monday}.md`;
}

export function fileText(s: WeeklySummary, feedback: readonly ScreenFeedback[] = []): string {
  const table = (t: Section) =>
    [`## ${t.title}`, "", `| ${t.head.join(" | ")} |`, `|${" --- |".repeat(t.head.length)}`, ...t.rows.map((r) => `| ${r.join(" | ")} |`), ""].join("\n");
  return [
    `# ${title(s)}`,
    "",
    `Made ${s.madeAt}. Weeks run Monday to Sunday, Nairobi time.${s.week.ended ? "" : " This week has not ended."}`,
    "",
    ...(s.started === 0 ? [EMPTY_WEEK, ""] : []),
    ...sections(s).map(table),
    "## Feedback by screen",
    "",
    FEEDBACK_MARK,
    ...feedbackLines(feedback),
    "## How to read this",
    "",
    ...NOTES.map((n) => `- ${n}`),
    "",
  ].join("\n");
}
