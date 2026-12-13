import "server-only";
import type { Staff } from "../server/session.ts";
import { staffClient } from "../server/supabase.ts";
import { nairobiDay, splitAdvisories, type AdvisoryRow } from "./rules.ts";

/**
 * The advisories screen's reads, as the signed-in staff member (row-level security: ops and the
 * founder read the rows). A failed read throws, so the page shows the error, never an empty list.
 */
export async function advisoryOverview(staff: Staff) {
  const c = staffClient(staff.accessToken);
  const today = nairobiDay();
  const since = new Date(Date.now() - 14 * 86_400_000).toISOString().slice(0, 10);
  const [adv, areas] = await Promise.all([
    c.from("area_advisories")
      .select("id, area_id, first_day, last_day, level, message, raised_by, raised_at, lifted_at, areas(name)")
      .gte("last_day", since)
      .order("first_day", { ascending: true })
      .limit(200),
    c.from("areas").select("id, name, cities(slug)").order("name", { ascending: true }).limit(500),
  ]);
  if (adv.error) throw new Error(`Could not read advisories: ${adv.error.message}`);
  if (areas.error) throw new Error(`Could not read areas: ${areas.error.message}`);
  const rows: AdvisoryRow[] = (adv.data ?? []).map((r) => {
    const a = (r as { areas?: { name?: string } | { name?: string }[] | null }).areas;
    const name = Array.isArray(a) ? a[0]?.name : a?.name;
    return { ...(r as unknown as Omit<AdvisoryRow, "area">), area: name ?? "Unknown area" };
  });
  const areaList = (areas.data ?? []).map((a) => {
    const city = (a as { cities?: { slug?: string } | { slug?: string }[] | null }).cities;
    const slug = Array.isArray(city) ? city[0]?.slug : city?.slug;
    return { id: a.id as string, name: a.name as string, city: slug ?? "" };
  });
  return { today, ...splitAdvisories(rows, today), areas: areaList };
}
