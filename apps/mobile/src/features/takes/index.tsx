/**
 * B17 Takes: the composer, one Take with its comments, and the Takes on a place or event.
 * Screens read their own query parameters (see ../me/nav.ts for where each one lives today).
 */
import { useLocalSearchParams } from "expo-router";
import { NotFoundScreen as NotFound } from "@/src/shell/NotFound";
import { isUuid, param } from "../me/nav";
import { Composer } from "./Composer";
import { PlaceTakes } from "./PlaceTakes";
import { PlanTake } from "./PlanTake";
import { TakeView } from "./TakeView";

export { Composer } from "./Composer";
export { DidYouGoCard } from "./DidYouGo";
export { PlaceTakes } from "./PlaceTakes";
export { TakeView } from "./TakeView";

type P = Record<string, string | string[] | undefined>;

/** Write a Take: `kind` (place or event), `id`, optional `name`, `plan` and `edit` (a Take ID); or only `planId` (B12's `/plan/<id>/take`). */
export function NewTakeScreen({ params: given }: { params?: P } = {}) {
  const local = useLocalSearchParams<P>();
  const p = given ?? local;
  const kind = param(p.kind);
  const id = param(p.id);
  const plan = param(p.plan) ?? param(p.planId);
  const edit = param(p.edit);
  // From a Plan's "How was it?" (`/plan/<id>/take`): the Plan says what to review.
  if (!kind && !id && isUuid(plan)) return <PlanTake planId={plan} />;
  if ((kind !== "place" && kind !== "event") || !isUuid(id)) return <NotFound />;
  return <Composer target={{ kind, id, name: param(p.name) }} planId={isUuid(plan) ? plan : undefined} editId={isUuid(edit) ? edit : undefined} />;
}

/** One Take: `id`. */
export function TakeScreen({ params: given }: { params?: P } = {}) {
  const local = useLocalSearchParams<P>();
  const p = given ?? local;
  const id = param(p.id);
  return isUuid(id) ? <TakeView takeId={id} posted={param(p.posted) === "1"} /> : <NotFound />;
}

/** Takes on a place or event: `kind`, `id`, optional `name`. */
export function PlaceTakesScreen({ params: given }: { params?: P } = {}) {
  const local = useLocalSearchParams<P>();
  const p = given ?? local;
  const kind = param(p.kind);
  const id = param(p.id);
  if ((kind !== "place" && kind !== "event") || !isUuid(id)) return <NotFound />;
  return <PlaceTakes target={{ kind, id, name: param(p.name) }} />;
}
