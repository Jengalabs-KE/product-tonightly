import { androidAppLinks, appLinkFile } from "@/src/consumer/lib/appLinks";

// Read on each request, so setting the id needs no new build.
export const dynamic = "force-dynamic";
export const GET = () => appLinkFile(androidAppLinks(process.env));
