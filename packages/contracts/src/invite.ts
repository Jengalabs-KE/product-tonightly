/**
 * A tester's invite code (pt1): 10 letters and digits, shown as ABCDE-23456. No 0, O, 1, I or L, which
 * are easy to mix up. The API makes it; the sign-in screens tidy what a person types or pastes.
 */
export const INVITE_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
export const INVITE_LENGTH = 10;

/** What was typed, as the code is written: capitals, no spaces, a dash after the fifth. Never longer than a code. */
export function tidyInviteCode(typed: string): string {
  const s = typed.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, INVITE_LENGTH);
  return s.length > 5 ? `${s.slice(0, 5)}-${s.slice(5)}` : s;
}

/** All of the code is there (it may still be the wrong one). */
export function inviteCodeComplete(tidied: string): boolean {
  return tidied.length === INVITE_LENGTH + 1;
}
