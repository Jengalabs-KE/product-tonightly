import { fixtureId, phoneHash } from "./ids.js";
import { fakePhone } from "./phones.js";
import { NAIROBI, areaId } from "./reference.js";
import type { Rng } from "./rng.js";
import { fromAnchor, type Clock } from "./time.js";
import type {
  ConsentRow,
  CrewMemberRow,
  CrewRow,
  FollowRow,
  Persona,
  StaffRoleRow,
  TasteProfileRow,
  UserProfileRow,
  UserRow,
  UserSensitiveRow,
} from "./types.js";

/**
 * The 30 made-up people. First names only (the data model keeps a first
 * name), invented, and every phone number is from the fake range. Each one
 * exists to exercise a rule: a diet, an allergy, a budget, an age gate, a
 * role. The `why` line says which.
 */
export interface PersonSeed {
  key: string;
  first_name: string;
  why: string;
  kind: "member" | "guest";
  persona: Persona;
  home: string;
  starts: string[];
  diet: string[];
  faith: string[];
  allergies: string[];
  intolerances: string[];
  /** Usual spend per head in KES. */
  spend: number;
  born: string;
  language: "en" | "sw";
  likes: Record<string, number>;
  status?: "active" | "suspended";
  staff?: StaffRoleRow["role"];
}

export const PEOPLE: readonly PersonSeed[] = [
  { key: "amani", first_name: "Amani", why: "Main organiser for demos; no limits", kind: "member", persona: "young_professional", home: "westlands", starts: ["westlands"], diet: [], faith: [], allergies: [], intolerances: [], spend: 2_500, born: "1996-04-12", language: "en", likes: { drinks: 0.8, nightlife: 0.7, food: 0.6, rooftop: 0.6 } },
  { key: "wanjiru", first_name: "Wanjiru", why: "Vegetarian with a peanut allergy", kind: "member", persona: "young_professional", home: "kilimani", starts: ["kilimani", "cbd"], diet: ["vegetarian"], faith: [], allergies: ["peanut"], intolerances: [], spend: 2_000, born: "1997-09-03", language: "en", likes: { food: 0.9, culture: 0.5, cosy: 0.6 } },
  { key: "otieno", first_name: "Otieno", why: "Tight budget, lives far (South B/C), loves the football", kind: "member", persona: "young_professional", home: "south-b-c", starts: ["south-b-c"], diet: [], faith: [], allergies: [], intolerances: [], spend: 1_500, born: "1995-01-22", language: "en", likes: { drinks: 0.7, "sports-screens": 0.9, food: 0.4 } },
  { key: "achieng", first_name: "Achieng", why: "Vegan with a sesame allergy", kind: "member", persona: "young_professional", home: "lavington", starts: ["lavington"], diet: ["vegan"], faith: [], allergies: ["sesame"], intolerances: [], spend: 3_000, born: "1994-07-30", language: "en", likes: { food: 0.8, wellness: 0.6, garden: 0.5 } },
  { key: "farah", first_name: "Farah", why: "Halal and no alcohol", kind: "member", persona: "young_professional", home: "parklands", starts: ["parklands"], diet: ["halal"], faith: ["no_alcohol"], allergies: [], intolerances: [], spend: 2_500, born: "1998-11-15", language: "en", likes: { food: 0.9, family: 0.3, "weekend-brunch": 0.7 } },
  { key: "priya", first_name: "Priya", why: "Hindu vegetarian, lactose intolerant (intolerance, not allergy)", kind: "member", persona: "young_professional", home: "parklands", starts: ["parklands", "westlands"], diet: ["hindu_vegetarian"], faith: [], allergies: [], intolerances: ["lactose"], spend: 2_000, born: "1996-02-08", language: "en", likes: { food: 0.8, culture: 0.6 } },
  { key: "kamau", first_name: "Kamau", why: "High budget, shellfish allergy, business dinners", kind: "member", persona: "founder_or_executive", home: "karen", starts: ["karen", "westlands"], diet: [], faith: [], allergies: ["shellfish"], intolerances: [], spend: 8_000, born: "1982-05-19", language: "en", likes: { food: 0.8, business: 0.9, fancy: 0.7 } },
  { key: "njeri", first_name: "Njeri", why: "Pescatarian, gluten allergy (coeliac)", kind: "member", persona: "founder_or_executive", home: "kileleshwa", starts: ["kileleshwa"], diet: ["pescatarian"], faith: [], allergies: ["gluten"], intolerances: [], spend: 3_500, born: "1988-12-01", language: "en", likes: { food: 0.7, wellness: 0.7, hospitality: 0.6 } },
  { key: "baraka", first_name: "Baraka", why: "Student, very low budget", kind: "member", persona: "student", home: "cbd", starts: ["cbd"], diet: [], faith: [], allergies: [], intolerances: [], spend: 800, born: "2004-03-14", language: "sw", likes: { nightlife: 0.8, "street-food": 0.8, free: 0.9 } },
  { key: "zawadi", first_name: "Zawadi", why: "Student, tree nut allergy", kind: "member", persona: "student", home: "cbd", starts: ["cbd", "parklands"], diet: [], faith: [], allergies: ["tree_nut"], intolerances: [], spend: 700, born: "2005-06-25", language: "en", likes: { culture: 0.7, food: 0.6, free: 0.8 } },
  { key: "mwangi", first_name: "Mwangi", why: "Family persona, plans with kids", kind: "member", persona: "family", home: "karen", starts: ["karen"], diet: [], faith: [], allergies: [], intolerances: [], spend: 2_000, born: "1985-08-09", language: "en", likes: { family: 0.9, "kids-welcome": 0.9, food: 0.5 } },
  { key: "halima", first_name: "Halima", why: "Halal, no pork, egg allergy", kind: "member", persona: "family", home: "south-b-c", starts: ["south-b-c"], diet: ["halal", "no_pork"], faith: [], allergies: ["egg"], intolerances: [], spend: 1_800, born: "1990-10-10", language: "sw", likes: { food: 0.8, family: 0.7 } },
  { key: "kevin", first_name: "Kevin", why: "Party host; clubs and late nights", kind: "member", persona: "young_professional", home: "kilimani", starts: ["kilimani"], diet: [], faith: [], allergies: [], intolerances: [], spend: 4_000, born: "1997-12-24", language: "en", likes: { nightlife: 0.95, drinks: 0.8, dancing: 0.9 } },
  { key: "imani", first_name: "Imani", why: "No alcohol by faith; mixes with drinking groups", kind: "member", persona: "young_professional", home: "gigiri", starts: ["gigiri"], diet: [], faith: ["no_alcohol"], allergies: [], intolerances: [], spend: 2_500, born: "1993-03-03", language: "en", likes: { food: 0.7, culture: 0.6, "alcohol-free": 0.8 } },
  { key: "lucas", first_name: "Lucas", why: "Visitor staying in a hotel, English only", kind: "member", persona: "visitor", home: "gigiri", starts: ["gigiri"], diet: [], faith: [], allergies: [], intolerances: [], spend: 6_000, born: "1987-07-07", language: "en", likes: { hospitality: 0.8, getaways: 0.9, food: 0.7 } },
  { key: "sanjay", first_name: "Sanjay", why: "Jain diet (strictest vegetarian rule)", kind: "member", persona: "founder_or_executive", home: "parklands", starts: ["parklands"], diet: ["jain"], faith: [], allergies: [], intolerances: [], spend: 2_500, born: "1984-01-30", language: "en", likes: { food: 0.7, business: 0.8 } },
  { key: "esther", first_name: "Esther", why: "Kosher visitor (a rare rule)", kind: "member", persona: "visitor", home: "gigiri", starts: ["gigiri", "westlands"], diet: ["kosher"], faith: [], allergies: [], intolerances: [], spend: 5_000, born: "1979-04-04", language: "en", likes: { culture: 0.8, food: 0.6 } },
  { key: "juma", first_name: "Juma", why: "Swahili first, fish allergy, low budget", kind: "member", persona: "young_professional", home: "south-b-c", starts: ["south-b-c", "cbd"], diet: [], faith: [], allergies: ["fish"], intolerances: [], spend: 1_000, born: "1999-05-05", language: "sw", likes: { "nyama-choma": 0.9, drinks: 0.6, "sports-screens": 0.7 } },
  { key: "nyokabi", first_name: "Nyokabi", why: "Vegetarian, big taste for new places", kind: "member", persona: "young_professional", home: "westlands", starts: ["westlands"], diet: ["vegetarian"], faith: [], allergies: [], intolerances: [], spend: 3_000, born: "1995-09-19", language: "en", likes: { new: 0.9, food: 0.8, drinks: 0.6 } },
  { key: "tumaini", first_name: "Tumaini", why: "Under 18: must never be offered an 18+ venue", kind: "member", persona: "student", home: "kileleshwa", starts: ["kileleshwa"], diet: [], faith: [], allergies: [], intolerances: [], spend: 600, born: "2009-08-20", language: "en", likes: { family: 0.6, food: 0.7, culture: 0.5 } },
  { key: "dennis", first_name: "Dennis", why: "Web guest: joins a Plan from a link, no app", kind: "guest", persona: "young_professional", home: "kilimani", starts: ["kilimani"], diet: [], faith: [], allergies: [], intolerances: [], spend: 2_000, born: "1996-06-06", language: "en", likes: {} },
  { key: "grace", first_name: "Grace", why: "Web guest who is vegan", kind: "guest", persona: "young_professional", home: "westlands", starts: ["westlands"], diet: ["vegan"], faith: [], allergies: [], intolerances: [], spend: 2_500, born: "1998-02-14", language: "en", likes: {} },
  { key: "moses", first_name: "Moses", why: "Venue owner with a verified claim", kind: "member", persona: "founder_or_executive", home: "kilimani", starts: ["kilimani"], diet: [], faith: [], allergies: [], intolerances: [], spend: 3_000, born: "1980-11-11", language: "en", likes: { food: 0.8 } },
  { key: "aisha", first_name: "Aisha", why: "Bar manager with a verified claim", kind: "member", persona: "young_professional", home: "westlands", starts: ["westlands"], diet: ["halal"], faith: [], allergies: [], intolerances: [], spend: 2_500, born: "1991-01-01", language: "en", likes: { drinks: 0.6 } },
  { key: "peter", first_name: "Peter", why: "Venue host whose claim is still pending", kind: "member", persona: "young_professional", home: "cbd", starts: ["cbd"], diet: [], faith: [], allergies: [], intolerances: [], spend: 1_500, born: "1994-04-24", language: "en", likes: { nightlife: 0.6 } },
  { key: "rehema", first_name: "Rehema", why: "Staff: curator (verification queue)", kind: "member", persona: "young_professional", home: "kileleshwa", starts: ["kileleshwa"], diet: [], faith: [], allergies: [], intolerances: [], spend: 2_000, born: "1992-02-02", language: "sw", likes: { culture: 0.6 }, staff: "curator" },
  { key: "tom", first_name: "Tom", why: "Staff: moderator", kind: "member", persona: "young_professional", home: "lavington", starts: ["lavington"], diet: [], faith: [], allergies: [], intolerances: [], spend: 2_000, born: "1990-03-03", language: "en", likes: { food: 0.5 }, staff: "moderator" },
  { key: "wairimu", first_name: "Wairimu", why: "Staff: ops (bookings desk, takedowns)", kind: "member", persona: "young_professional", home: "westlands", starts: ["westlands"], diet: [], faith: [], allergies: [], intolerances: [], spend: 2_000, born: "1993-06-16", language: "en", likes: { drinks: 0.5 }, staff: "ops" },
  { key: "jabari", first_name: "Jabari", why: "Staff: founder role in the admin console (an invented person)", kind: "member", persona: "founder_or_executive", home: "lavington", starts: ["lavington"], diet: [], faith: [], allergies: [], intolerances: [], spend: 4_000, born: "1986-09-09", language: "en", likes: { food: 0.7 }, staff: "founder" },
  { key: "sifa", first_name: "Sifa", why: "Suspended account (fake-review pattern) for moderation tests", kind: "member", persona: "young_professional", home: "cbd", starts: ["cbd"], diet: [], faith: [], allergies: [], intolerances: [], spend: 1_500, born: "1999-09-29", language: "en", likes: { food: 0.5 }, status: "suspended" },
];

export function personId(key: string): string {
  return fixtureId(`person:${key}`);
}

export function personSeed(key: string): PersonSeed {
  const p = PEOPLE.find((x) => x.key === key);
  if (!p) throw new Error(`no fixture person "${key}"`);
  return p;
}

export function ageOn(born: string, onDate: string): number {
  const [by, bm, bd] = born.split("-").map(Number) as [number, number, number];
  const [y, m, d] = onDate.split("-").map(Number) as [number, number, number];
  return y - by - (m < bm || (m === bm && d < bd) ? 1 : 0);
}

export interface PeopleWorld {
  users: UserRow[];
  user_profiles: UserProfileRow[];
  user_sensitive: UserSensitiveRow[];
  taste_profiles: TasteProfileRow[];
  consents: ConsentRow[];
  staff_roles: StaffRoleRow[];
  follows: FollowRow[];
  crews: CrewRow[];
  crew_members: CrewMemberRow[];
}

/** The six Crews. The first key is the Crew admin. */
export const CREWS: readonly { key: string; name: string; members: string[]; repeat: string | null; why: string }[] = [
  { key: "friday-crew", name: "Friday Crew", members: ["amani", "wanjiru", "otieno", "achieng", "kevin", "nyokabi"], repeat: "FREQ=WEEKLY;BYDAY=FR", why: "The main demo group; mixed diets and one peanut allergy" },
  { key: "campus-squad", name: "Campus Squad", members: ["baraka", "zawadi", "tumaini", "juma"], repeat: null, why: "Low budgets and one member under 18" },
  { key: "parklands-table", name: "Parklands Table", members: ["farah", "priya", "sanjay", "halima"], repeat: null, why: "Halal, Hindu vegetarian, Jain and no pork in one group" },
  { key: "board-dinner", name: "Board Dinner", members: ["kamau", "njeri", "lucas", "esther", "imani"], repeat: "FREQ=MONTHLY;BYDAY=-1TH", why: "High budgets; kosher, coeliac, shellfish, no alcohol" },
  { key: "karen-parents", name: "Karen Parents", members: ["mwangi", "achieng", "imani", "halima"], repeat: null, why: "Family outings with kids" },
  { key: "office-afterwork", name: "Office Afterwork", members: ["kevin", "otieno", "nyokabi", "juma", "wanjiru", "farah", "priya", "baraka"], repeat: "FREQ=WEEKLY;BYDAY=TH", why: "A large group of eight from different areas" },
];

export function crewId(key: string): string {
  return fixtureId(`crew:${key}`);
}

export function buildPeople(rng: Rng, clock: Clock): PeopleWorld {
  const today = fromAnchor(clock, 0).slice(0, 10);
  const users: UserRow[] = [];
  const profiles: UserProfileRow[] = [];
  const sensitive: UserSensitiveRow[] = [];
  const tastes: TasteProfileRow[] = [];
  const consents: ConsentRow[] = [];
  const staff: StaffRoleRow[] = [];

  PEOPLE.forEach((p, i) => {
    const id = personId(p.key);
    const phone = fakePhone("person", i + 1);
    users.push({
      id,
      fixture_key: `person:${p.key}`,
      auth_id: `fixture-auth-${p.key}`,
      kind: p.kind,
      first_name: p.first_name,
      photo_path: p.kind === "member" ? `avatars/fixture/${p.key}.svg` : null,
      city_id: NAIROBI.id,
      phone,
      phone_hash: phoneHash(phone),
      email: p.kind === "member" && rng.chance(0.5) ? `${p.key}@example.test` : null,
      declared_18_plus: ageOn(p.born, today) >= 18,
      language: p.language,
      trust_score: p.status === "suspended" ? 0.1 : Math.round((0.5 + rng.next() * 0.5) * 100) / 100,
      status: p.status ?? "active",
    });
    profiles.push({
      user_id: id,
      bio: p.kind === "member" ? p.why.split(";")[0]!.replace(/^Staff: /, "Team: ") : "",
      favourite_cuisine: p.diet.includes("vegan") ? "Plant-based" : p.likes["nyama-choma"] ? "Nyama choma" : rng.pick(["Swahili", "Ethiopian", "Indian", "Italian", "Kenyan home cooking", null]),
      home_area_id: areaId(p.home),
      persona: p.persona,
      privacy: {
        visits: rng.pick(["friends", "crews", "only_me"] as const),
        takes: rng.chance(0.85) ? "public" : "friends",
        plans: "crews",
        hide_from_search: p.key === "esther",
      },
    });
    const hasSensitive = p.diet.length + p.faith.length + p.allergies.length + p.intolerances.length > 0;
    sensitive.push({
      user_id: id,
      allergies: p.allergies,
      intolerances: p.intolerances,
      diet: p.diet,
      faith_rules: p.faith,
      date_of_birth: p.born,
      usual_start_area_ids: p.starts.map(areaId),
      usual_spend_per_head_minor: p.spend * 100,
    });
    tastes.push({
      user_id: id,
      taste: p.likes,
      category_weights: Object.fromEntries(Object.entries(p.likes).filter(([k]) => /^[a-z]+$/.test(k) && k.length > 3)),
      top_tags: Object.keys(p.likes).filter((k) => k.includes("-")).slice(0, 5),
      source: rng.chance(0.6) ? "learned" : "onboarding",
      personalisation_on: p.key !== "esther",
    });
    const at = fromAnchor(clock, -rng.int(10, 200));
    const surface = p.kind === "guest" ? "web" : "app";
    const grant = (type: ConsentRow["type"], granted = true, offset = 0) =>
      consents.push({ id: fixtureId(`consent:${p.key}:${type}:${offset}`), user_id: id, type, granted, wording_version: "2027-01", at: offset ? fromAnchor(clock, -offset) : at, surface });
    grant("notifications");
    if (hasSensitive) grant("sensitive_profile");
    if (p.kind === "member" && rng.chance(0.7)) grant("location");
    if (p.kind === "member" && rng.chance(0.4)) grant("contacts");
    if (rng.chance(0.6)) grant("whatsapp_reminders");
    grant("personalisation", p.key !== "esther");
    if (p.key === "otieno") grant("location", false, 2); // granted, then withdrawn: tests consent withdrawal
    if (p.staff) staff.push({ id: fixtureId(`staff:${p.key}`), user_id: id, role: p.staff });
  });

  const crews: CrewRow[] = [];
  const crewMembers: CrewMemberRow[] = [];
  for (const c of CREWS) {
    crews.push({ id: crewId(c.key), fixture_key: `crew:${c.key}`, name: c.name, created_by: personId(c.members[0]!), city_id: NAIROBI.id, repeat_rule: c.repeat });
    c.members.forEach((m, j) =>
      crewMembers.push({
        id: fixtureId(`crewmember:${c.key}:${m}`),
        crew_id: crewId(c.key),
        user_id: personId(m),
        role: j === 0 ? "admin" : "member",
        joined: fromAnchor(clock, -rng.int(30, 300)),
        // Otieno lost the last few votes in the Friday Crew, so he carries a fairness credit.
        fairness_credit: c.key === "friday-crew" && m === "otieno" ? 0.15 : 0,
      }),
    );
  }

  // Follows: members follow some people in their Crews and a few outside.
  const follows: FollowRow[] = [];
  const seen = new Set<string>();
  const members = PEOPLE.filter((p) => p.kind === "member" && !p.staff);
  for (const c of CREWS) {
    for (const a of c.members) for (const b of c.members) {
      if (a !== b && rng.chance(0.6) && !seen.has(`${a}>${b}`)) {
        seen.add(`${a}>${b}`);
        follows.push({ id: fixtureId(`follow:${a}:${b}`), follower_id: personId(a), followed_id: personId(b) });
      }
    }
  }
  for (const a of members) {
    const b = rng.pick(members);
    if (a.key !== b.key && !seen.has(`${a.key}>${b.key}`)) {
      seen.add(`${a.key}>${b.key}`);
      follows.push({ id: fixtureId(`follow:${a.key}:${b.key}`), follower_id: personId(a.key), followed_id: personId(b.key) });
    }
  }

  return { users, user_profiles: profiles, user_sensitive: sensitive, taste_profiles: tastes, consents, staff_roles: staff, follows, crews, crew_members: crewMembers };
}
