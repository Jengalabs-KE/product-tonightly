/**
 * The menu reader behind POST /venues/:placeId/menu/extractions. The real reader is B26's or
 * B28's (plan/03, "S first; L on low confidence"): no tools, fixed output, may-contain only, never
 * allergens. Until it is plugged in, the default reader reads nothing and the reading fails with a
 * plain message, so the venue types its dishes by hand. No paid model or service is called here.
 */
import type { DraftItem } from "../../../../../packages/contracts/src/venues";

export type ReadInput =
  | { kind: "upload"; files: { bucket: string; path: string; contentType: string }[] }
  | { kind: "link"; url: string };

export interface MenuReader {
  /** Dishes read from the menu. Throw to fail the reading (the message is not shown to the venue). */
  read(input: ReadInput, ctx: { placeId: string; category: string }): Promise<DraftItem[]>;
}

export class ReaderNotOnYet extends Error {
  constructor() {
    super("menu reader not switched on");
    this.name = "ReaderNotOnYet";
  }
}

export const noMenuReader: MenuReader = {
  async read() {
    throw new ReaderNotOnYet();
  },
};
