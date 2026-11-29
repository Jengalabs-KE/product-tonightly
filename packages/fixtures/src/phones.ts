/**
 * The reserved fake phone range.
 *
 * Kenya has no official "drama" number range, so fixtures use numbers that
 * cannot be dialled: country code +254 followed by a national number that
 * starts with 000. No Kenyan operator is given 000, so these numbers can
 * never reach a real person.
 *
 *   People:            +254 000 1NN NNN
 *   Venues (WhatsApp): +254 000 2NN NNN
 *   Tonightly numbers: +254 000 9NN NNN
 *
 * Every fake provider in `tests/fakes` refuses a number outside this range,
 * and a fixture test fails if any other phone-like string appears.
 */
export const FAKE_PHONE_PREFIX = "+254000";

export type FakePhoneKind = "person" | "venue" | "tonightly";

const KIND_DIGIT: Record<FakePhoneKind, string> = { person: "1", venue: "2", tonightly: "9" };

export function fakePhone(kind: FakePhoneKind, n: number): string {
  if (!Number.isInteger(n) || n < 0 || n > 99_999) throw new Error(`fake phone index out of range: ${n}`);
  return `${FAKE_PHONE_PREFIX}${KIND_DIGIT[kind]}${String(n).padStart(5, "0")}`;
}

/** True only for numbers in the reserved fake range, in E.164 form. */
export function isFakePhone(phone: string): boolean {
  return /^\+254000[129]\d{5}$/.test(phone);
}

/** The Tonightly WhatsApp number used by the fake gateway. */
export const TONIGHTLY_WHATSAPP = fakePhone("tonightly", 1);
/** The fake SMS sender for sign-in codes. */
export const TONIGHTLY_SMS_SENDER = fakePhone("tonightly", 2);

/** A fake M-Pesa till for venues. Real tills are 5 to 7 digits; ours start with 00 so they can never be real. */
export function fakeTill(n: number): string {
  return `00${String(n).padStart(4, "0")}`;
}

export function isFakeTill(till: string): boolean {
  return /^00\d{4}$/.test(till);
}
