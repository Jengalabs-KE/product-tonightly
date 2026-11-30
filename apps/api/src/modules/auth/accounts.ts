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
  hasPhone: boolean;
  staffRoles: StaffRole[] | null;
  createdAt: Date;
}

export async function loadMeTx(tx: Tx, userId: string): Promise<Me> {
  const [r] = await tx<MeRow[]>`
    select u.id, u.kind, u.first_name, u.handle, u.photo_path, u.city_id, u.language,
           u.declared_18_plus, u.phone_hash is not null as has_phone, u.created_at,
           (select array_agg(s.role order by s.role) from public.staff_roles s where s.user_id = u.id) as staff_roles
      from public.users u where u.id = ${userId} and u.deleted_at is null`;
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
    hasPhone: r.hasPhone,
    staffRoles: r.staffRoles ?? [],
    createdAt: isoReq(r.createdAt),
  };
}

export function loadMe(deps: Deps, userId: string): Promise<Me> {
  return deps.db.service(userId, (tx) => loadMeTx(tx, userId));
}
