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

  it("every claimed feature is backed by a works row in the description copy (word check)", () => {
    const text = `${readField(DOC, "apple.description")}\n${readField(DOC, "google.full")}`.toLowerCase();
    // What the copy says -> the feature rows it relies on. A phrase here without a works row fails.
    const claims: Array<[RegExp, string[]]> = [
      [/start a plan/, ["F02"]],
      [/vote/, ["F03"]],
      [/chat inside the plan/, ["F04"]],
      [/explore places and events/, ["F05"]],
      [/save places and events/, ["F06"]],
      [/takes/, ["F07"]],
      [/tilly/, ["F08"]],
      [/we're here|home safe/, ["F09"]],
      [/square up/, ["F10"]],
      [/code sent to your phone/, ["F01"]],
    ];
    const status = new Map(rows.map((r) => [r[0]!, r[2]!]));
    for (const [re, ids] of claims) {
      if (re.test(text)) for (const id of ids) expect(status.get(id), `${re} needs ${id}`).toBe("works");
    }
  });

  it("copy promises none of the features that are not works", () => {
    const text = `${readField(DOC, "apple.description")}\n${readField(DOC, "google.full")}\n${readField(DOC, "apple.whatsnew")}\n${readField(DOC, "google.release_notes")}`.toLowerCase();
    for (const bad of [/book(ing)? a table/, /buy tickets/, /voice/, /find friends/, /from your contacts/, /delete your account/, /google sign/, /apple sign/, /kiswahili/, /reminders/]) {
      expect(text, String(bad)).not.toMatch(bad);
    }
  });
});

describe("age rating", () => {
  it("has an App Store section and a Google Play section, each ending at 18+", () => {
    const age = section(DOC, "5. Age rating answers");
    const apple = subsection(age, "Age rating: App Store");
    const google = subsection(age, "Age rating: Google Play");
    expect(apple).toMatch(/Final rating to set: 18\+/);
    expect(google).toMatch(/Final rating to aim for: 18\+/);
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
