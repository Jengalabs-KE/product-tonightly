import { Ok, type RouteDef, Uuid } from "@tonightly/contracts";
import { z } from "zod";

/**
 * B28's routes, in the same form as packages/contracts/src/routes.ts, so B09 can move this file to
 * packages/contracts/src/ask.ts and spread `askRoutes` into `routes` (requested in STATUS.md).
 *
 * `POST /ask` is not in the table: it answers with a stream of newline-delimited JSON events
 * (`AskStreamEvent` below), not one JSON body. Its request body is `AskBody`. B15's phone screens
 * read exactly these shapes (apps/mobile/src/features/ask/model/contract.ts).
 */
const r = <const T extends RouteDef>(def: T): T => def;

/** "<user id>/<random id>.<ext>" in the private voice-notes bucket. */
export const VoicePath = z.string().regex(/^[0-9a-f-]{36}\/[0-9a-f-]{36}\.(m4a|wav)$/);

export const AskBody = z.strictObject({
  text: z.string().trim().min(1).max(500).optional(),
  /** A voice note uploaded through `startVoiceUpload` (turned into text first, then deleted). */
  voicePath: VoicePath.optional(),
  mode: z.enum(["text", "voice"]),
  /** Keeps a Tilly chat together on the phone; not stored with the text. */
  conversationId: z.string().trim().min(1).max(64),
  /** The answer this one refines (a chip such as "Cheaper"). */
  followUpOf: Uuid.optional(),
  channel: z.enum(["app", "web"]).default("app"),
})
  .refine((b) => (b.mode === "voice" ? !!b.voicePath : !!b.text), { message: "Send text, or a voice note for mode voice." })
  .refine((b) => b.mode === "voice" || !b.voicePath, { message: "A voice note goes with mode voice." });
export type AskBody = z.infer<typeof AskBody>;

export const AskQuota = z.object({
  asksLeft: z.number().int().min(0),
  asksPerDay: z.number().int().min(0),
  liveLeft: z.number().int().min(0),
  livePerDay: z.number().int().min(0),
});
export type AskQuota = z.infer<typeof AskQuota>;

export const VoiceUploadBody = z.strictObject({
  /** Formats whose length can be read from the file (M4A as phones record it, or PCM WAV). */
  contentType: z.enum(["audio/mp4", "audio/m4a", "audio/x-m4a", "audio/wav", "audio/x-wav"]),
  /** 2 MB holds a minute of M4A at any phone bitrate, or of 16 kHz WAV. */
  bytes: z.number().int().min(1).max(2 * 1024 * 1024),
  /** The phone's own measure; a little over a minute is let through (the server checks the file). */
  seconds: z.number().min(0).max(61),
});
export const VoiceUpload = z.object({
  voicePath: z.string(),
  uploadUrl: z.string(),
  expiresAt: z.string(),
});

export const FeedbackBody = z.strictObject({
  /** The phone sends the run's id in the body too (B15's AskFeedback); it must match the path. */
  runId: Uuid.optional(),
  kind: z.enum(["missing", "wrong"]),
  /** The card that is wrong, when kind is "wrong". */
  /** A place or event id, or "live:<key>" for a live find. Never free text. */
  refId: z.union([Uuid, z.string().regex(/^live:[a-z0-9_-]{1,60}$/)]).optional(),
  note: z.string().trim().min(1).max(300),
});

export const TakeDraftBody = z
  .strictObject({
    placeId: Uuid,
    text: z.string().trim().min(1).max(4000).optional(),
    voicePath: VoicePath.optional(),
  })
  .refine((b) => !!b.text !== !!b.voicePath, { message: "Send text or a voice note, not both." });

export const TakeDraft = z.object({
  /** What was heard, when the note was spoken. */
  heard: z.string().nullable(),
  transcript: z.string(),
  /** The suggested text. The author edits it; nothing is posted from here. */
  text: z.string(),
  scores: z.array(z.object({ criterion: z.string(), score: z.number().int().min(1).max(5), quote: z.string(), prompt: z.string() })),
  tags: z.array(z.string()),
  privacyWarnings: z.array(z.string()),
  checks: z.array(z.string()),
});

export const TillyPicksBody = z.strictObject({
  trigger: z.enum(["picks", "more_ideas"]).default("picks"),
});
export const TillyPicks = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("picked"),
    picks: z.array(z.object({ pitchId: Uuid, placeId: Uuid.nullable(), eventId: Uuid.nullable(), reason: z.string(), flags: z.array(z.string()) })),
    runsLeft: z.object({ picks: z.number().int(), moreIdeas: z.number().int() }),
  }),
  z.object({ kind: z.enum(["nothing_fits", "capped", "off"]), message: z.string() }),
]);

export const askRoutes = {
  askQuota: r({
    method: "GET",
    path: "/ask/quota",
    access: "public",
    limit: "read",
    response: AskQuota,
    status: 200,
    summary: "What is left today: Asks (20) and live web searches (5, founder decision 18). Signed out: 0 live.",
  }),
  askFeedback: r({
    method: "POST",
    path: "/ask/:runId/feedback",
    access: "member",
    limit: "write",
    params: z.object({ runId: Uuid }),
    body: FeedbackBody,
    response: Ok,
    status: 200,
    summary: "\"Wrong or missing? Tell us.\" Missing goes to demand signals; wrong goes to the verification queue.",
  }),
  startVoiceUpload: r({
    method: "POST",
    path: "/ask/voice-uploads",
    access: "member",
    limit: "write",
    body: VoiceUploadBody,
    response: VoiceUpload,
    status: 201,
    summary: "A one-time link to upload a voice note (M4A or WAV, 60 s and 2 MB at most; 30 a day). Deleted once it is text, or within 4 hours.",
  }),
  takeDraft: r({
    method: "POST",
    path: "/ask/take-drafts",
    access: "member",
    limit: "write",
    body: TakeDraftBody,
    response: TakeDraft,
    status: 200,
    summary: "The Take helper: a voice note or notes to a draft Take. Never posts; the author edits and posts (Takes module).",
  }),
  tillyPicks: r({
    method: "POST",
    path: "/plans/:planId/tilly-picks",
    access: "member",
    limit: "pitch",
    params: z.object({ planId: Uuid }),
    body: TillyPicksBody,
    response: TillyPicks,
    status: 200,
    summary: "Tilly's picks: up to 3 places the Huddle engine says fit the whole group. Once, then 2 \"More ideas\".",
  }),
} as const;

export type AskRoutes = typeof askRoutes;
export type AskRouteName = keyof AskRoutes;

/**
 * One line of the `POST /ask` stream, in order: run → heard (voice only) → understood →
 * searching (ours) → options (level 1) → searching (web) → options (level 2) → answer, or error.
 * `answer.answer` is B04's FinderAnswer with `runId` (= `requestId`) and without internal costs.
 */
export type AskStreamEvent =
  | { type: "run"; runId: string; quota: AskQuota }
  | { type: "heard"; text: string }
  | { type: "understood"; summary: string[] }
  | { type: "searching"; step: "ours" | "web"; detail?: string }
  | { type: "options"; level: 1 | 2 | 3; options: unknown[] }
  | { type: "answer"; answer: Record<string, unknown>; quota: AskQuota }
  /** `code` is there only when the person themselves said no to Tilly: a newer app then asks them again. */
  | { type: "error"; message: string; code?: "consent_needed" };
