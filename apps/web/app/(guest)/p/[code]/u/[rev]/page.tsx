/**
 * /p/<code>/u/<version>: the link in an "I decide" update (plan/25). WhatsApp keeps the picture it drew
 * for a link, so each update has a new address. It opens the same page, always as the plan stands now.
 */
import type { Metadata } from "next";
import { guestPlanMetadata } from "../../../../_lib/guest/metadata";
import GuestPlanPage from "../../page";

type Props = { params: Promise<{ code: string; rev: string }> };

export default GuestPlanPage;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { code, rev } = await params;
  return guestPlanMetadata(code, /^\d{1,9}$/.test(rev) ? `/p/${code}/u/${rev}` : `/p/${code}`);
}
