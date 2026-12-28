/**
 * A table this person has just saved, so the confirmation settles and buzzes once when it is first drawn
 * (M8-04). Marked at the tap, shown only once the booking says confirmed. In memory only.
 */
import { forgetWithPerson } from "@/src/shell/personMemory";

const fresh = new Set<string>();
forgetWithPerson(() => fresh.clear());

export const markJustBooked = (planId: string): void => { fresh.add(planId); };
export const clearJustBooked = (planId: string): void => { fresh.delete(planId); };
export const isJustBooked = (planId: string): boolean => fresh.has(planId);
