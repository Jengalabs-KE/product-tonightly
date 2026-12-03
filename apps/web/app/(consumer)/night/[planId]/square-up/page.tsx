import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { RequireSignIn } from "@/src/consumer/session/RequireSignIn";
import { SquareUpPage } from "../../_night/SquareUpPage";

export const metadata: Metadata = { title: "Square up", robots: { index: false } };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function SquareUpRoute({ params }: { params: Promise<{ planId: string }> }) {
  const { planId } = await params;
  if (!UUID.test(planId)) notFound();
  return (
    <RequireSignIn title="Sign in to square up" body="Square up is private to the people in the plan.">
      <SquareUpPage planId={planId} />
    </RequireSignIn>
  );
}
