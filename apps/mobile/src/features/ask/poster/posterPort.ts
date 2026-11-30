/**
 * Send us a poster, a link or a forwarded message about an event (docs/product/17, "Poster-to-event").
 * Live: B31's submission routes in packages/contracts (startPosterUpload → PUT → createSubmission →
 * confirmSubmission). Fixture: the posters in packages/fixtures, read by file name, so tests and flow
 * F-6 know the right answer.
 */
import type { Client, EventFields, Submission } from "@tonightly/contracts";
import type { WorldPoster } from "../model/fixtureTilly";
import { EAT_MS, localMidnight } from "../model/time";
import type { PickedImage } from "./pick.types";

export interface PosterPort {
  readonly mode: "fixture" | "live";
  readPoster(image: PickedImage): Promise<Submission>;
  readText(input: { link?: string; text?: string }): Promise<Submission>;
  confirm(id: string, fields: EventFields, consentReusePoster: boolean): Promise<Submission>;
}

/** The four fields `confirmSubmission` needs for an event (B31). */
export const NEEDED: Array<keyof EventFields> = ["title", "category", "startsAt", "venueName"];

export function livePosters(api: Client, put: typeof fetch = fetch): PosterPort {
  return {
    mode: "live",
    async readPoster(image) {
      const up = await api.call("startPosterUpload", { body: { contentType: image.mimeType, bytes: image.bytes } });
      const blob = await (await put(image.uri)).blob();
      const res = await put(up.uploadUrl, { method: "PUT", headers: { "content-type": image.mimeType }, body: blob });
      if (!res.ok) throw new Error("The poster didn't upload. Try again.");
      return api.call("createSubmission", { body: { kind: "event", channel: "app", posterPath: up.posterPath } });
    },
    readText({ link, text }) {
      return api.call("createSubmission", { body: { kind: "event", channel: "app", link, text } });
    },
    confirm(id, fields, consentReusePoster) {
      return api.call("confirmSubmission", { params: { submissionId: id }, body: { kind: "event", fields, hasRights: true, consentReusePoster } });
    },
  };
}

function nextSaturday(t: number): string {
  const local = new Date(t + EAT_MS);
  const add = (6 - local.getUTCDay() + 7) % 7;
  return new Date(t + EAT_MS + add * 86_400_000).toISOString().slice(0, 10);
}

const iso = (date: string, hhmm: string | null) => (hhmm ? `${date}T${hhmm}:00+03:00` : undefined);

export function fixturePosters(o: { posters: WorldPoster[]; anchor: string; now?: () => number; newId?: () => string }): PosterPort {
  const now = o.now ?? Date.now;
  const newId = o.newId ?? (() => "00000000-0000-4000-8000-" + Math.random().toString(16).slice(2, 14).padEnd(12, "0"));
  const sent = new Map<string, Submission>();
  // Move the fixture dates to today, as the fixture Tilly does.
  // Whole weeks, so "Amapiano Friday" still falls on a Friday.
  const shiftDays = () => Math.ceil(Math.round((localMidnight(now()) - localMidnight(Date.parse(o.anchor))) / 86_400_000) / 7) * 7;
  const moveDate = (d: string) => new Date(Date.parse(`${d}T00:00:00Z`) + shiftDays() * 86_400_000).toISOString().slice(0, 10);
  const stamp = () => new Date(now()).toISOString();
  const missing = (f: EventFields) => NEEDED.filter((k) => f[k] === undefined || f[k] === "");

  function make(fields: EventFields, readFrom: Submission["readFrom"], confidence: number | null, hasPoster: boolean): Submission {
    const s: Submission = { id: newId(), kind: "event", status: "draft", readFrom, fields, missing: missing(fields), confidence, hasPoster, consentReusePoster: false, createdAt: stamp(), sentAt: null, decidedAt: null };
    sent.set(s.id, s);
    return s;
  }

  return {
    mode: "fixture",
    async readPoster(image) {
      const key = (image.name ?? "").toLowerCase().replace(/\.(jpe?g|png|webp|svg)$/, "");
      const p = o.posters.find((x) => x.id === key);
      if (!p) return make({ category: "events" }, "poster", 0.3, true);
      // "This Saturday" with no date: read from the day it was sent, as the real reader does.
      const relative = p.flags.includes("relative_date");
      const date = relative ? nextSaturday(now()) : moveDate(p.date);
      const fields: EventFields = {
        title: p.title,
        category: /breakfast|founder/i.test(p.title) ? "business" : /family|kids/i.test(p.title) ? "family" : "events",
        startsAt: iso(date, p.start_time),
        venueName: p.venue_text,
        organiser: p.organiser,
        priceFromMinor: p.price_from_minor ?? undefined,
        currency: p.price_from_minor !== null ? "KES" : undefined,
        ageLimit: p.age_limit ?? undefined,
      };
      for (const k of Object.keys(fields) as Array<keyof EventFields>) if (fields[k] === undefined) delete fields[k];
      return make(fields, "poster", relative ? 0.7 : 0.88, true);
    },
    async readText({ link, text }) {
      const t = `${link ?? ""} ${text ?? ""}`.toLowerCase();
      const p = o.posters.find((x) => t.includes(x.title.toLowerCase().split(" ")[0]!));
      if (!p) return make({ category: "events" }, link ? "link" : "text", 0.3, false);
      return make({ title: p.title, category: "events", venueName: p.venue_text }, link ? "link" : "text", 0.7, false);
    },
    async confirm(id, fields, consentReusePoster) {
      const s = sent.get(id);
      if (!s) throw new Error("We couldn't find that draft. Start again.");
      const m = missing(fields);
      if (m.length) throw new Error("Fill in the title, date and venue first.");
      const done: Submission = { ...s, fields, missing: [], status: "in_review", sentAt: stamp(), consentReusePoster: s.hasPoster && consentReusePoster };
      sent.set(id, done);
      return done;
    },
  };
}

/** "Sat 14 Feb · 9pm" for a reviewed field; the date and time come back in Nairobi time. */
export function splitStart(startsAt: string | undefined): { date?: string; time?: string } {
  if (!startsAt) return {};
  const t = Date.parse(startsAt);
  if (!Number.isFinite(t)) return {};
  const d = new Date(t + EAT_MS).toISOString();
  return { date: d.slice(0, 10), time: d.slice(11, 16) };
}
