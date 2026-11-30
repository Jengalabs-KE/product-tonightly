/**
 * Reading a submission: turns a poster, a link or pasted text into event or place fields for the
 * submitter to check.
 *
 * Reading needs the model provider (Tilly's tool-less extraction step, plan/03 sections 1 and 4),
 * which has no key yet (founder decision, plan/00 accounts #7). So the default reader reads nothing
 * and the submitter fills the form in by hand. B28 plugs the real reader in with
 * `setSubmissionReader` at start-up (server.ts and worker.ts), and tests plug in a fixture reader.
 *
 * A reader must not fetch the user's link from the API host (no server-side fetch of user URLs: SSRF);
 * page reading belongs to Tilly's page reader with its own allow-list and network rules (plan/03).
 * Whatever a reader returns is untrusted: every field is checked against the contract one by one,
 * anything that fails is dropped, and nothing a reader says can trigger an action. The curator
 * sees the fields and the evidence; a person decides every submission.
 */
import { EventFields, PlaceFields } from "@tonightly/contracts";

export type SubmissionKind = "event" | "place";

/** Reason codes a reader may raise (the verification queue's list). */
export const READER_FLAGS = ["age_18_imagery", "children", "private_party_like", "payment_to_personal_number", "government_or_brand_claim"] as const;
export type ReaderFlag = (typeof READER_FLAGS)[number];

export interface ReadInput {
  kind: SubmissionKind;
  link?: string;
  text?: string;
  /** The uploaded poster, fetched only if the reader asks for it. */
  poster?: { contentType: string; bytes(): Promise<Uint8Array> };
  city: { name: string; timeZone: string };
  now: Date;
}

export interface ReadResult {
  readFrom: "poster" | "link" | "text";
  fields: Record<string, unknown>;
  /** 0 to 1: how sure the reading is. */
  confidence: number;
  /** For each field, the words it was read from (shown to the curator). */
  evidence?: Record<string, string>;
  flags?: string[];
}

export interface SubmissionReader {
  readonly name: string;
  read(input: ReadInput): Promise<ReadResult | null>;
}

/** No model provider: nothing is read; the submitter fills the fields in. */
export class NoReader implements SubmissionReader {
  readonly name = "none";
  async read(): Promise<null> {
    return null;
  }
}

let current: SubmissionReader = new NoReader();

export function setSubmissionReader(r: SubmissionReader): void {
  current = r;
}

export function submissionReader(): SubmissionReader {
  return current;
}

/** Keeps only the fields that pass the contract, one by one. */
export function cleanFields(kind: SubmissionKind, raw: unknown): Record<string, unknown> {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
  const shape = (kind === "event" ? EventFields : PlaceFields).shape as Record<string, { safeParse(v: unknown): { success: boolean; data?: unknown } }>;
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    const field = Object.hasOwn(shape, k) ? shape[k] : undefined;
    if (!field || v === null || v === undefined) continue;
    const r = field.safeParse(v);
    if (r.success && r.data !== undefined) out[k] = r.data;
  }
  return out;
}

const READ_TIMEOUT_MS = 20_000;

/** Runs the reader with a time limit. A reader that fails or times out reads nothing. */
export async function readSubmission(input: ReadInput, onError: (e: unknown) => void): Promise<ReadResult | null> {
  const reader = submissionReader();
  let timer: NodeJS.Timeout | undefined;
  try {
    const result = await Promise.race([
      reader.read(input),
      new Promise<null>((resolve) => {
        timer = setTimeout(() => resolve(null), READ_TIMEOUT_MS);
      }),
    ]);
    if (!result) return null;
    const fields = cleanFields(input.kind, result.fields);
    const confidence = Number.isFinite(result.confidence) ? Math.min(1, Math.max(0, result.confidence)) : 0;
    const evidence: Record<string, string> = {};
    const ev = result.evidence && typeof result.evidence === "object" ? result.evidence : {};
    for (const [k, v] of Object.entries(ev)) if (Object.hasOwn(fields, k) && typeof v === "string") evidence[k] = v.slice(0, 300);
    const flags = (Array.isArray(result.flags) ? result.flags : []).filter((f): f is ReaderFlag => (READER_FLAGS as readonly string[]).includes(f));
    const readFrom = ["poster", "link", "text"].includes(result.readFrom) ? result.readFrom : "text";
    return { readFrom, fields, confidence, evidence, flags };
  } catch (e) {
    onError(e);
    return null;
  } finally {
    if (timer) clearTimeout(timer);
  }
}
