/**
 * AL alert producers (plan/13 row AL): the Thursday weekend-plan nudge to Crew organisers and
 * saved-place alerts (a new event or offer at a saved place). They only queue rows in
 * public.notifications; the existing drain sends them through the policy.
 *
 * Wiring (outside this folder, one line each, for whoever owns src/jobs.ts and src/index.ts):
 *   - `notify.thursday_ideas` calls `produceThursdayNudge` (it shares the `thursday_plan:<week>` key
 *     with `produceThursdayIdeas`, so running both never sends two in a week);
 *   - `notify.alerts` calls `produceSavedPlaceAlerts` in place of `produceFavouritePlaceEvents`;
 *   - src/index.ts adds `export * from "./producers/index";`.
 */
export { produceThursdayNudge, type ThursdayNudgeResult } from "./thursday-nudge";
export { produceSavedPlaceAlerts, type SavedPlaceResult } from "./saved-place";
export {
  optOutReason,
  pickSavedPlaceAlerts,
  savedPlaceKey,
  thursdayKey,
  thursdayWindow,
  THURSDAY_FROM_MIN,
  THURSDAY_TO_MIN,
  type OptOutInput,
  type SavedPlaceCandidate,
  type ThursdayWindow,
} from "./rules";
