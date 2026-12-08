/**
 * Submissions (B31): "Submit an event", "Add a missing place", "Forward a poster" (screen 46; J2,
 * O16). Read what was sent, let the submitter check the fields, then queue it for a person.
 * Event submissions live in `event_submissions` (B08), places in `place_submissions` (b31_02).
 * The landing site's form (B05) writes `event_submissions` directly and is not handled here.
 */
import type { EventFields, PlaceFields, Submission } from "@tonightly/contracts";
import { randomUUID } from "node:crypto";
import { iso, isoReq, type Tx } from "../../lib/db";
import { ApiError, bad, notFound, unavailable } from "../../lib/errors";
import { handler, type Handlers } from "../../lib/http";
import { enqueue } from "../../worker/queue";
import { POSTER_MAX_BYTES, POSTER_TYPES, posterStore } from "./posters";
import { cleanConfirmedFields, cleanDraftForStorage, queueSubmission } from "./queue";
import { cleanFields, readSubmission, type ReadResult } from "./reader";

export const DRAFT_DAYS = 7;
const CREATE_LIMITS = [
  { name: "submission.create.hour", windowSeconds: 3600, max: 8 },
  { name: "submission.create.day", windowSeconds: 86_400, max: 20 },
];
const POSTER_LIMITS = [{ name: "submission.poster.hour", windowSeconds: 3600, max: 10 }];

interface Row {
  id: string;
  kind: "event" | "place";
  status: "received" | "reviewing" | "accepted" | "rejected";
  payload: { link?: string; text?: string; readFrom?: string; personalPayment?: boolean; fields?: Record<string, unknown>; sentAt?: string };
  extracted: { fields?: Record<string, unknown>; confidence?: number; evidence?: Record<string, string>; flags?: string[]; reader?: string } | null;
  posterPath: string | null;
  consentReusePoster: boolean;
  createdAt: Date;
  decidedAt: Date | null;
}

const STATUS = { received: "draft", reviewing: "in_review", accepted: "accepted", rejected: "rejected" } as const;

export function missingFields(kind: "event" | "place", f: Record<string, unknown>): string[] {
  if (kind === "event") return ["title", "category", "startsAt", "venueName"].filter((k) => f[k] === undefined);
  const out = ["name", "category"].filter((k) => f[k] === undefined);
  if (f.address === undefined && f.areaName === undefined) out.push("address");
  // A place goes on the map: the curator cannot publish it without the pin.
  if (f.lat === undefined || f.lng === undefined) out.push("location");
  return out;
}

function view(r: Row): Submission {
  const fields = (r.payload.fields ?? r.extracted?.fields ?? {}) as Record<string, unknown>;
  const readFrom = (r.payload.readFrom ?? "nothing") as Submission["readFrom"];
  return {
    id: r.id,
    kind: r.kind,
    status: STATUS[r.status],
    readFrom,
    fields: fields as Submission["fields"],
    missing: missingFields(r.kind, fields),
    confidence: r.extracted?.confidence ?? null,
    hasPoster: r.posterPath !== null,
    consentReusePoster: r.consentReusePoster,
    createdAt: isoReq(r.createdAt),
    sentAt: r.payload.sentAt ?? null,
    decidedAt: iso(r.decidedAt),
  };
}

/** Both tables as one list, newest first. `forUpdate` locks the row for a write. */
async function loadRows(tx: Tx, userId: string, id?: string, forUpdate = false): Promise<Row[]> {
  const lock = forUpdate ? tx`for update` : tx``;
  const one = id ? tx`and id = ${id}` : tx``;
  const ev = await tx<Row[]>`
    select id, 'event' as kind, status, payload, extracted, poster_path, consent_reuse_poster, created_at, decided_at
      from public.event_submissions where submitter_id = ${userId} and channel in ('app', 'web') ${one}
     order by created_at desc limit 100 ${lock}`;
  const pl = await tx<Row[]>`
    select id, 'place' as kind, status, payload, extracted, null::text as poster_path, false as consent_reuse_poster, created_at, decided_at
      from public.place_submissions where submitter_id = ${userId} and channel in ('app', 'web') ${one}
     order by created_at desc limit 100 ${lock}`;
  return [...ev, ...pl].sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
}

async function cityFor(tx: Tx, userId: string): Promise<{ name: string; timeZone: string }> {
  const [c] = await tx<{ name: string; timeZone: string }[]>`
    select c.name, c.time_zone from public.cities c
     where c.id = coalesce((select city_id from public.users where id = ${userId}), (select id from public.cities where slug = 'nairobi'))`;
  return c ?? { name: "Nairobi", timeZone: "Africa/Nairobi" };
}

/** "KES 1,000" for the site-form column. */
function priceWords(minor: number | undefined, currency: string | undefined): string | null {
  if (minor === undefined) return null;
  if (minor === 0) return "Free";
  return `${currency ?? "KES"} ${Math.round(minor / 100).toLocaleString("en-GB")}`.slice(0, 40);
}

function localParts(isoTime: string, zone: string): { date: string; time: string } {
  const d = new Date(isoTime);
  const date = new Intl.DateTimeFormat("en-CA", { timeZone: zone, year: "numeric", month: "2-digit", day: "2-digit" }).format(d);
  const time = new Intl.DateTimeFormat("en-GB", { timeZone: zone, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(d);
  return { date, time };
}

async function checkEvent(tx: Tx, f: EventFields): Promise<void> {
  const [n] = await tx<{ now: number }[]>`select (extract(epoch from now()) * 1000)::float8 as now`;
  const start = Date.parse(f.startsAt!);
  if (start < n!.now - 6 * 3600_000) throw bad("That event has already happened.");
  if (start > n!.now + 2 * 365 * 86_400_000) throw bad("That date is too far away. Check the year.");
  if (f.endsAt && Date.parse(f.endsAt) <= start) throw bad("The end has to be after the start.");
  if (f.placeId) {
    const [p] = await tx`select 1 from public.places where id = ${f.placeId} and listing_status = 'live'`;
    if (!p) throw bad("We couldn't find that venue.");
  }
}

export const submissionHandlers: Handlers = {
  staffPosterLink: handler("staffPosterLink", async ({ deps, user, params }) => {
    const store = posterStore(deps);
    if (!store) throw unavailable("Storage isn't set up here.");
    const path = await deps.db.service(user.userId, async (tx) => {
      const [r] = await tx<{ posterPath: string | null }[]>`select poster_path from public.event_submissions where id = ${params.submissionId}`;
      if (!r?.posterPath) throw notFound("That submission has no poster.");
      await tx`select private.log('submission.poster_viewed', 'event_submissions', ${params.submissionId}, '{}'::jsonb)`;
      return r.posterPath;
    });
    const link = await store.signDownload(path, 600);
    return { url: link.url, expiresAt: isoReq(link.expiresAt) };
  }),

  startPosterUpload: handler("startPosterUpload", async ({ deps, user, body }) => {
    const store = posterStore(deps);
    if (!store) throw unavailable("Poster uploads aren't switched on yet. Paste a link or type the details instead.");
    await deps.limiter.hit(POSTER_LIMITS, `user:${user.userId}`);
    const path = `${user.userId}/${randomUUID()}.${POSTER_TYPES[body.contentType]}`;
    const signed = await store.signUpload(path);
    // A poster never sent with a submission is deleted the next day.
    await deps.db.service(user.userId, (tx) => enqueue(tx, "submissions.orphan_poster", { path }, { runAt: new Date(Date.now() + 86_400_000), maxAttempts: 5 }));
    return { posterPath: path, uploadUrl: signed.url, expiresAt: isoReq(signed.expiresAt) };
  }),

  createSubmission: handler("createSubmission", async ({ deps, user, body }) => {
    await deps.limiter.hit(CREATE_LIMITS, `user:${user.userId}`);
    let poster: { contentType: string; bytes(): Promise<Uint8Array> } | undefined;
    if (body.posterPath) {
      if (!body.posterPath.startsWith(`${user.userId}/`)) throw bad("Upload the poster with startPosterUpload first.");
      const store = posterStore(deps);
      if (!store) throw unavailable("Poster uploads aren't switched on yet. Paste a link or type the details instead.");
      const info = await store.info(body.posterPath);
      if (!info) throw bad("We didn't get the poster. Upload it again.");
      if (!(info.contentType in POSTER_TYPES) || info.bytes > POSTER_MAX_BYTES) throw bad("A poster must be a JPEG, PNG or WebP photo under 5 MB.");
      const path = body.posterPath;
      poster = { contentType: info.contentType, bytes: () => store.download(path) };
      await deps.db.service(user.userId, async (tx) => {
        const [used] = await tx`select 1 from public.event_submissions where poster_path = ${path}`;
        if (used) throw new ApiError(409, "conflict", "That poster is already in a submission.");
      });
    }
    const city = await deps.db.service(user.userId, (tx) => cityFor(tx, user.userId));
    const read: ReadResult | null = body.link || body.text || poster
      ? await readSubmission({ kind: body.kind, link: body.link, text: body.text, poster, city, now: new Date() },
          (e) => deps.log.warn("submission reader failed", { error: e instanceof Error ? e.name : "unknown" }))
      : null;
    // No phone number is stored, in `payload` or `extracted` (T51). The request to pay a person is worked out
    // from the raw words here and kept as payload.personalPayment, so confirmSubmission still queues it.
    const { payload, extracted } = cleanDraftForStorage({
      link: body.link,
      text: body.text,
      readFrom: read?.readFrom ?? "nothing",
      extracted: read ? { fields: read.fields, confidence: read.confidence, evidence: read.evidence, flags: read.flags } : null,
    });
    const id = await deps.db.service(user.userId, async (tx) => {
      const [r] = body.kind === "event"
        ? await tx<{ id: string }[]>`
            insert into public.event_submissions (submitter_id, channel, payload, extracted, poster_path, status)
            values (${user.userId}, ${body.channel}, ${tx.json(payload as never)}, ${extracted ? tx.json(extracted as never) : null},
                    ${body.posterPath ?? null}, 'received') returning id`
        : await tx<{ id: string }[]>`
            insert into public.place_submissions (submitter_id, channel, payload, extracted, status)
            values (${user.userId}, ${body.channel}, ${tx.json(payload as never)}, ${extracted ? tx.json(extracted as never) : null}, 'received')
            returning id`;
      // A draft nobody sends is dropped after 7 days (with its poster).
      await enqueue(tx, "submissions.expire_draft", { kind: body.kind, submissionId: r!.id },
        { runAt: new Date(Date.now() + DRAFT_DAYS * 86_400_000), maxAttempts: 5 });
      return r!.id;
    });
    const [row] = await deps.db.asUser(user.userId, (tx) => loadRows(tx, user.userId, id));
    return view(row!);
  }),

  listMySubmissions: handler("listMySubmissions", async ({ deps, user }) => {
    const rows = await deps.db.asUser(user.userId, (tx) => loadRows(tx, user.userId));
    return { submissions: rows.slice(0, 100).map(view) };
  }),

  getSubmission: handler("getSubmission", async ({ deps, user, params }) => {
    const [row] = await deps.db.asUser(user.userId, (tx) => loadRows(tx, user.userId, params.submissionId));
    if (!row) throw notFound("No such submission.");
    return view(row);
  }),

  confirmSubmission: handler("confirmSubmission", async ({ deps, user, params, body }) => {
    await deps.db.service(user.userId, async (tx) => {
      const [row] = await loadRows(tx, user.userId, params.submissionId, true);
      if (!row) throw notFound("No such submission.");
      if (row.kind !== body.kind) throw bad(`This is ${row.kind === "event" ? "an event" : "a place"} submission.`);
      if (row.status !== "received") throw new ApiError(409, "conflict", "You've already sent this one.");
      const fields = cleanFields(body.kind, body.fields);
      const missing = missingFields(body.kind, fields);
      if (missing.length)
        throw bad(`Fill in: ${missing.join(", ")}.`,
          missing.flatMap((m) => (m === "location" ? ["lat", "lng"] : [m])).map((m) => ({ path: `body.fields.${m}`, message: "needed" })));
      if (body.kind === "event") await checkEvent(tx, fields as EventFields);
      const sentAt = new Date().toISOString();
      const [me] = await tx<{ cityId: string | null }[]>`
        select coalesce((select city_id from public.users where id = ${user.userId}), (select id from public.cities where slug = 'nairobi')) as city_id`;
      const candidateId = await queueSubmission(tx, {
        kind: body.kind,
        submissionId: row.id,
        cityId: me?.cityId ?? null,
        fields: fields as EventFields | PlaceFields,
        link: row.payload.link ?? null,
        text: row.payload.text ?? null,
        posterPath: row.posterPath,
        confidence: row.extracted?.confidence ?? null,
        fieldEvidence: row.extracted?.evidence ?? {},
        readerFlags: row.extracted?.flags ?? [],
        personalPayment: row.payload.personalPayment === true,
      });
      // Kept and shown: no phone number in any field, and the ticket link only if it is an official page (T51).
      // A number typed again at confirm is checked on the raw fields, then taken out before it is stored.
      const cleaned = cleanConfirmedFields(body.kind, fields as EventFields | PlaceFields, row.payload.personalPayment === true);
      const kept = cleaned.kept;
      const payload = { ...row.payload, fields: kept, personalPayment: cleaned.personalPayment, sentAt };
      if (body.kind === "event") {
        const f = kept as EventFields;
        const city = await cityFor(tx, user.userId);
        const when = localParts(f.startsAt!, city.timeZone);
        await tx`update public.event_submissions set
                   status = 'reviewing', candidate_id = ${candidateId}, payload = ${tx.json(payload as never)},
                   consent_reuse_poster = ${row.posterPath ? body.consentReusePoster : false},
                   event_name = ${f.title!}, organiser = ${f.organiser ?? null}, starts_on = ${when.date}::date,
                   starts_at = ${when.time}::time, venue_name = ${f.venueName!}, category = ${f.category!},
                   ticket_link = ${f.ticketUrl ?? null}, price = ${priceWords(f.priceFromMinor, f.currency)},
                   details = ${f.description ?? null}, has_rights = true, updated_at = now()
                 where id = ${row.id}`;
      } else {
        await tx`update public.place_submissions set status = 'reviewing', candidate_id = ${candidateId},
                   payload = ${tx.json(payload as never)}, updated_at = now()
                 where id = ${row.id}`;
      }
    });
    const [row] = await deps.db.asUser(user.userId, (tx) => loadRows(tx, user.userId, params.submissionId));
    return view(row!);
  }),

  withdrawSubmission: handler("withdrawSubmission", async ({ deps, user, params }) => {
    await deps.db.service(user.userId, async (tx) => {
      // Lock in the curator's order (queue row, then submission), so a decision at the same moment waits.
      const [c] = await tx<{ candidateId: string | null }[]>`
        select candidate_id from public.event_submissions where id = ${params.submissionId} and submitter_id = ${user.userId}
        union all
        select candidate_id from public.place_submissions where id = ${params.submissionId} and submitter_id = ${user.userId}`;
      if (c?.candidateId) await tx`select id from public.verification_queue where candidate_id = ${c.candidateId} for update`;
      const [row] = await loadRows(tx, user.userId, params.submissionId, true);
      if (!row) throw notFound("No such submission.");
      if (row.status === "accepted" || row.status === "rejected") throw new ApiError(409, "conflict", "We've already decided on this one.");
      const table = row.kind === "event" ? tx`public.event_submissions` : tx`public.place_submissions`;
      // Sent at the same moment: the candidate was made after the first read. Try again.
      const [now] = await tx<{ candidateId: string | null }[]>`select candidate_id from ${table} where id = ${row.id}`;
      if ((now?.candidateId ?? null) !== (c?.candidateId ?? null)) throw new ApiError(409, "conflict", "That was just sent. Try again.");
      // The submission goes first (deleting the row queues its poster for deletion, B08), then its
      // queue item and candidate, unless a curator has decided it meanwhile.
      await tx`delete from ${table} where id = ${row.id}`;
      if (c?.candidateId) {
        await tx`delete from public.verification_queue where candidate_id = ${c.candidateId} and state <> 'decided'`;
        await tx`delete from public.candidates c where c.id = ${c.candidateId}
                   and not exists (select 1 from public.verification_queue q where q.candidate_id = c.id)`;
      }
    });
    return { ok: true as const };
  }),
};

