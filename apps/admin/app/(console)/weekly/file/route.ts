import { requireStaff } from "@/src/server/session.ts";
import { readWeekly } from "@/src/server/weekly.ts";

/**
 * The weekly summary as a file. A route has no layout around it, so it asks who is signed in itself:
 * signed out goes to sign-in, a role without the screen gets 404.
 */
export async function GET(request: Request): Promise<Response> {
  const staff = await requireStaff("weekly");
  const week = new URL(request.url).searchParams.get("week") ?? undefined;
  const read = await readWeekly(staff, week);
  const headers = { "cache-control": "no-store", "x-content-type-options": "nosniff" };
  if (!read.ok) return new Response(read.message, { status: 503, headers: { ...headers, "content-type": "text/plain; charset=utf-8" } });
  return new Response(read.report.file.text, {
    headers: {
      ...headers,
      "content-type": "text/markdown; charset=utf-8",
      "content-disposition": `attachment; filename="${read.report.file.name}"`,
    },
  });
}
