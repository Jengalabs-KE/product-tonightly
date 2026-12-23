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

const EMAIL = /[^\s@]+@[^\s@]+\.[^\s@.,;:!?)]+/g;
/** An address with any start (`https://`, the app's own), `www.`, a site's name with a path, or the path of a private link alone. */
const LINK = /[a-z][a-z0-9+.-]*:\/\/\S+|www\.\S+|[^\s/]+\.\p{L}[\p{L}\p{N}-]+\.?(?::\d+)?(?:\/|[?#](?=\S))\S*|(?:\/p|\/seen\/invite|(?<![\p{L}\p{N}])\/party)\/\S+/giu;

/** A date with its year in full: 2026-12-23, 24.12.2026, 24/12/2026. */
const DATE = String.raw`(?<!\d)(?:20\d\d[-./](?:0?[1-9]|1[0-2])[-./](?:0?[1-9]|[12]\d|3[01])|(?:0?[1-9]|[12]\d|3[01])[-./](?:0?[1-9]|1[0-2])[-./]20\d\d)(?!\d)`;
/** What may stand between the digits of a number: spaces, dots, slashes, brackets, any dash. */
const GAP = String.raw`[\s()./\u2010-\u2015\u2212-]{0,3}`;
/** A price in millions written with spaces: KES 1 500 000. */
const PRICE = String.raw`(?:KES|KSh|USD|[$€£])\.?\s?\d(?: \d{3}){2}(?!${GAP}\d)`;
/** Seven digits or more. It stops before a date, so "19:30 24.12.2026" is not one long number. */
const NUMBER = String.raw`\+?\(?\d(?:${GAP}(?!${DATE})\d){6,}`;
const KEEP_OR_NUMBER = new RegExp(`(${DATE}|${PRICE})|${NUMBER}`, "gi");

/**
 * Takes out what we never collect, if someone types it: email addresses, phone numbers and links (a
 * plan link is a key to that plan). Times, prices and dates with a full year stay. When it is not
 * clear what a long number is, it goes.
 */
export function redact(words: string): string {
  return words
    .replace(EMAIL, "[email removed]")
    .replace(LINK, "[link removed]")
    .replace(KEEP_OR_NUMBER, (_hit, keep?: string) => keep ?? "[number removed]");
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
