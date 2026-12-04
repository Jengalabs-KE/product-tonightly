import { z } from "zod";
import { IsoTime, Uuid } from "./common";

export const CrewMember = z.object({
  userId: Uuid,
  role: z.enum(["owner", "member"]),
  firstName: z.string().nullable(),
  photoPath: z.string().nullable(),
  joinedAt: IsoTime,
});
/** The crew's usual night as an ISO weekday: Monday = 1 to Sunday = 7. Null: no usual day. */
export const UsualDay = z.number().int().min(1).max(7);

export const Crew = z.object({
  id: Uuid,
  name: z.string(),
  cityId: Uuid.nullable(),
  /** K23 (plan/12): the weekly prompt goes out at 18:00 the day before this day. Null: no prompt. */
  usualDay: UsualDay.nullable(),
  myRole: z.enum(["owner", "member"]),
  members: z.array(CrewMember),
  createdAt: IsoTime,
});
export const CrewResponse = z.object({ crew: Crew });
export const CrewSummary = z.object({
  id: Uuid,
  name: z.string(),
  memberCount: z.number().int(),
  myRole: z.enum(["owner", "member"]),
});
export const CrewList = z.object({ crews: z.array(CrewSummary) });

export const CreateCrewBody = z.strictObject({
  name: z.string().trim().min(1).max(60),
  cityId: Uuid.optional(),
  memberIds: z.array(Uuid).max(39).optional(),
});
/** Rename, set the usual day (null clears it and stops the weekly prompt), or both. */
export const UpdateCrewBody = z
  .strictObject({
    name: z.string().trim().min(1).max(60),
    usualDay: UsualDay.nullable(),
  })
  .partial()
  .refine((b) => b.name !== undefined || b.usualDay !== undefined, { message: "send a name, a usual day, or both" });
export const AddCrewMemberBody = z.strictObject({ userId: Uuid });
