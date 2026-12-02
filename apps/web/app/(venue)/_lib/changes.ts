/** One line per entry in the change log (B44v): "Achieng changed hours, phone". */
import type { VenueChange } from "./types";

const WHAT: Record<VenueChange["action"], string> = {
  listing: "changed",
  still_right: "confirmed",
  photos_added: "added photos",
  photo_removed: "removed a photo",
  menu: "saved the menu",
};

const FIELD: Record<string, string> = {
  hours: "hours", specialDays: "special days", status: "open or closed", reopensOn: "reopening day", phone: "phone",
  whatsapp: "WhatsApp", website: "website", instagram: "Instagram", bookingMethod: "how guests book", priceBand: "price band",
  pricePerHeadMinor: "price per person", groupCapacity: "group size", ageLimit: "age limit", description: "about",
  tags: "tags", parkingNote: "parking", securityNote: "security",
};

export function changeLine(c: VenueChange): string {
  const who = c.by ?? "Someone on your team";
  const fields = c.action === "listing" || c.action === "still_right" ? c.fields.map((f) => FIELD[f] ?? f).join(", ") : "";
  return `${who} ${WHAT[c.action]}${fields ? ` ${fields}` : ""}`;
}
