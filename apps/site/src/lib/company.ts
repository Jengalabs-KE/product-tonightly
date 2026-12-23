// Who runs Plansy, and how to reach us. Founder's facts of 8 Dec 2026 (docs/legal/README.md, "Filled on 8 Dec 2026").
// PUBLIC_CONTACT_EMAIL can still change the address for a build; empty or unset means the company inbox.
const configured = (import.meta.env.PUBLIC_CONTACT_EMAIL as string | undefined)?.trim();

export const CONTACT_EMAIL = configured || 'support@nucleus.business';

export const COMPANY = {
  name: 'Nucleus Cloud Limited',
  number: 'PVT-AJUX26XK',
  tradingAs: 'Jenga Labs',
  site: 'https://www.nucleus.business',
} as const;

/** When Plansy opens, in the same words as the questions on the home page. */
export const OPENS = 'We open in Nairobi first, in 2027, starting with a small group from the waitlist.';

/** How long a deletion waits before the nightly clean-up runs (apps/api privacy DELETION_GRACE_DAYS). */
export const DELETION_GRACE_DAYS = 7;
/** The longest we take to finish a deletion or a correction (docs/legal/01, section 8). */
export const DELETION_DAYS = 14;
