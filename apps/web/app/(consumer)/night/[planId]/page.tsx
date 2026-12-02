import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { RequireSignIn } from "@/src/consumer/session/RequireSignIn";
import { NightPage } from "../_night/NightPage";

export const metadata: Metadata = { title: "The night", robots: { index: false } };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function NightRoute({ params }: { params: Promise<{ planId: string }> }) {
  const { planId } = await params;
  if (!UUID.test(planId)) notFound();
  return (
    <RequireSignIn title="Sign in to see the night" body="Plans are private to the people in them.">
      <NightPage planId={planId} />
    </RequireSignIn>
  );
}
