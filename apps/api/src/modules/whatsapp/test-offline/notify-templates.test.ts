import { describe, expect, it } from "vitest";
import type { Deps } from "../../../deps";
import { noticeFor } from "../jobs";
import { CATALOGUE } from "../../../../../../services/notify/src/catalogue";
import { PLAN_NOTIFICATION_TYPES } from "../../../../../../packages/contracts/src/notify";

/**
 * services/notify hands a row to the WhatsApp worker for every type whose catalogue row says
 * `whatsapp` is not "never". The worker must have a template for each, or the row is recorded
 * `failed: no WhatsApp template` and the person never hears it. This walks the catalogue.
 */

const PLAN = "00000000-0000-4000-8000-000000000001";
const CREW = "00000000-0000-4000-8000-000000000004";
const USER = "00000000-0000-4000-8000-000000000009";

/** A deps whose database is a stub that answers nothing: enough to see whether the type has a template at all. */
const deps = {
  db: { service: async () => [] },
  log: { warn: () => {}, info: () => {}, error: () => {} },
} as unknown as Deps;

async function hasTemplate(type: string): Promise<boolean> {
  const payload = { planId: PLAN, crewId: CREW, ideas: [{ title: "Somewhere" }] };
  try {
    const r = await noticeFor(deps, type, payload, "n1", USER);
    return !("refused" in r && /no WhatsApp template/.test(r.refused));
  } catch {
    return true; // went on to read the plan: it has a template
  }
}

describe("every type notify can route to WhatsApp has a template in noticeFor", () => {
  const routable = CATALOGUE.filter((d) => d.whatsapp !== "never");

  it("the catalogue routes some types to WhatsApp (the check is not empty)", () => {
    expect(routable.map((d) => d.type)).toEqual(expect.arrayContaining(["plan_locked", "plan_reminder", "plan_nudge", "thursday_plan"]));
  });
  it("each routable type has a template", async () => {
    for (const d of routable) expect(await hasTemplate(d.type), `${d.type} has no WhatsApp template`).toBe(true);
  });
  it("each type with whatsapp 'never' that the worker has no template for stays on 'never'", async () => {
    // The reverse is the point of the fix: a type without a template must not be routable.
    for (const d of CATALOGUE) {
      if (!(await hasTemplate(d.type))) expect(d.whatsapp, d.type).toBe("never");
    }
  });
  it("none of the group-loop ids the table adds goes to WhatsApp before it has a template", async () => {
    for (const id of PLAN_NOTIFICATION_TYPES) {
      if (id === "plan_locked" || id === "plan_reminder") continue;
      expect(CATALOGUE.find((d) => d.type === id)?.whatsapp, id).toBe("never");
      expect(await hasTemplate(id), id).toBe(false);
    }
  });
});
