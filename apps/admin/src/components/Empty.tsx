import type { ReactNode } from "react";

/**
 * One line for every empty table or list: what is empty, then what happens next (or when rows
 * will appear). The lines promise no action: none of them says "you can" or names a button a
 * role might not have. Kept in one place so the wording is checked together (test/unit/polish.test.ts).
 */
export const EMPTY = {
  queue: "Nothing is waiting. New items appear here when a finder or a user report queues them.",
  queueFiltered: "No items match these filters. Clear a filter to see the rest of the queue.",
  spotChecks: "No spot checks waiting. A random 5% of what is published automatically is sampled each day, and new ones appear here.",
  alerts: "No open alerts. One appears here when the nightly finder hits a problem, and closes itself when the cause is gone.",
  nights: "No night reports yet. The first appears after the nightly finder has run.",
  placesBeforeSearch: "No places have been added yet. They appear here, newest edit first, once a source loads some.",
  placesNoMatch: "No place matches. Try fewer letters, or set the listing to Any.",
  placeHistory: "No changes yet. Each change to this place is recorded here.",
  placeMerges: "No merges. A merge or a split of this record is listed here.",
  events: "No events match. Clear a filter to see more.",
  eventSightings: "No source sightings yet. One appears here when a source lists this event.",
  eventHistory: "No changes yet. Each change to this event is recorded here.",
  series: "No series yet. A repeating event is listed here once its recurring rule is saved.",
  claims: "No venue claims waiting. A new claim appears here when an owner asks for a venue in the app.",
  bookings: "No bookings need the desk. One appears here when a booking is stuck or needs a person.",
  reports: "No reports waiting. New reports from the app appear here.",
  appeals: "No appeals. An appeal appears here when someone asks for a decision to be looked at again.",
  takedowns: "No open takedown requests. A new request appears here with its 24-hour clock.",
  agentRuns: "No agent runs in the last 24 hours. Runs appear here as soon as an agent works.",
  pauses: "Nothing is paused. A pause switch that is on is listed here until it is lifted.",
  agentActions: "No agent actions yet. Each action an agent takes is listed here.",
  budget: "No budget rows for today yet. The worker writes them with the first paid call of the day.",
  spend: "No paid calls recorded. Paid calls are listed here as they happen.",
  optouts: "No opt-outs yet. A source or handle that asks not to be read appears here.",
  sources: "No sources yet. Each source appears here once it is added to the hub.",
  collections: "No collections yet. They appear here once the collection rules are loaded.",
  collectionMembers: "No venues yet. Add checked venues below.",
  collectionPreview: "No venues yet. Added venues show here in the order they are listed.",
  activity: "No activity matches. Clear a filter to see more, or wait for the next staff action.",
  quality: "No areas to show yet. Areas appear here as places are added.",
} as const;

export type EmptyKey = keyof typeof EMPTY;

/** A table row holding one empty line across all the columns. */
export function EmptyRow({ colSpan, text }: { colSpan?: number; text: string }) {
  return (
    <tr className="empty-row">
      <td colSpan={colSpan} className="empty-line">
        {text}
      </td>
    </tr>
  );
}

/** An empty list outside a table. */
export function EmptyLine({ text, testId, children }: { text: string; testId?: string; children?: ReactNode }) {
  return (
    <p className="empty-line" data-testid={testId}>
      {text}
      {children}
    </p>
  );
}
