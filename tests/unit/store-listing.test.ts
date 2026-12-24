import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const ROOT = fileURLToPath(new URL("../../", import.meta.url));
const DOC = readFileSync(`${ROOT}docs/store/listing.md`, "utf8");

/** Every copy field: key, limit, unit and whether it may be a TO CONFIRM line. */
interface Field {
  key: string;
  limit?: number;
  bytes?: boolean;
  confirmOk?: boolean;
}

const APPLE: Field[] = [
  { key: "apple.name", limit: 30 },
  { key: "apple.subtitle", limit: 30 },
  { key: "apple.promo", limit: 170 },
  { key: "apple.description", limit: 4000 },
  { key: "apple.keywords", limit: 100, bytes: true },
  { key: "apple.whatsnew", limit: 4000 },
  { key: "apple.category" },
  { key: "apple.support_url", confirmOk: true },
  { key: "apple.marketing_url", confirmOk: true },
  { key: "apple.privacy_url" },
];

const GOOGLE: Field[] = [
  { key: "google.title", limit: 30 },
  { key: "google.short", limit: 80 },
  { key: "google.full", limit: 4000 },
  { key: "google.release_notes", limit: 500 },
  { key: "google.category" },
  { key: "google.contact_email", confirmOk: true },
  { key: "google.website", confirmOk: true },
  { key: "google.privacy_url" },
  { key: "google.deletion_url" },
];

const REVIEW: Field[] = [{ key: "review.notes" }];
const ALL = [...APPLE, ...GOOGLE, ...REVIEW];

/** Reads the code block under `#### [key]`. Throws when the marker or the block is missing. */
function readField(doc: string, key: string): string {
  const lines = doc.split("\n");
  const at = lines.findIndex((l) => l.trim() === `#### [${key}]`);
  if (at < 0) throw new Error(`field marker missing: #### [${key}]`);
  let i = at + 1;
  while (i < lines.length && lines[i]!.trim() === "") i++;
  if (!lines[i]?.startsWith("```")) throw new Error(`no code block under #### [${key}]`);
  const body: string[] = [];
  for (i += 1; i < lines.length && !lines[i]!.startsWith("```"); i++) body.push(lines[i]!);
  if (i >= lines.length) throw new Error(`code block not closed under #### [${key}]`);
  return body.join("\n").trim();
}

/** Text of a `## ` section, up to the next `## ` heading. Throws when absent. */
function section(doc: string, startsWith: string): string {
  const lines = doc.split("\n");
  const at = lines.findIndex((l) => l.startsWith("## ") && l.slice(3).startsWith(startsWith));
  if (at < 0) throw new Error(`section missing: ## ${startsWith}`);
  let end = lines.length;
  for (let i = at + 1; i < lines.length; i++) if (lines[i]!.startsWith("## ")) { end = i; break; }
  return lines.slice(at, end).join("\n");
}

/** Subsection text starting at a `### ` heading, up to the next `##` or `###` heading. */
function subsection(text: string, startsWith: string): string {
  const lines = text.split("\n");
  const at = lines.findIndex((l) => l.startsWith("### ") && l.slice(4).startsWith(startsWith));
  if (at < 0) throw new Error(`subsection missing: ### ${startsWith}`);
  let end = lines.length;
  for (let i = at + 1; i < lines.length; i++) if (/^#{2,3} /.test(lines[i]!)) { end = i; break; }
  return lines.slice(at, end).join("\n");
}

function tableRows(text: string): string[][] {
  return text
    .split("\n")
    .filter((l) => l.trim().startsWith("|"))
    .map((l) => l.trim().replace(/^\|/, "").replace(/\|$/, "").split("|").map((c) => c.trim()))
    .filter((cells) => !cells.every((c) => /^-+$/.test(c)))
    .slice(1); // header row
}

const EMOJI = /\p{Extended_Pictographic}/u;

/** Prose fields: every sentence in them is a claim, so each is checked. */
const CLAIM_FIELDS = [
  "apple.subtitle",
  "apple.promo",
  "apple.description",
  "apple.whatsnew",
  "google.short",
  "google.full",
  "google.release_notes",
  "review.notes",
];

/** Copy fields checked only against BANNED (name, title) or per comma-separated keyword. */
const NAME_FIELDS = ["apple.name", "google.title"];
const KEYWORD_FIELDS = ["apple.keywords"];

/**
 * Whole sentence (lower case, no final punctuation) -> the feature rows it relies on. Every row must be `works`.
 * Exact match only: any added or changed word fails. Add the exact new sentence here, never loosen to a pattern.
 */
const CLAIM_ROWS = new Map<string, string[]>([
  ["pick tonight's plan with your group", ["F02"]],
  ["suggest places, vote together and ask tilly, our ai helper, for ideas in nairobi", ["F03", "F08"]],
  ["start a plan, share one link with your friends, and let everyone suggest a place", ["F02", "F03"]],
  ["then vote together, by list or by swiping", ["F03"]],
  ["when the votes are in, you have a plan", ["F03"]],
  ["start a plan for dinner, drinks, an event or a night out", ["F02"]],
  ["share a link so friends can join and say what time suits them", ["F02"]],
  ["suggest places and events", ["F03"]],
  ["everyone votes", ["F03"]],
  ["chat inside the plan", ["F04"]],
  ["explore places and events around nairobi", ["F05"]],
  ["search for a place or an event", ["F05"]],
  ["save places and events for later", ["F06"]],
  ["read takes", ["F07"]],
  ["short reviews from people on plansy", ["F07"]],
  ["a visited mark shows who checked in", ["F07"]],
  ["tilly is our ai helper", ["F08"]],
  ["type what you want, like \"rooftop for six on friday, halal\", and tilly suggests places and events", ["F08"]],
  ["tilly is an ai and can be wrong, so check details such as prices, times and age limits with the venue before you go", ["F08"]],
  ["what you type to tilly is sent to a third-party ai service to get an answer", ["F08"]],
  ["tap \"we're here\" so your group knows you arrived", ["F09"]],
  ["tap \"home safe\" when you get home", ["F09"]],
  ["square up", ["F10"]],
  ["work out who owes what for the bill", ["F10"]],
  ["write a take about where you went, so friends know what to expect", ["F07"]],
  ["you sign in with a code sent to your phone", ["F01"]],
  ["start a plan and share a link with your friends", ["F02"]],
  ["suggest places and events, then vote by list or by swiping", ["F03"]],
  ["explore and search places and events around nairobi, and save the ones you like", ["F05", "F06"]],
  ["ask tilly, our ai helper, for ideas by typing", ["F08"]],
  ["share takes", ["F07"]],
  ["short reviews of where you went", ["F07"]],
  ["on the night, tap \"we're here\" and \"home safe\", and square up the bill", ["F09", "F10"]],
  ["pick tonight's plan with friends", ["F02"]],
  ["suggest places, vote and go out together", ["F03"]],
  ["start a plan, share a link, suggest places, vote, chat, explore and search places and events around nairobi, ask tilly for ideas, share takes, and square up the bill", ["F02", "F03", "F04", "F05", "F07", "F08", "F10"]],
  ["friends start a plan, suggest places, vote and chat", ["F02", "F03", "F04"]],
  ["people can also explore places and events, read and write short reviews called takes, ask an ai helper called tilly for ideas, and on the night tap \"we're here\" and \"home safe\" and square up the bill", ["F05", "F07", "F08", "F09", "F10"]],
  ["sign-in is by a code sent by sms to a phone number", ["F01"]],
  ["tilly is an ai", ["F08"]],
  ["what a person types to tilly is sent to a third-party ai service", ["F08"]],
  ["people can report a take, a comment or a person from the app", ["F20"]],
]);

/** Section headings and labels used today. Skipped only on an exact, case-sensitive match, after the banned check. */
const SKIP_LINES = new Set([
  "PLAN TOGETHER", "FIND SOMETHING GOOD", "ASK TILLY", "ON THE NIGHT", "AFTER", "GOOD TO KNOW",
  "Reviewer login", "Account deletion", "Tilly", "User content", "Back end",
]);

/** True sentences with no feature row. Exact match after normalising. Never loosen a pattern: add the sentence here. */
const ALLOW = new Set([
  "what are we doing tonight?",
  "plansy helps your group decide.",
  "plansy helps a group decide what to do tonight.",
  "decide tonight with friends",
  "welcome to plansy, the first version.",
  "plansy asks before it uses your location.",
  "you can say no and still use the app.",
  "plansy is for people aged 13 and over.",
  "if you're under 18, use it with a parent's or guardian's permission.",
  "launching first in nairobi, kenya.",
  "plansy is not the venue.",
  "prices, times, door rules and bookings are the venue's.",
  "there is no password and no google or apple sign-in in this version.",
  "plansy takes no payments in this version.",
  "bookings, tickets and prices are with the venue.",
]);

/** Claims the app cannot back. Run on every sentence that is not allow-listed. */
const BANNED: RegExp[] = [
  /\bbook/, /deposit/, /\bpay/, /\bbuy\b|ticket/, /voice/, /find friends/, /contacts/,
  /\bdelete\b|delete your account/, /sign in with (google|apple)|google sign|apple sign/, /kiswahili/, /reminders/,
  /feedback|tell us|what you think|we read/, /agree|consent/, /who went|people who went/, /location/,
  /\breserv/, /\btables?\b/, /live maps?/, /swahili|sheng/, /m-pesa|mpesa/, /checked by|reviewed by|moderat/,
];

const norm = (s: string) => s.toLowerCase().replace(/\s+/g, " ").trim().replace(/[.!?]+$/, "").replace(/\s*\($/, "");

/** Cuts `TO CONFIRM: ...` up to the end of its sentence. The text before it is still checked. */
function stripConfirm(text: string): string {
  return text.replace(/TO CONFIRM:[^.\n]*\.?/g, "");
}

/** Every piece of text to check: each sentence, and each part either side of a colon. Nothing is dropped here. */
function sentences(text: string): string[] {
  return stripConfirm(text)
    .split("\n")
    .flatMap((l) => l.trim().replace(/^- /, "").split(/(?<=[.!?])\s+/))
    .flatMap((s) => s.split(/:(?:\s+|$)/))
    .map((s) => s.trim().replace(/\s*\($/, ""))
    .filter((s) => s.length > 0 && s !== "(" && s !== ":");
}

const ALLOW_NORM = new Set([...ALLOW].map(norm));

/** Returns one problem per bad sentence. Empty means clean. */
function checkCopy(fields: Map<string, string>, status: Map<string, string>): string[] {
  const problems: string[] = [];
  for (const [key, text] of fields) {
    // Name, title and keywords: the banned list on each piece.
    if (NAME_FIELDS.includes(key) || KEYWORD_FIELDS.includes(key)) {
      const parts = KEYWORD_FIELDS.includes(key) ? text.split(",") : [text];
      for (const p of parts) {
        const hit = BANNED.find((b) => b.test(p.toLowerCase()));
        if (hit) problems.push(`${key}: banned claim ${hit} in "${p.trim()}"`);
      }
      continue;
    }
    for (const raw of sentences(text)) {
      const s = norm(raw);
      if (ALLOW_NORM.has(s)) continue;
      const hit = BANNED.find((b) => b.test(s));
      if (hit) {
        problems.push(`${key}: banned claim ${hit} in "${raw}"`);
        continue;
      }
      if (SKIP_LINES.has(raw.replace(/[.!?]+$/, ""))) continue;
      const ids = CLAIM_ROWS.get(s);
      if (!ids) {
        problems.push(`${key}: no feature row or allow-list entry for "${raw}"`);
        continue;
      }
      for (const id of ids) if (status.get(id) !== "works") problems.push(`${key}: "${raw}" relies on ${id}, which is not works`);
    }
  }
  return problems;
}

describe("reading code", () => {
  it("fails when a marker is missing", () => {
    expect(() => readField(DOC, "apple.nonexistent")).toThrow(/marker missing/);
    expect(() => readField("#### [x]\n\ntext only", "x")).toThrow(/no code block/);
  });
});

describe("store copy fields", () => {
  const texts = new Map<string, string>();
  for (const f of ALL) {
    it(`${f.key} is present and not empty`, () => {
      const t = readField(DOC, f.key);
      texts.set(f.key, t);
      expect(t.length).toBeGreaterThan(0);
    });
  }

  for (const f of ALL.filter((x) => x.limit)) {
    it(`${f.key} is within ${f.limit} ${f.bytes ? "bytes" : "characters"}`, () => {
      const t = readField(DOC, f.key);
      const n = f.bytes ? Buffer.byteLength(t, "utf8") : [...t].length;
      expect(n).toBeLessThanOrEqual(f.limit!);
    });
  }

  it("values that only Nilay can give are marked TO CONFIRM, nothing else is a blank", () => {
    for (const f of ALL) {
      const t = readField(DOC, f.key);
      if (/TO CONFIRM/.test(t) && !f.confirmOk && !f.key.startsWith("review.")) {
        throw new Error(`${f.key} is TO CONFIRM but may not be`);
      }
    }
  });

  it("URLs use the intended paths", () => {
    expect(readField(DOC, "apple.privacy_url")).toBe("<site>/privacy/app/");
    expect(readField(DOC, "google.privacy_url")).toBe("<site>/privacy/app/");
    expect(readField(DOC, "google.deletion_url")).toBe("<site>/delete-account");
  });

  it("names, titles and subtitle have no emoji", () => {
    for (const k of ["apple.name", "apple.subtitle", "google.title"]) {
      expect(EMOJI.test(readField(DOC, k)), k).toBe(false);
    }
  });

  it("the keywords have no competitor or trademark names and no spaces after commas", () => {
    const kw = readField(DOC, "apple.keywords");
    expect(kw).not.toMatch(/, /);
    const banned = ["uber", "google", "apple", "instagram", "whatsapp", "tiktok", "facebook", "airbnb", "yelp", "tripadvisor", "opentable", "eventbrite", "tonightly", "respia", "plansy"];
    for (const w of kw.toLowerCase().split(",")) expect(banned, w).not.toContain(w);
  });

  it("store copy has no 'coming soon' or 'opens soon'", () => {
    for (const f of ALL) {
      expect(readField(DOC, f.key), f.key).not.toMatch(/coming soon|open(s)? soon/i);
    }
  });

  it("store copy has no old product names", () => {
    for (const f of ALL) {
      expect(readField(DOC, f.key), f.key).not.toMatch(/tonightly|respia/i);
    }
  });

  it("store copy names no Claude or other AI tool vendor", () => {
    for (const f of ALL) expect(readField(DOC, f.key), f.key).not.toMatch(/claude|anthropic/i);
  });
});

describe("feature table", () => {
  const rows = tableRows(section(DOC, "1. What the app really does today"));

  it("has rows, each with an ID, a status and a claim column", () => {
    expect(rows.length).toBeGreaterThanOrEqual(10);
    for (const r of rows) {
      expect(r).toHaveLength(5);
      expect(["works", "opens soon", "stub"], r[0]).toContain(r[2]);
      expect(["yes", "no"], r[0]).toContain(r[3]);
    }
  });

  it("claims a feature in store copy only when its status is works", () => {
    const claimed = rows.filter((r) => r[3] === "yes");
    expect(claimed.length).toBeGreaterThan(0);
    for (const r of claimed) expect(r[2], r[0]).toBe("works");
  });

  it("every row cites at least one file and each cited path exists", () => {
    for (const r of rows) {
      const paths = [...r[4]!.matchAll(/`([^`]+)`/g)].map((m) => m[1]!);
      expect(paths.length, r[0]).toBeGreaterThan(0);
      for (const p of paths) expect(existsSync(`${ROOT}${p}`), `${r[0]}: ${p}`).toBe(true);
    }
  });

  const status = new Map(rows.map((r) => [r[0]!, r[2]!]));
  const copy = () => new Map([...CLAIM_FIELDS, ...NAME_FIELDS, ...KEYWORD_FIELDS].map((k) => [k, readField(DOC, k)]));

  it("every copy sentence in every claim field maps to a works row or the allow list", () => {
    expect(checkCopy(copy(), status)).toEqual([]);
  });

  it("claim fields cover promo, short, review notes and all other prose fields", () => {
    for (const k of ["apple.promo", "google.short", "review.notes", "apple.whatsnew", "google.release_notes", "apple.description", "google.full", "apple.subtitle"]) {
      expect(CLAIM_FIELDS, k).toContain(k);
    }
  });

  it("a sentence with no row and no allow-list entry fails", () => {
    const m = copy();
    m.set("apple.promo", "We have a great time together.");
    expect(checkCopy(m, status).join("\n")).toMatch(/no feature row/);
  });

  it("a mapped sentence fails when its row is not works", () => {
    const m = copy();
    const s = new Map(status);
    s.set("F02", "opens soon");
    expect(checkCopy(m, s).join("\n")).toMatch(/F02/);
  });

  it("the reviewer's scratch sentences are caught in promo, short and review notes", () => {
    for (const sentence of [
      "Book a table, buy tickets, find friends from your contacts, use voice Ask.",
      "Book tables and pay deposits in the app. Kiswahili inside. Sign in with Google.",
    ]) {
      for (const k of ["apple.promo", "google.short", "review.notes"]) {
        const m = copy();
        m.set(k, sentence);
        expect(checkCopy(m, status).length, `${k}: ${sentence}`).toBeGreaterThan(0);
      }
    }
  });

  for (const phrase of ["Book tables", "pay deposits", "tell us", "Tell us what you think", "after the person agrees", "people who went", "Send feedback"]) {
    it(`"${phrase}" is caught in every claim field`, () => {
      for (const k of CLAIM_FIELDS) {
        const m = copy();
        m.set(k, `Start a plan. ${phrase}.`);
        expect(checkCopy(m, status).length, `${k}: ${phrase}`).toBeGreaterThan(0);
      }
    });
  }

  it("(a) a banned claim in the Apple name, Google title or one keyword is reported", () => {
    const cases: Array<[string, string]> = [
      ["apple.name", "Plansy: Book Tables, Pay Here"],
      ["google.title", "Plansy: Book Tables, Pay Here"],
      ["apple.keywords", "nightlife,booking,tickets,deposits,vote"],
      ["apple.keywords", "nightlife,vote,tickets"],
    ];
    for (const [k, v] of cases) {
      const m = copy();
      m.set(k, v);
      expect(checkCopy(m, status).length, `${k}: ${v}`).toBeGreaterThan(0);
    }
  });

  it("(b) an all-caps line or a short label line carrying a claim is reported", () => {
    const lines = [
      "RESERVE TABLES AND GET TICKETS IN THE APP",
      "Pay deposits now:",
      "BOOK YOUR TABLE",
      "Book now:",
      "Plan together",
      "Find something good",
      "TAKE PAYMENTS",
    ];
    for (const k of CLAIM_FIELDS) {
      for (const line of lines) {
        const m = copy();
        m.set(k, `${readField(DOC, k)}\n\n${line}`);
        expect(checkCopy(m, status).length, `${k}: ${line}`).toBeGreaterThan(0);
      }
    }
  });

  it("(c) a false claim that shares a row keyword is reported in every claim field", () => {
    const sentencesToTry = [
      "Reserve a table at any bar straight from your plan.",
      "Chat inside the plan and see live maps of where your friends are.",
      "Tilly answers in Swahili and Sheng and reserves your table.",
      "Takes are checked by our team before they go live.",
      "Plansy is for people aged 13 and over who plan nights out.",
    ];
    for (const k of CLAIM_FIELDS) {
      for (const sentence of sentencesToTry) {
        const m = copy();
        m.set(k, `${readField(DOC, k)}\n\n${sentence}`);
        expect(checkCopy(m, status).length, `${k}: ${sentence}`).toBeGreaterThan(0);
      }
    }
  });

  it("(d) 'Plansy takes M-Pesa.' is reported", () => {
    for (const k of CLAIM_FIELDS) {
      const m = copy();
      m.set(k, "Plansy takes M-Pesa.");
      expect(checkCopy(m, status).length, k).toBeGreaterThan(0);
    }
  });

  it("a true sentence with a clause appended is reported (row-mapped and allow-listed)", () => {
    const appended = [
      "Chat inside the plan, with live maps of your friends.",
      "Start a plan for dinner, drinks, an event or a night out, then book it.",
      "Plansy is for people aged 13 and over, and it is free forever.",
      "Plansy is not the venue, but it runs the venue's door.",
      "Launching first in Nairobi, Kenya, with more cities in a week.",
    ];
    for (const sentence of appended) {
      const m = copy();
      m.set("apple.promo", sentence);
      expect(checkCopy(m, status).length, sentence).toBeGreaterThan(0);
    }
  });

  it("a TO CONFIRM sentence is not a claim, but the rest of the field still is", () => {
    const m = copy();
    m.set("review.notes", "Tilly: TO CONFIRM: a consent step before the first send.");
    expect(checkCopy(m, status)).toEqual([]);
    m.set("review.notes", "Tilly asks after the person agrees. TO CONFIRM: provider.");
    expect(checkCopy(m, status).length).toBeGreaterThan(0);
  });

  it("review notes claim no AI consent step and no in-app AI or 'can be wrong' notice", () => {
    const t = stripConfirm(readField(DOC, "review.notes"));
    expect(t).not.toMatch(/agree|consent|permission|asks first/i);
    expect(t).not.toMatch(/can be wrong|says so|the app (tells|says|shows)/i);
  });

  it("the what's new text promises no in-app feedback", () => {
    expect(readField(DOC, "apple.whatsnew")).not.toMatch(/feedback|tell us|what you think|we read/i);
  });
});

describe("age rating", () => {
  it("has an App Store section and a Google Play section, each ending at 18+", () => {
    const age = section(DOC, "5. Age rating answers");
    const apple = subsection(age, "Age rating: App Store");
    const google = subsection(age, "Age rating: Google Play");
    expect(apple).toMatch(/Rating to aim for: 13\+/);
    expect(google).toMatch(/Rating to aim for: 12\+/);
    for (const part of [apple, google]) {
      const rows = tableRows(part);
      expect(rows.length).toBeGreaterThanOrEqual(8);
      for (const r of rows) {
        expect(r, r[0]).toHaveLength(3);
        expect(r[1]!.length, `${r[0]} answer`).toBeGreaterThan(0);
        expect(r[2]!.length, `${r[0]} why`).toBeGreaterThan(0);
      }
    }
  });

  it("covers the topics the brief names, in both stores", () => {
    const age = section(DOC, "5. Age rating answers");
    for (const part of [subsection(age, "Age rating: App Store"), subsection(age, "Age rating: Google Play")]) {
      const text = part.toLowerCase();
      for (const topic of ["alcohol", "user", "messag|communicate", "location", "purchase", "gambling", "violence", "sexual", "ai"]) {
        expect(text, topic).toMatch(new RegExp(topic));
      }
    }
  });

  it("says the questionnaire wording is unverified", () => {
    expect(section(DOC, "5. Age rating answers")).toMatch(/unverified/i);
  });
});

describe("rejection checklist", () => {
  const rows = tableRows(section(DOC, "7. Rejection checklist"));

  it("has rows and every row has a valid status and evidence", () => {
    expect(rows.length).toBeGreaterThanOrEqual(15);
    for (const r of rows) {
      expect(r, r[0]).toHaveLength(4);
      expect(["ok", "not ready", "check"], `row ${r[0]}`).toContain(r[2]);
      expect(r[3]!.length, `row ${r[0]} evidence`).toBeGreaterThan(0);
    }
  });

  it("covers the rules in the research note", () => {
    const text = rows.map((r) => r[1]).join(" ").toLowerCase();
    for (const topic of ["account deletion", "user content", "ai", "sign in with apple", "permission", "privacy labels", "age rating", "child-safety", "reviewer login", "build tools", "stubs", "payments"]) {
      expect(text, topic).toContain(topic);
    }
  });

  it("row 4 (terms before posting) is not ready, with the evidence", () => {
    const r = rows.find((x) => x[0] === "4")!;
    expect(r[2]).toBe("not ready");
    expect(r[3]).toMatch(/Composer\.tsx/);
    expect(r[3]).toMatch(/accept terms or community rules/);
  });

  it("row 5 and blocker 4 both say the Ask screen must say Tilly is an AI", () => {
    const r = rows.find((x) => x[0] === "5")!;
    expect(r[2]).toBe("not ready");
    const line = section(DOC, "8. Before submission").split("\n").find((l) => /^4\. /.test(l))!;
    for (const t of [r[1]! + " " + r[3]!, line]) expect(t).toMatch(/say in the Ask screen that Tilly is an AI/);
  });

  it("row 17 says the test guards against known bad phrases and a person checks each sentence, not proof", () => {
    const r = rows.find((x) => x[0] === "17")!;
    expect(r[2]).toBe("check");
    expect(r[3]).toMatch(/guard against known bad phrases/i);
    expect(r[3]).toMatch(/person (reads|checks) each sentence/i);
    expect(r[3]).toMatch(/not proof/i);
  });

  it("section 8 lists terms before posting and the permissions action", () => {
    const s = section(DOC, "8. Before submission");
    expect(s).toMatch(/accept the terms and community rules before they post/);
    expect(s).toMatch(/Remove the microphone and contacts permissions, or confirm their use/);
  });

  it("every file path cited as evidence exists", () => {
    for (const r of rows) {
      for (const m of r[3]!.matchAll(/`([^`]+)`/g)) {
        const p = m[1]!.replace(/:\d+$/, "");
        if (!p.includes("/") || p.startsWith("<") || p.startsWith("/") || p.includes(" ")) continue;
        if (!/\.[a-z]+$/.test(p) && !p.endsWith("/")) continue;
        expect(existsSync(`${ROOT}${p}`), `row ${r[0]}: ${p}`).toBe(true);
      }
    }
  });
});

describe("reviewer notes and before submission", () => {
  it("reviewer notes say sign-in is by phone code and that a fixed reviewer login is needed", () => {
    const t = readField(DOC, "review.notes");
    expect(t).toMatch(/code sent by SMS/i);
    expect(t).toMatch(/reviewer login: TO CONFIRM/i);
  });

  it("has a Before submission list with blockers", () => {
    const s = section(DOC, "8. Before submission");
    expect(s).toMatch(/Blockers/);
    expect((s.match(/^\d+\. /gm) ?? []).length).toBeGreaterThanOrEqual(5);
    expect(s).toMatch(/Values only Nilay can give/);
  });
});
