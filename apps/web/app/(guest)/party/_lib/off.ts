/**
 * PARTIES off (packages/contracts/src/parties-switch.ts): every /party address is the ordinary "We can't
 * find that page". Read on each request, not when the site is built. The layout calls it so the answer is a
 * real 404; each page and its picture call it too, so no title or picture speaks of a party.
 */
import { notFound } from "next/navigation";
import { partiesOn } from "@tonightly/contracts";

export function notFoundWhenPartiesOff(): void {
  if (!partiesOn(process.env)) notFound();
}
