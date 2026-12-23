/**
 * pt5: the testers' feedback button. It files into `reports`, the store "Report a problem" uses, as a
 * row with status `noted`: nobody has anything to decide, so it is in no moderation queue. The weekly
 * summary (modules/weekly) is where it is read, with no names.
 *
 * Only a tester may send (signed in with a live invite code, pt1). Sending is limited, and the same
 * words from the same screen sent again within ten minutes are not filed twice.
 */
import {
  FEEDBACK_PER_10_MINUTES,
  FEEDBACK_PER_DAY,
  feedbackPictureAllowed,
  ImageMetaError,
  sniffImage,
  stripImageMeta,
  type FeedbackScreen,
} from "@tonightly/contracts";
import type { Tx } from "../../lib/db";
import { bad, forbidden } from "../../lib/errors";
import { handler, type Handlers } from "../../lib/http";
import { isTester } from "../auth/accounts";

const LIMITS = [
  { name: "feedback.10min", windowSeconds: 600, max: FEEDBACK_PER_10_MINUTES },
  { name: "feedback.day", windowSeconds: 86400, max: FEEDBACK_PER_DAY },
];

/**
 * Takes out what we never collect, if someone types it: email addresses, phone numbers and links (a
 * plan link is a key to that plan). Dates, times and prices stay: a number needs seven digits.
 */
export function redact(words: string): string {
  return words
    .replace(/[^\s@]+@[^\s@]+\.[^\s@.,;:!?)]+/g, "[email removed]")
    .replace(/\b(?:https?:\/\/|www\.)\S+/gi, "[link removed]")
    .replace(/\+?\(?\d(?:[\s().-]{0,2}\d){6,}/g, "[number removed]");
}

/** The picture as a JPEG with its camera and location data taken out, or a refusal. */
function cleanPicture(screen: FeedbackScreen, base64: string): string {
  if (!feedbackPictureAllowed(screen)) throw bad("A picture can't be added from this screen.");
  const bytes = Buffer.from(base64, "base64");
  if (sniffImage(bytes) !== "image/jpeg") throw bad("That picture couldn't be read. Send without it.");
  try {
    return Buffer.from(stripImageMeta(bytes).bytes).toString("base64");
  } catch (e) {
    if (e instanceof ImageMetaError) throw bad("That picture couldn't be read. Send without it.");
    throw e;
  }
}

async function justSent(tx: Tx, userId: string, screen: string, words: string, picture: string | null): Promise<boolean> {
  const [hit] = await tx`
    select 1 from public.reports
     where reporter_id = ${userId} and target_table = 'app' and created_at > now() - interval '10 minutes'
       and note = ${words} and detail ->> 'screen' = ${screen} and detail ->> 'picture' is not distinct from ${picture}
     limit 1`;
  return !!hit;
}

export const feedbackHandlers: Handlers = {
  sendFeedback: handler("sendFeedback", async ({ deps, user, body }) => {
    const [who] = await deps.db.service(user.userId, (tx) => tx<{ tester: boolean }[]>`select ${isTester(tx, user.userId)} as tester`);
    if (!who?.tester) throw forbidden("Feedback is for the test group.");

    const words = redact(body.words);
    const picture = body.picture ? cleanPicture(body.screen, body.picture) : null;
    const repeat = { received: true as const, repeat: true };
    if (await deps.db.service(user.userId, (tx) => justSent(tx, user.userId, body.screen, words, picture))) return repeat;

    await deps.limiter.hit(LIMITS, `user:${user.userId}`);
    return deps.db.service(user.userId, async (tx) => {
      // Two taps at once file one: the second waits here, then finds the first.
      await tx`select pg_advisory_xact_lock(hashtextextended(${`feedback|${user.userId}`}, 0))`;
      if (await justSent(tx, user.userId, body.screen, words, picture)) return repeat;
      const detail = {
        screen: body.screen, platform: body.platform, version: body.version,
        ...(body.mood ? { mood: body.mood } : {}),
        ...(picture ? { picture } : {}),
      };
      await tx`
        insert into public.reports (reporter_id, target_table, target_id, reason, category, source, status, note, detail)
        values (${user.userId}, 'app', gen_random_uuid(), 'feedback', 'other', 'user', 'noted', ${words}, ${tx.json(detail)})`;
      return { received: true as const, repeat: false };
    });
  }),
};
