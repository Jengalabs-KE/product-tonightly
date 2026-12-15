import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { LAUNCH_AREAS, PEOPLE } from "@tonightly/fixtures";
import { Persona, Sensitive } from "@tonightly/contracts";
import { describe, expect, it } from "vitest";
import { C_CON, C_LOC, C_PER, C_SEN, DPA_RIGHTS } from "@/src/shell/consents";
import { ALLERGENS, AREAS, BUDGET_BANDS, DIETS, FOOD_NEEDS, MAX_AREAS, needsToSensitive, PERSONAS, sensitiveBody, sensitiveToNeeds, spendMinor, TASTES, toggle } from "../model";

// Tests run from apps/mobile; the documents live at the repo root.
const read = (p: string) => readFileSync(resolve(process.cwd(), "../..", p), "utf8");

describe("consent words are exactly docs/legal/07", () => {
  const doc = read("docs/legal/07-consent-wording.md").replace(/\*\*/g, "");
  const section = (id: string) => {
    const start = doc.indexOf(`## ${id} v1`);
    expect(start).toBeGreaterThan(0);
    return doc.slice(start, doc.indexOf("\n## ", start + 5));
  };
  for (const w of [C_LOC, C_CON, C_SEN, C_PER]) {
    it(`${w.id}: title, body, buttons and the "if no" line`, () => {
      const s = section(w.id);
      expect(s).toContain(`Title: ${w.title}`);
      expect(s).toContain(`Body: ${w.body}`);
      expect(s).toContain(`[${w.yes}] [${w.no}]`);
      if (w.id !== "C-PER") expect(s).toContain(`If No: ${w.ifNo}`);
      if (w.checkbox) expect(s).toContain(`☐ ${w.checkbox}`);
      expect(w.version).toBe(`${w.id.toLowerCase()}-1`);
      expect(doc).toMatch(new RegExp(`\\| ${w.id} \\| \`${w.type}\` \\|`));
    });
  }
  it("names the Act and the four rights", () => {
    expect(DPA_RIGHTS).toMatch(/Kenya's Data Protection Act 2019/);
    for (const r of ["say no", "change your mind", "copy of your data", "delete it"]) expect(DPA_RIGHTS).toContain(r);
  });
});

describe("choices match the API and the engine", () => {
  it("personas are values the contract accepts", () => {
    for (const p of PERSONAS) expect(Persona.safeParse(p.key).success).toBe(true);
  });

  it("diets and allergens use the huddle engine's words", () => {
    const types = read("packages/huddle-engine/src/types.ts");
    for (const d of DIETS) expect(types).toContain(`"${d.key}"`);
    for (const a of ALLERGENS) expect(types).toContain(`"${a.key}"`);
  });

  it("areas are the nine launch areas", () => {
    expect(AREAS.map((a) => a.slug).sort()).toEqual(LAUNCH_AREAS.map((a) => a.slug).sort());
    const geo = read("packages/geo/src/generated/areas.ts");
    for (const a of AREAS) expect(geo).toContain(`"id":"${a.slug}","name":"${a.name}","kind":"launch"`);
  });

  it("splits a fixture person's answers into diet, faith and allergies the contract accepts", () => {
    const wanjiru = PEOPLE.find((p) => p.key === "wanjiru")!;
    const body = sensitiveBody({ diet: [...wanjiru.diet, "halal"], allergies: wanjiru.allergies });
    expect(body).toEqual({ allergies: ["peanut"], diet: ["vegetarian"], faithRules: ["halal"] });
    expect(Sensitive.partial().strict().safeParse(body).success).toBe(true);
  });

  it("saves the top of the budget band in cents, and nothing without a pick", () => {
    expect(spendMinor("1000_2000")).toBe(200_000);
    expect(spendMinor("4000_plus")).toBe(800_000);
    expect(spendMinor(null)).toBeNull();
    expect(BUDGET_BANDS).toHaveLength(4);
  });

  it("the six taste tiles are packages/ranking taste tiles, so the engine reads them", () => {
    const ranking = read("packages/ranking/src/taste.ts");
    expect(TASTES.map((t) => t.label)).toEqual(["Rooftops", "Choma", "Live music", "Brunch", "Gardens", "Late nights"]);
    for (const t of TASTES) expect(ranking).toContain(`id: "${t.key}"`);
  });

  it("food needs map to the engine's diet, faith and allergen words, and back", () => {
    const types = read("packages/huddle-engine/src/types.ts");
    for (const n of FOOD_NEEDS) for (const k of [...(n.diet ?? []), ...(n.allergies ?? [])]) expect(types).toContain(`"${k}"`);
    const all = FOOD_NEEDS.map((n) => n.key);
    const body = sensitiveBody(needsToSensitive(all));
    expect(body).toEqual({ allergies: ["peanut", "tree_nut", "gluten"], diet: ["vegetarian"], faithRules: ["halal", "no_pork"] });
    expect(sensitiveToNeeds({ ...body, diet: body.diet })).toEqual(all);
    expect(sensitiveToNeeds({ diet: [], faithRules: [], allergies: ["peanut"] })).toEqual([]);
  });

  it("toggles and caps lists", () => {
    expect(toggle(["a"], "a")).toEqual([]);
    expect(toggle(["a"], "b")).toEqual(["a", "b"]);
    const five = AREAS.slice(0, MAX_AREAS).map((a) => a.slug);
    expect(toggle(five, AREAS[6]!.slug, MAX_AREAS)).toEqual(five);
  });
});
