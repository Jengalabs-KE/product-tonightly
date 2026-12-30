/**
 * What a person typed, looked at before it is sent, so that a wrong value is answered with what to fix.
 * The database holds its own limits; these say the same in words, and add the two it does not hold
 * (a phone number that is one, a link that opens).
 */

type Check = (v: unknown) => string | null;

const whole = (v: unknown, from: number, to = Number.MAX_SAFE_INTEGER) => Number.isInteger(Number(v)) && Number(v) >= from && Number(v) <= to;

const phone: Check = (v) => {
  const s = String(v).trim();
  const digits = s.replace(/\D/g, "").length;
  return /^\+?[\d\s().-]+$/.test(s) && digits >= 7 && digits <= 15 ? null : "give a phone number, such as +254 700 000000.";
};

const link: Check = (v) => {
  const s = String(v).trim();
  const url = /^https?:\/\/\S+$/i.test(s) && URL.canParse(s) ? new URL(s) : null;
  return url?.hostname.includes(".") ? null : "give the whole link, starting with https://";
};

const day: Check = (v) => {
  const s = String(v).trim();
  const d = new Date(`${s}T12:00:00Z`);
  return /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(d.getTime()) && d.toISOString().startsWith(s) ? null : "give a date that exists, as 2027-03-05.";
};

const price: Check = (v) => (Number(v) >= 0 ? null : "a price cannot be below 0.");

const CHECKS: Record<string, [label: string, check: Check]> = {
  phone: ["Phone", phone],
  whatsapp: ["WhatsApp", phone],
  website: ["Website", link],
  ticket_url: ["Ticket link", link],
  opens_on: ["Opens on", day],
  price_band: ["Price band", (v) => (whole(v, 1, 4) ? null : "give 1, 2, 3 or 4.")],
  price_per_head_minor: ["Price per head", price],
  price_from_minor: ["Price from", price],
  group_capacity: ["Group capacity", (v) => (whole(v, 1) ? null : "give a whole number, 1 or more.")],
  age_limit: ["Age limit", (v) => (whole(v, 0, 25) ? null : "give a whole number from 0 to 25.")],
  usual_month: ["Usual month", (v) => (whole(v, 1, 12) ? null : "give a number from 1 (January) to 12 (December).")],
  next_window_start: ["Next window starts", day],
  next_window_end: ["Next window ends", day],
};

const record = (v: unknown): Record<string, unknown> => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {});

/** The words to show instead of sending this, or null to send it. */
export function whatToFix(action: string, input: unknown): string | null {
  const sent = record(input);
  const key = action === "series.save" ? "fields" : action === "queue.decide" ? "edits" : "changes";
  if (!["place.edit", "event.edit", "series.save", "queue.decide"].includes(action)) return null;
  const values = record(sent[key]);
  const empty = Object.keys(values).length === 0;
  if (empty && (action === "place.edit" || action === "event.edit" || (action === "series.save" && sent.seriesId))) return "Change something first.";
  for (const [field, value] of Object.entries(values)) {
    if (value === null || value === "" || !Object.hasOwn(CHECKS, field)) continue;
    const [label, check] = CHECKS[field]!;
    const wrong = check(value);
    if (wrong) return `${label}: ${wrong}`;
  }
  if (action === "event.edit" && values.status === "cancelled" && !sent.reason) return "Calling an event off needs a reason: write how you know.";
  return null;
}
