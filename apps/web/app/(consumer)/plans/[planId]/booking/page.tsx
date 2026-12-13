import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { SelfBookingScreen } from "@/src/consumer/plan/SelfBooking";
import { RequireSignIn } from "@/src/consumer/session/RequireSignIn";

export const metadata: Metadata = { title: "Booking", robots: { index: false } };

export default async function BookingPage({ params }: { params: Promise<{ planId: string }> }) {
  const { planId } = await params;
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(planId)) notFound();
  return <RequireSignIn title="Sign in to see this booking"><SelfBookingScreen planId={planId} /></RequireSignIn>;
}
