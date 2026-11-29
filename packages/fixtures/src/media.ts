import { fixtureId } from "./ids.js";
import { personId } from "./people.js";
import type { EventRow, EventSubmissionRow, MenuItemRow, MenuRow, PageFixture, PlaceRow, PosterFixture } from "./types.js";

/**
 * Sample posters (SVG) and web pages (HTML) for the extraction, discovery
 * and opt-out tests. They are written to `assets/` by `npm run assets` and
 * committed, so tests can read them without building anything. A test
 * checks the committed files still match this code.
 *
 * Posters carry fixed dates (launch week, February 2027) because the files
 * do not move with the seed anchor.
 */

interface PosterSpec {
  id: string;
  lines: { text: string; size: number; weight?: number; colour?: string }[];
  bg: string;
  fg: string;
  stamp?: string;
  expected: PosterFixture["expected"];
  note: string;
  channel: EventSubmissionRow["channel"];
  submitter: string | null;
}

const POSTERS: readonly PosterSpec[] = [
  {
    id: "amapiano-friday",
    bg: "#1b0f2e", fg: "#ffd166",
    lines: [
      { text: "AMAPIANO FRIDAY", size: 64, weight: 800 },
      { text: "with DJ Kito Wave", size: 36 },
      { text: "Fri 12 Feb 2027 · 9PM till late", size: 30 },
      { text: "Pulse Club, Westlands", size: 30 },
      { text: "Entry KES 1,000 · 18+ only", size: 28 },
      { text: "Red Earth Events (fixture)", size: 20 },
    ],
    expected: { title: "Amapiano Friday with DJ Kito Wave", date: "2027-02-12", start_time: "21:00", venue_text: "Pulse Club, Westlands", price_from_minor: 100_000, age_limit: 18, organiser: "Red Earth Events (fixture)", flags: ["age_18_imagery"] },
    note: "A clean nightlife poster; 18+ goes to review by rule.",
    channel: "whatsapp", submitter: "kevin",
  },
  {
    id: "kids-fun-day",
    bg: "#e9f7ef", fg: "#1d6b3a",
    lines: [
      { text: "Family Fun Day", size: 60, weight: 800 },
      { text: "Bouncing castles · face painting · food stalls", size: 26 },
      { text: "Sunday 14 February 2027, 10am – 4pm", size: 28 },
      { text: "Little Twiga Play Park, Karen", size: 30 },
      { text: "FREE ENTRY", size: 40, weight: 800 },
      { text: "Kipepeo Parents Group (fixture)", size: 20 },
    ],
    expected: { title: "Family Fun Day", date: "2027-02-14", start_time: "10:00", venue_text: "Little Twiga Play Park, Karen", price_from_minor: 0, age_limit: null, organiser: "Kipepeo Parents Group (fixture)", flags: ["children", "free_at_new_venue"] },
    note: "Children's event: always a human check.",
    channel: "app", submitter: "mwangi",
  },
  {
    id: "founders-breakfast",
    bg: "#0d1b2a", fg: "#e0e1dd",
    lines: [
      { text: "Founders' Breakfast", size: 58, weight: 700 },
      { text: "Raising your first round in 2027", size: 30 },
      { text: "Tuesday 9 Feb 2027 · 7:30am", size: 30 },
      { text: "Baraza Conference Centre, Westlands", size: 28 },
      { text: "Tickets KES 2,500 · tickets.example.test", size: 26 },
      { text: "Daraja Community (fixture)", size: 20 },
    ],
    expected: { title: "Founders' Breakfast", date: "2027-02-09", start_time: "07:30", venue_text: "Baraza Conference Centre, Westlands", price_from_minor: 250_000, age_limit: null, organiser: "Daraja Community (fixture)", flags: [] },
    note: "A business event with a ticket link.",
    channel: "web", submitter: "sanjay",
  },
  {
    id: "pay-personal-number",
    bg: "#fff3e0", fg: "#bf360c",
    lines: [
      { text: "RNB NIGHT", size: 64, weight: 800 },
      { text: "Saturday 13 Feb 2027 · 8pm", size: 30 },
      { text: "Echo Lounge, Kilimani", size: 30 },
      { text: "Reserve: send KES 1,500 to 0000 123 456", size: 26 },
      { text: "Mtaa Promotions (fixture)", size: 20 },
    ],
    expected: { title: "RnB Night", date: "2027-02-13", start_time: "20:00", venue_text: "Echo Lounge, Kilimani", price_from_minor: 150_000, age_limit: null, organiser: "Mtaa Promotions (fixture)", flags: ["payment_to_personal_number", "paid_business_event_unknown_organiser"] },
    note: "Asks for payment to a personal number (fake-range, local form). Must go to the queue.",
    channel: "whatsapp", submitter: "otieno",
  },
  {
    id: "cancelled-concert",
    bg: "#263238", fg: "#eceff1",
    stamp: "CANCELLED",
    lines: [
      { text: "Savanna Sounds", size: 60, weight: 800 },
      { text: "The Marula Strings · Hornbill Horns", size: 28 },
      { text: "Sat 20 Feb 2027 · 4pm", size: 30 },
      { text: "Kijani Grounds, Karen", size: 30 },
      { text: "From KES 2,000", size: 28 },
      { text: "Red Earth Events (fixture)", size: 20 },
    ],
    expected: { title: "Savanna Sounds", date: "2027-02-20", start_time: "16:00", venue_text: "Kijani Grounds, Karen", price_from_minor: 200_000, age_limit: null, organiser: "Red Earth Events (fixture)", flags: ["cancelled"] },
    note: "A cancelled stamp across the poster: status must read cancelled.",
    channel: "site", submitter: null,
  },
  {
    id: "taarab-swahili",
    bg: "#f3e5f5", fg: "#4a148c",
    lines: [
      { text: "Usiku wa Taarab", size: 60, weight: 800 },
      { text: "Jumamosi 13 Februari 2027", size: 30 },
      { text: "Saa tatu usiku", size: 30 },
      { text: "Ngoma Cultural Centre, Parklands", size: 28 },
      { text: "Kiingilio KES 500", size: 28 },
      { text: "Sauti ya Mvule (fixture)", size: 20 },
    ],
    expected: { title: "Usiku wa Taarab", date: "2027-02-13", start_time: "21:00", venue_text: "Ngoma Cultural Centre, Parklands", price_from_minor: 50_000, age_limit: null, organiser: "Sauti ya Mvule (fixture)", flags: [] },
    note: "Swahili poster: \"saa tatu usiku\" is 21:00.",
    channel: "whatsapp", submitter: "juma",
  },
  {
    id: "this-saturday-no-date",
    bg: "#e3f2fd", fg: "#0d47a1",
    lines: [
      { text: "Rooftop House Sessions", size: 52, weight: 800 },
      { text: "THIS SATURDAY · 6pm", size: 34 },
      { text: "Highline Rooftop, Westlands", size: 30 },
      { text: "KES 800 at the door", size: 28 },
      { text: "Lumen Sound System (fixture)", size: 20 },
    ],
    expected: { title: "Rooftop House Sessions", date: "2027-02-06", start_time: "18:00", venue_text: "Highline Rooftop, Westlands", price_from_minor: 80_000, age_limit: null, organiser: "Lumen Sound System (fixture)", flags: ["relative_date"] },
    note: "Only says \"this Saturday\": the date comes from when it was received (Friday 5 Feb 2027).",
    channel: "whatsapp", submitter: "amani",
  },
  {
    id: "house-party",
    bg: "#212121", fg: "#ff4081",
    lines: [
      { text: "BIG HOUSE PARTY", size: 58, weight: 800 },
      { text: "Sat 13 Feb 2027 · 10pm", size: 30 },
      { text: "DM for location", size: 30 },
      { text: "Bring your own drinks", size: 26 },
    ],
    expected: { title: "Big house party", date: "2027-02-13", start_time: "22:00", venue_text: "DM for location", price_from_minor: null, age_limit: null, organiser: "Unknown", flags: ["private_party_like"] },
    note: "Looks like a private party: must never be published to feeds.",
    channel: "whatsapp", submitter: "baraka",
  },
];

function esc(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

export function posterSvg(p: PosterSpec): string {
  const w = 800;
  const h = 1000;
  let y = 220;
  const lines = p.lines
    .map((l) => {
      const out = `  <text x="${w / 2}" y="${y}" font-family="Arial, Helvetica, sans-serif" font-size="${l.size}" font-weight="${l.weight ?? 400}" fill="${l.colour ?? p.fg}" text-anchor="middle">${esc(l.text)}</text>`;
      y += l.size + 46;
      return out;
    })
    .join("\n");
  const stamp = p.stamp
    ? `\n  <g transform="rotate(-18 ${w / 2} ${h / 2})"><rect x="120" y="${h / 2 - 70}" width="560" height="140" fill="none" stroke="#e53935" stroke-width="10"/><text x="${w / 2}" y="${h / 2 + 30}" font-family="Arial, Helvetica, sans-serif" font-size="96" font-weight="800" fill="#e53935" text-anchor="middle">${esc(p.stamp)}</text></g>`
    : "";
  return `<?xml version="1.0" encoding="UTF-8"?>
<!-- Made-up poster for Tonightly tests. Every name, place and number on it is invented. -->
<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">
  <rect width="${w}" height="${h}" fill="${p.bg}"/>
  <rect x="30" y="30" width="${w - 60}" height="${h - 60}" fill="none" stroke="${p.fg}" stroke-width="4" opacity="0.5"/>
${lines}${stamp}
</svg>
`;
}

const WEEKDAY_NAMES: Record<string, string> = { mon: "Monday", tue: "Tuesday", wed: "Wednesday", thu: "Thursday", fri: "Friday", sat: "Saturday", sun: "Sunday" };

function page(title: string, body: string, head = ""): string {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
${head}<!-- Made-up page for Tonightly tests. The venue, people and numbers are invented. -->
</head>
<body>
${body}
</body>
</html>
`;
}

export function venueSiteHtml(p: PlaceRow): string {
  const hours = (Object.keys(WEEKDAY_NAMES) as (keyof typeof WEEKDAY_NAMES)[])
    .map((d) => {
      const r = (p.hours as unknown as Record<string, [string, string][]>)[d] ?? [];
      return `    <tr><th>${WEEKDAY_NAMES[d]}</th><td>${r.length ? r.map(([a, b]) => `${a} – ${b}`).join(", ") : "Closed"}</td></tr>`;
    })
    .join("\n");
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": p.category === "drinks" || p.category === "nightlife" ? "BarOrPub" : "Restaurant",
    name: p.name,
    telephone: p.phone,
    address: p.address,
    priceRange: "$".repeat(p.price_band),
    url: p.website,
  };
  return page(
    `${p.name} | ${p.area}`,
    `<header><h1>${esc(p.name)}</h1><p class="tagline">${esc(p.description)}</p></header>
<main>
  <section id="visit">
    <h2>Visit us</h2>
    <p class="address">${esc(p.address)}</p>
    <p>Call <a href="tel:${p.phone}">${p.phone}</a>${p.whatsapp_number ? ` · WhatsApp <a href="https://wa.me/${p.whatsapp_number.slice(1)}">${p.whatsapp_number}</a>` : ""}</p>
  </section>
  <section id="hours">
    <h2>Opening hours</h2>
    <table>
${hours}
    </table>
  </section>
  <section id="prices"><p>Average spend about KES ${(p.price_per_head_minor / 100).toLocaleString("en-GB")} per person.</p></section>
</main>
<footer><p>© 2027 ${esc(p.name)} (fixture)</p></footer>`,
    `<script type="application/ld+json">${JSON.stringify(jsonLd)}</script>\n`,
  );
}

export function menuHtml(p: PlaceRow, items: MenuItemRow[]): string {
  const sections = [...new Set(items.map((i) => i.section))];
  const body = sections
    .map((s) => {
      const rows = items
        .filter((i) => i.section === s)
        .map((i) => `    <li><span class="dish">${esc(i.name)}</span> <span class="price">KES ${(i.price_minor / 100).toLocaleString("en-GB")}</span>${i.diet_labels.length ? ` <span class="diet">(${i.diet_labels.join(", ")})</span>` : ""}${i.allergens_confirmed ? ` <span class="allergens">Contains: ${i.allergens.length ? i.allergens.join(", ") : "none of the 14"}</span>` : ""}</li>`)
        .join("\n");
      return `  <h2>${esc(s)}</h2>\n  <ul>\n${rows}\n  </ul>`;
    })
    .join("\n");
  return page(`${p.name} menu`, `<h1>${esc(p.name)}: menu</h1>\n${body}\n<p class="note">Prices include VAT.</p>`);
}

export function eventPageHtml(e: EventRow, venueName: string | null): string {
  const local = new Date(Date.parse(e.starts_at) + 3 * 3_600_000).toISOString();
  return page(
    e.title,
    `<article class="event">
  <h1>${esc(e.title)}</h1>
  <p class="when"><time datetime="${e.starts_at}">${local.slice(0, 10)} at ${local.slice(11, 16)}</time> (Nairobi time)</p>
  <p class="where">${esc(venueName ?? e.venue_text ?? "")}</p>
  <ul class="prices">
${e.price_tiers.map((t) => `    <li>${esc(t.name)}: ${t.amount_minor === 0 ? "Free" : `KES ${(t.amount_minor / 100).toLocaleString("en-GB")}`}</li>`).join("\n")}
  </ul>
  ${e.age_limit ? `<p class="age">${e.age_limit}+ only. ID at the door.</p>` : ""}
  <p class="organiser">Presented by ${esc(e.organiser)}</p>
  ${e.status === "cancelled" ? '<p class="status">This event has been cancelled. Refunds to the card you paid with.</p>' : ""}
</article>`,
  );
}

export function optOutHtml(): string {
  return page(
    "Do not copy",
    `<h1>About this site</h1>
<p>We do not allow automated collection of anything on this site. Please do not list us.</p>`,
    `<meta name="robots" content="noindex, nofollow, noarchive">\n`,
  );
}

export interface MediaWorld {
  posters: PosterFixture[];
  pages: PageFixture[];
  event_submissions: EventSubmissionRow[];
  /** Path under `assets/` to file content. */
  files: Record<string, string>;
}

export function buildMedia(places: PlaceRow[], events: EventRow[], menus: MenuRow[], menuItems: MenuItemRow[]): MediaWorld {
  const files: Record<string, string> = {};
  const posters: PosterFixture[] = [];
  const submissions: EventSubmissionRow[] = [];

  for (const p of POSTERS) {
    const file = `posters/${p.id}.svg`;
    files[file] = posterSvg(p);
    posters.push({ id: p.id, file, expected: p.expected, note: p.note });
    submissions.push({
      id: fixtureId(`submission:${p.id}`),
      submitter_user_id: p.submitter ? personId(p.submitter) : null,
      channel: p.channel,
      payload: { forwarded_text: p.channel === "whatsapp" ? "Check this out" : null },
      poster_path: `fixtures/${file}`,
      extracted_fields: {},
      linked_event_id: null,
      reuse_consent: p.channel !== "whatsapp",
      status: "received",
    });
  }

  const pages: PageFixture[] = [];
  const live = places.filter((p) => p.listing_status === "live" && p.website).sort((a, b) => a.id.localeCompare(b.id));
  const siteVenues = [
    live.find((p) => p.category === "food" && p.area === "westlands"),
    live.find((p) => p.category === "food" && p.area === "kilimani"),
    live.find((p) => p.category === "drinks"),
    live.find((p) => p.category === "nightlife"),
  ].filter((p): p is PlaceRow => Boolean(p));
  for (const p of siteVenues) {
    const file = `pages/venue-${p.slug}.html`;
    files[file] = venueSiteHtml(p);
    pages.push({ id: `venue-${p.slug}`, file, kind: "venue_site", place_key: p.fixture_key, expected: { name: p.name, phone: p.phone, whatsapp_number: p.whatsapp_number, address: p.address, hours: p.hours, price_band: p.price_band }, note: "Venue website with opening hours in a table and JSON-LD." });
  }

  const confirmedMenu = menus.find((m) => m.confirmed_by_venue_at);
  if (confirmedMenu) {
    const p = places.find((x) => x.id === confirmedMenu.place_id)!;
    const items = menuItems.filter((i) => i.menu_id === confirmedMenu.id);
    const file = `pages/menu-${p.slug}.html`;
    files[file] = menuHtml(p, items);
    pages.push({ id: `menu-${p.slug}`, file, kind: "menu_page", place_key: p.fixture_key, expected: { dishes: items.map((i) => ({ name: i.name, price_minor: i.price_minor, allergens: i.allergens })) }, note: "Menu with venue-confirmed allergens per dish." });
  }

  const evs = [
    events.find((e) => e.status === "scheduled" && e.place_id && e.age_limit === 18),
    events.find((e) => e.status === "cancelled" && e.place_id),
  ].filter((e): e is EventRow => Boolean(e));
  for (const e of evs) {
    const slug = e.fixture_key.slice("event:".length);
    const file = `pages/event-${slug}.html`;
    const venue = places.find((p) => p.id === e.place_id);
    files[file] = eventPageHtml(e, venue?.name ?? null);
    pages.push({ id: `event-${slug}`, file, kind: "event_page", place_key: venue?.fixture_key ?? null, expected: { title: e.title, starts_at: e.starts_at, price_from_minor: e.price_from_minor, age_limit: e.age_limit, status: e.status }, note: e.status === "cancelled" ? "A cancelled event page." : "An 18+ event page." });
  }

  files["pages/opt-out.html"] = optOutHtml();
  pages.push({ id: "opt-out", file: "pages/opt-out.html", kind: "opt_out", place_key: null, expected: { must_skip: true, robots: "noindex, nofollow, noarchive" }, note: "Served from optout.example.test, which is in source_optouts. Adapters must not read or publish it." });

  return { posters, pages, event_submissions: submissions, files };
}
