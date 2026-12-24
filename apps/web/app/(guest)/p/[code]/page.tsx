import type { Metadata } from "next";
import { getPlanPreview } from "../../_lib/server";
import { isEndedStatus } from "../../_lib/guest/contract";
import { loadCard } from "../../_lib/guest/session";
import { guestPlanMetadata } from "../../_lib/guest/metadata";
import { PlanApp } from "../../_components/plan/PlanApp";
import { GuestApp } from "../../_components/guest/GuestApp";
import { IDecideGuest, type IDecideCardData } from "../../_components/guest/IDecideGuest";
import { Message } from "../../_components/guest/Message";

type Props = { params: Promise<{ code: string }> };

/**
 * The share link a guest taps in WhatsApp: /p/<code>. A guest needs no account: the first tap joins
 * them with a browser token. A wrong or ended token, or an expired link, shows one message and no
 * plan data. Where the API has no guest-token routes yet, the page falls back to the earlier
 * phone-and-code page (PlanApp), so the link never stops working.
 */
export default async function GuestPlanPage({ params }: Props) {
  const { code } = await params;
  const r = await loadCard(code);
  if (r.ok) {
    // plan/25: an "I decide" link says itself that it is off.
    if (r.value.iDecide && r.value.status !== "expired" && r.value.status !== "happened") {
      return <IDecideGuest code={code} initial={r.value as IDecideCardData} />;
    }
    if (isEndedStatus(r.value.status)) return <Message kind={r.value.status === "cancelled" ? "called_off" : "ended"} code={code} by={r.value.organiser} joined={r.value.you != null} />;
    return <GuestApp code={code} initial={r.value} />;
  }
  if (r.reason === "gone") return <Message kind="gone" code={code} />;
  if (r.reason === "bad_token") return <Message kind="bad_token" code={code} />;
  if (r.reason === "unavailable") return <Message kind="unavailable" code={code} />;
  // "unsupported": no guest-token routes on this API yet. The earlier page still works.
  const p = await getPlanPreview(code);
  return p.ok ? <PlanApp code={code} preview={p.preview} /> : <PlanApp code={code} preview={null} gone={p.reason} />;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { code } = await params;
  return guestPlanMetadata(code, `/p/${code}`);
}
