import { Nav } from "@/src/components/Nav.tsx";
import { signOut } from "@/src/server/actions.ts";
import { homeCounts } from "@/src/server/data.ts";
import { requireStaff } from "@/src/server/session.ts";
import { screensFor, type ScreenId } from "@/src/lib/roles.ts";

export const dynamic = "force-dynamic";

export default async function ConsoleLayout({ children }: { children: React.ReactNode }) {
  const staff = await requireStaff();
  const counts = await homeCounts(staff).catch(() => ({}) as Awaited<ReturnType<typeof homeCounts>>);
  const badges: Partial<Record<ScreenId, number>> = {
    queue: counts.queueUrgent || undefined,
    takedowns: counts.takedownsOpen?.length || undefined,
    moderation: (counts.reportsOpen ?? 0) + (counts.appealsOpen ?? 0) || undefined,
    claims: counts.claimsPending || undefined,
    bookings: counts.bookingsStuck || undefined,
    cost: counts.breakersTripped || undefined,
  };
  return (
    <div className="shell">
      <aside className="nav">
        <div className="brand">Tonightly admin</div>
        <div className="who" data-testid="who">
          {staff.firstName} · {staff.roles.join(", ")}
        </div>
        <Nav screens={screensFor(staff.roles)} badges={badges} />
        <form action={signOut}>
          <button type="submit">Sign out</button>
        </form>
      </aside>
      <main className="main">{children}</main>
    </div>
  );
}
