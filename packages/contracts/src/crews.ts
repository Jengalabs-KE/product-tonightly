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

// Crew invite link (plg3c). The owner makes it, turns it off, remakes it; a signed-in person joins by it.
/** A link code: random, URL-safe, at least 10 characters. */
export const CrewLinkCode = z.string().regex(/^[A-Za-z0-9_-]{10,32}$/);
export const CrewLink = z.object({ code: CrewLinkCode, createdAt: IsoTime });
/** `link` is null when the Crew has no live link (never made, or turned off). */
export const CrewLinkResponse = z.object({ link: CrewLink.nullable() });
export const JoinCrewBody = z.strictObject({ linkCode: CrewLinkCode });
/** `alreadyMember`: the person was in the Crew already, so nothing was added. */
export const JoinCrewResponse = z.object({ crewId: Uuid, alreadyMember: z.boolean() });
