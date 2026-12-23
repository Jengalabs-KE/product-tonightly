/**
 * pt4: the friends' test. Bookings are on made-up venues only, and every made-up venue says what it is.
 * One place for the words and the rule, shared by the API, the web app, the phone app and the guest page.
 */

/** Shown on a real place, event or thing to do while the test runs, and given when a booking is refused. */
export const TEST_NO_BOOKING = "Booking isn't available in this test. You can still save this and plan it.";

export const MADE_UP_VENUE = "Made-up venue";

/** The database lets a venue on the made-up list only when its name ends "(demo)". */
export const isMadeUpVenueName = (name: string | null | undefined): boolean => /\(demo\)\s*$/.test(name ?? "");
