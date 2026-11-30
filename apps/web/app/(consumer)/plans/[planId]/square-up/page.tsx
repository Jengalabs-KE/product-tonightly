import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { SquareUp } from "@/src/consumer/plan/SquareUp";
import { RequireSignIn } from "@/src/consumer/session/RequireSignIn";

export const metadata: Metadata = { title: "Square up", robots: { index: false } };

export default async function SquareUpPage({ params }: { params: Promise<{ planId: string }> }) {
  const { planId } = await params;
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(planId)) notFound();
  return <RequireSignIn title="Sign in to square up"><SquareUp planId={planId} /></RequireSignIn>;
}
