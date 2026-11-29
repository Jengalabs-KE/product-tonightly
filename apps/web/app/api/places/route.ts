import { createApi, NAIROBI_BBOX } from "@tonightly/core";

// The browser talks only to this app; the database URL and key stay on the server.
export const dynamic = "force-dynamic";

export async function GET() {
  const url = process.env.SUPABASE_URL ?? process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.SUPABASE_ANON_KEY ?? process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anonKey) {
    return Response.json(
      { error: "SUPABASE_URL and SUPABASE_ANON_KEY are not set. Run pnpm env:local." },
      { status: 500 },
    );
  }
  try {
    const rows = await createApi({ url, anonKey }).placePinRows(NAIROBI_BBOX);
    return Response.json(
      { area: "nairobi", rows },
      { headers: { "Cache-Control": "public, max-age=300" } },
    );
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return Response.json({ error: `Could not load places: ${message}` }, { status: 502 });
  }
}
