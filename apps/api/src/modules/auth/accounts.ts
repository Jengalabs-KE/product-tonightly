import type { Me, StaffRole } from "@tonightly/contracts";
import { randomUUID } from "node:crypto";
import type { Deps } from "../../deps";
import { isoReq, type Tx } from "../../lib/db";
import { notFound } from "../../lib/errors";

/** Creates the account anchor in auth.users and the account row. Returns the new ID. */
export async function createAccount(tx: Tx, a: { kind: "member" | "guest"; firstName: string | null }): Promise<string> {
  const id = randomUUID();
  await tx`select private.create_auth_anchor(${id})`;
  await tx`insert into public.users (id, kind, first_name) values (${id}, ${a.kind}, ${a.firstName})`;
  return id;
}

interface MeRow {
  id: string;
  kind: "member" | "guest";
  firstName: string | null;
  handle: string | null;
  photoPath: string | null;
  cityId: string | null;
  language: string;
  declared18Plus: boolean;
  saidUnder18: boolean;
  hasPhone: boolean;
  staffRoles: StaffRole[] | null;
  createdAt: Date;
  deletedAt: Date | null;
  tester: boolean;
}

/**
 * A tester: signed in, now, with a live invite code (pt1). Cancelling the code ends those sessions,
 * and a code that has ended counts no more. An API database query to select or test.
 */
export const isTester = (tx: Tx, userId: string) => tx`exists (
  select 1 from public.api_sessions s join public.tester_codes c on c.id = s.tester_code_id
   where s.user_id = ${userId} and s.revoked_at is null and s.expires_at > now() and c.cancelled_at is null and c.ends_at > now())`;

/**
 * The signed-in person. An account waiting for deletion (`deleted_at` in the future) is found only
 * with `pendingDeletionOk`: sign-in and refresh use it, so the person can come back within the grace
 * days and keep the account (privacy README). Every other caller still gets "No such account".
 */
export async function loadMeTx(tx: Tx, userId: string, opts: { pendingDeletionOk?: boolean } = {}): Promise<Me> {
  const [r] = await tx<MeRow[]>`
    select u.id, u.kind, u.first_name, u.handle, u.photo_path, u.city_id, u.language,
           u.declared_18_plus, u.said_under_18, u.phone_hash is not null as has_phone, u.created_at, u.deleted_at,
           ${isTester(tx, userId)} as tester,
           (select array_agg(s.role order by s.role) from public.staff_roles s where s.user_id = u.id) as staff_roles
      from public.users u
     where u.id = ${userId}
       and (u.deleted_at is null or (${opts.pendingDeletionOk === true} and u.deleted_at > now()))`;
  if (!r) throw notFound("No such account.");
  return {
    id: r.id,
    kind: r.kind,
    firstName: r.firstName,
    handle: r.handle,
    photoPath: r.photoPath,
    cityId: r.cityId,
    language: r.language,
    declared18Plus: r.declared18Plus,
    saidUnder18: r.saidUnder18,
    hasPhone: r.hasPhone,
    staffRoles: r.staffRoles ?? [],
    createdAt: isoReq(r.createdAt),
    ...(r.deletedAt ? { deleteAt: isoReq(r.deletedAt) } : {}),
    ...(r.tester ? { tester: true } : {}),
  };
}

export function loadMe(deps: Deps, userId: string): Promise<Me> {
  return deps.db.service(userId, (tx) => loadMeTx(tx, userId));
}
