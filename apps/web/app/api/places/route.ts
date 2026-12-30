import { createApi, NAIROBI_BBOX } from "@tonightly/core";

// The browser talks only to this app; the database URL and key stay on the server.
export const dynamic = "force-dynamic";

const UNAVAILABLE = "Places cannot be loaded right now.";

export async function GET() {
  const url = process.env.SUPABASE_URL ?? process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.SUPABASE_ANON_KEY ?? process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  // The answer says only that it failed: settings and causes go to the server's log.
  if (!url || !anonKey) {
    console.error("api/places: the database address or key is not set");
    return Response.json({ error: UNAVAILABLE }, { status: 500 });
  }
  try {
    const rows = await createApi({ url, anonKey }).placePinRows(NAIROBI_BBOX);
    return Response.json(
      { area: "nairobi", rows },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (err) {
    console.error("api/places: could not load places", err);
    return Response.json({ error: UNAVAILABLE }, { status: 502 });
  }
}
