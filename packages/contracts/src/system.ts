import { z } from "zod";
import { IsoTime } from "./common";

export const Health = z.object({
  ok: z.boolean(),
  database: z.enum(["ok", "down"]),
  /** Last time a worker said it was alive; null if none has run. */
  workerSeenAt: IsoTime.nullable(),
  time: IsoTime,
});
export const Version = z.object({
  name: z.literal("tonightly-api"),
  version: z.string(),
  commit: z.string().nullable(),
  contract: z.string(),
  engine: z.string(),
});
