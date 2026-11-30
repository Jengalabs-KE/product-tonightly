/** The listing checklist (docs/product/11 F-10 step 3): hours, booking method, photos, menu, allergens. */
import { hasHours } from "./hours";
import type { Listing } from "./types";

export type CheckItem = { key: "hours" | "booking" | "photos" | "menu" | "allergens"; label: string; done: boolean; detail: string; href: string };

export function checklist(l: Listing): CheckItem[] {
  const base = `/venues/${l.placeId}`;
  const hoursVenue = l.sources.hours?.kind === "venue";
  const hoursOk = hasHours(l.fields.hours) && hoursVenue && !l.stale.includes("hours");
  const menuOk = l.menu.items > 0;
  const allergensOk = menuOk && l.menu.confirmed === l.menu.items;
  return [
    {
      key: "hours",
      label: "Opening hours",
      done: hoursOk,
      detail: !hasHours(l.fields.hours) ? "Not set yet" : !hoursVenue ? "From another source: check and save" : l.stale.includes("hours") ? "Not checked in 30 days" : "Set by you",
      href: `${base}#hours`,
    },
    {
      key: "booking",
      label: "How guests book",
      done: !!l.fields.bookingMethod && l.sources.bookingMethod?.kind === "venue",
      detail: l.fields.bookingMethod ? (l.sources.bookingMethod?.kind === "venue" ? "Set by you" : "From another source: check and save") : "Not set yet",
      href: `${base}#booking`,
    },
    { key: "photos", label: "Photos", done: l.photos.some((p) => p.origin === "venue"), detail: l.photos.some((p) => p.origin === "venue") ? `${l.photos.filter((p) => p.origin === "venue").length} from you` : "Add at least one", href: `${base}#photos` },
    { key: "menu", label: "Menu", done: menuOk, detail: menuOk ? `${l.menu.items} dishes` : "Upload a photo, PDF or link", href: `${base}/menu` },
    {
      key: "allergens",
      label: "Allergens by dish",
      done: allergensOk,
      detail: menuOk ? `${l.menu.confirmed} of ${l.menu.items} confirmed` : "After the menu",
      href: `${base}/menu`,
    },
  ];
}

export const checklistDone = (items: CheckItem[]) => items.filter((i) => i.done).length;
