import { redirect } from "next/navigation";
import { currentSession } from "@/src/server/session.ts";
import { landingFor } from "@/src/lib/roles.ts";
import { OUTAGE_PATH } from "@/src/server/outage.ts";
import { SignInForm } from "./SignInForm.tsx";

export const dynamic = "force-dynamic";
export const metadata = { title: "Sign in" };

export default async function SignIn({ searchParams }: { searchParams: Promise<{ expired?: string }> }) {
  const { expired } = await searchParams;
  const s = await currentSession();
  if (s.kind === "staff") redirect(landingFor(s.staff.roles));
  if (s.kind === "unavailable") redirect(OUTAGE_PATH);
  if (s.kind === "gateway_missing") redirect("/refused?why=gateway");
  return (
    <div className="center">
      <h1>Plansy admin</h1>
      <p className="muted">For the Plansy team only. Sign in with your work email; we send a one-time sign-in link and code.</p>
      {expired ? <p className="msg bad">That sign-in link has expired or was already used. Ask for a new one.</p> : null}
      <SignInForm />
    </div>
  );
}
