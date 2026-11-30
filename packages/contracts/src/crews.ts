import { z } from "zod";
import { IsoTime, Uuid } from "./common";

export const CrewMember = z.object({
  userId: Uuid,
  role: z.enum(["owner", "member"]),
  firstName: z.string().nullable(),
  photoPath: z.string().nullable(),
  joinedAt: IsoTime,
});
export const Crew = z.object({
  id: Uuid,
  name: z.string(),
  cityId: Uuid.nullable(),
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
export const UpdateCrewBody = z.strictObject({ name: z.string().trim().min(1).max(60) });
export const AddCrewMemberBody = z.strictObject({ userId: Uuid });
