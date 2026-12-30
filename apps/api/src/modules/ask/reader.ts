/**
 * The real submission reader for B31 (modules/submissions/reader.ts): "Submit an event or a missing
 * place" text and links are read by Tilly's tool-less extraction step on tier S (plan/03 sections 1
 * and 4). Install it at API and worker start-up with
 *
 *   setSubmissionReader(new TillySubmissionReader(deps));      // STATUS request to B09
 *
 * - Pasted text is read as data (cleaned and fenced; it can give no instructions).
 * - A link is read only through Tilly's own polite page reader (robots.txt, opt-outs, public
 *   addresses only), and only when the reader is switched on (TILLY_READER=own); otherwise links are
 *   not fetched and the submitter fills the form.
 * - Posters need the vision tier (B47's adapter carries images); until then a poster reads nothing.
 * - While staff have paused extraction (console, Agents), nothing is read.
 * - The tier S breaker is checked first; when it is tripped nothing is read.
 * Whatever comes back is untrusted: B31 checks every field against the contract and a person
 * decides every submission.
 */
import type { Deps } from "../../deps";
import { agentOff, ASK_CITY } from "../../lib/agent-pause";
import type { ReadInput, ReadResult, SubmissionReader } from "../submissions/reader";
import { extractFromText, redactPII, type ExtractedItem } from "./agents";
import { paidStep } from "./paid";
import { askRuntime } from "./runtime";

export class TillySubmissionReader implements SubmissionReader {
  readonly name = "tilly";
  constructor(private readonly deps: Deps) {}

  async read(input: ReadInput): Promise<ReadResult | null> {
    // Staff paused reading: the person fills the form in, as with no reader.
    if (await agentOff(this.deps, "extraction", ASK_CITY)) return null;
    const rt = await askRuntime(this.deps);
    let text = input.text?.trim() ?? "";
    let readFrom: ReadResult["readFrom"] = "text";
    if (!text && input.link) {
      if (rt.setup.modes.pages !== "live") return null;
      try {
        const page = await rt.tilly.tools.pages.fetch(input.link, { timeoutMs: 8_000, pasted: true });
        text = `${page.data.title}\n${page.data.markdown}`;
        readFrom = "link";
      } catch {
        return null;
      }
    }
    if (!text) return null;
    try {
      const step = await paidStep(rt, null, "asks", rt.est.extract, async () => {
        // Personal data never goes to the model host (plan/03 section 4): numbers and emails are masked.
        const r = await extractFromText(rt.tilly.model, `submission:${input.kind}`, redactPII(text), { city: input.city.name });
        return { value: r.items.find((i) => i.kind === input.kind), actual: r.response ? [{ service: "tier_s" as const, usd: r.response.costUsd }] : [] };
      });
      const item = step.ok ? step.value : undefined;
      if (!item) return null;
      return { readFrom, fields: fieldsOf(item), confidence: Math.min(0.7, 0.4 + 0.1 * Object.keys(fieldsOf(item)).length), evidence: { name: item.evidence } };
    } catch {
      return null;
    }
  }
}

function fieldsOf(i: ExtractedItem): Record<string, unknown> {
  if (i.kind === "event") {
    return strip({
      title: i.name,
      startsAt: i.start,
      venueName: i.venueName,
      priceFromMinor: i.priceMinKes !== undefined ? Math.round(i.priceMinKes * 100) : undefined,
      currency: i.priceMinKes !== undefined ? "KES" : undefined,
      ageLimit: i.ageMin,
    });
  }
  return strip({ name: i.name, areaName: i.area });
}

function strip(o: Record<string, unknown>): Record<string, unknown> {
  return Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined));
}
