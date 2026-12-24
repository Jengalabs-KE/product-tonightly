// A venue saved its listing or replied to a Take: the public place page must not stay old until its cache
// runs out. Only someone the API shows the venue's listing to (its team) can ask for this.
import { revalidateTag } from "next/cache";
import { API_URL_SERVER } from "@/src/consumer/lib/config";
import { placeTag } from "@/src/consumer/lib/place-tag";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function POST(req: Request, { params }: { params: Promise<{ placeId: string }> }) {
  const { placeId } = await params;
  if (!UUID.test(placeId)) return new Response(null, { status: 404 });
  const authorization = req.headers.get("authorization");
  if (!authorization) return new Response(null, { status: 401 });
  const device = req.headers.get("x-device-id");
  try {
    const res = await fetch(`${API_URL_SERVER}/venues/${placeId}/listing`, {
      cache: "no-store",
      headers: { authorization, ...(device ? { "x-device-id": device } : {}) },
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) return new Response(null, { status: res.status });
  } catch {
    return new Response(null, { status: 503 });
  }
  // Gone at once: the next visit waits for fresh data instead of being served the old page.
  revalidateTag(placeTag(placeId), { expire: 0 });
  return new Response(null, { status: 204 });
}
