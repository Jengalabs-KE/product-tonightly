/** Telling "something of ours is down" apart from a real "no". An outage never lets anyone further in. */

export const OUTAGE_MESSAGE = "Something is wrong on our side. Try again in a few minutes.";
export const OUTAGE_PATH = "/refused?why=unavailable";

/** No answer at all, or a server error. A refusal (4xx) is not an outage. */
export function isDown(error: { status?: number } | null | undefined): boolean {
  return !!error && (!error.status || error.status >= 500);
}

/** Down, or too busy to say: the question was not answered. */
export function isUnanswered(error: { status?: number } | null | undefined): boolean {
  return isDown(error) || error?.status === 429;
}
