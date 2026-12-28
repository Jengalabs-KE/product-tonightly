import { z } from "zod";
import { DeviceId, IsoTime, PhoneInput, Platform, StaffRole, Uuid } from "./common";

export const UserKind = z.enum(["member", "guest"]);

/** The signed-in person, as they see themselves. */
export const Me = z.object({
  id: Uuid,
  kind: UserKind,
  firstName: z.string().nullable(),
  handle: z.string().nullable(),
  photoPath: z.string().nullable(),
  cityId: Uuid.nullable(),
  language: z.string(),
  /** From before pxanyage, when sign-up asked. False says nothing: it was both "no" and "never answered". Rules nothing in or out. */
  declared18Plus: z.boolean(),
  /** They said themselves they are under 18, so 18+ and 21+ places are left out for them. False is no answer. */
  saidUnder18: z.boolean().optional(),
  hasPhone: z.boolean(),
  staffRoles: z.array(StaffRole),
  createdAt: IsoTime,
  /**
   * Set only on the session a person gets by signing in while their account waits to be deleted:
   * when it will be deleted. Every route but the privacy ones treats them as signed out, so the app
   * should open Me > Privacy, where they can keep the account.
   */
  deleteAt: IsoTime.nullable().optional(),
  /** Set only for someone signed in with a tester's invite code (pt1): they see the feedback button (pt5). */
  tester: z.boolean().optional(),
});
export type Me = z.infer<typeof Me>;

export const Session = z.object({
  accessToken: z.string(),
  /** Use once. Every refresh returns a new one; an old one used again ends the session. */
  refreshToken: z.string(),
  /** When the access token stops working. Refresh before then. */
  expiresAt: IsoTime,
  /** When the session ends for good (guests: the Plan's date plus 7 days). */
  sessionEndsAt: IsoTime,
  sessionId: Uuid,
  isNewAccount: z.boolean(),
  /**
   * Said by a sign-in (never a refresh) to a full account. True: no record of agreeing to the terms, so ask. False: there
   * is one. Missing: a web guest, or an API from before this. An app must not take that for a record.
   */
  askTerms: z.boolean().optional(),
  user: Me,
});
export type Session = z.infer<typeof Session>;

export const OtpStartBody = z.strictObject({
  phone: PhoneInput,
  deviceId: DeviceId.optional(),
});
export const OtpStartResponse = z.object({
  sent: z.literal(true),
  expiresInSeconds: z.number().int(),
  resendAfterSeconds: z.number().int(),
  /** "invite": nothing was sent; ask for the person's own invite code (the test group). Missing: a texted 6-digit code. */
  codeKind: z.enum(["sms", "invite"]).optional(),
});

export const GuestDetails = z.strictObject({
  firstName: z.string().trim().min(1).max(40),
});

export const OtpVerifyBody = z.strictObject({
  phone: PhoneInput,
  /** The texted 6 digits, or a tester's invite code: 10 letters and digits, with or without the dash. */
  code: z.string().regex(/^(\d{6}|[A-Za-z0-9]{5}-?[A-Za-z0-9]{5})$/),
  deviceId: DeviceId.optional(),
  platform: Platform.optional(),
  /** Web guests joining a Plan by link: creates a guest account if the number is new. */
  guest: GuestDetails.optional(),
});

export const RefreshBody = z.strictObject({ refreshToken: z.string().min(20).max(200) });

export const GoogleSignInBody = z.strictObject({
  idToken: z.string().min(20).max(4096),
  nonce: z.string().min(8).max(128).optional(),
  deviceId: DeviceId.optional(),
  platform: Platform.optional(),
});

export const AppleSignInBody = z.strictObject({
  idToken: z.string().min(20).max(4096),
  /** The raw nonce; the token carries its SHA-256. Required, so a replayed token is refused. */
  nonce: z.string().min(8).max(128),
  /** Apple sends the name only on the first sign-in, to the app, not in the token. */
  firstName: z.string().trim().min(1).max(40).optional(),
  deviceId: DeviceId.optional(),
  platform: Platform.optional(),
});

export const SessionSummary = z.object({
  id: Uuid,
  method: z.enum(["phone", "google", "apple"]),
  platform: Platform.nullable(),
  createdAt: IsoTime,
  lastUsedAt: IsoTime,
  expiresAt: IsoTime,
  current: z.boolean(),
});
export const SessionList = z.object({ sessions: z.array(SessionSummary) });

export const StaffRoleRow = z.object({
  userId: Uuid,
  role: StaffRole,
  grantedBy: Uuid.nullable(),
  createdAt: IsoTime,
});
export const StaffRoleList = z.object({ roles: z.array(StaffRoleRow) });
export const GrantStaffRoleBody = z.strictObject({ userId: Uuid, role: StaffRole });
export const EndedSessions = z.object({ ended: z.number().int() });
