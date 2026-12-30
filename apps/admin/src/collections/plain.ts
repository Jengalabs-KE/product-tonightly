/**
 * A collection's rules in the words a curator reads. The rules file is the pipeline's too and keeps field
 * names and file names; here they are said plainly. A sentence with none of them is shown as it is.
 */
const WORDS: [from: string, to: string][] = [
  ["groups_of_6 = y", "takes groups of 6"],
  ["booking_method is whatsapp, call or partner", "books by WhatsApp, by phone or through a partner"],
  ["WhatsApp booking opt-in = yes", "agreed to take bookings on WhatsApp"],
  ["trading_status = open", "trading now"],
  ["from ops/events/recurring-2027.csv", "on the team's list of 2027 events"],
  ["confirmed-2027, or shown as 'Expected in <month>' for pattern rows", "confirmed for 2027, or shown as 'Expected in <month>' when only the usual month is known"],
  ["never an uncertain row without a person's check", "never an unsure date without a person's check"],
  ["in ops/partners/hotel-offers.csv", "on the team's offer list,"],
  [" (ops/partners)", ""],
  [" (opscheck offers)", ""],
  [" (decision #6)", ""],
  [" (doc 16, new-venue detection)", ""],
];

export const plainRule = (text: string): string => WORDS.reduce((s, [from, to]) => s.replaceAll(from, to), text);
