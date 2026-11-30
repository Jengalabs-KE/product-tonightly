import { redirect } from "next/navigation";
import { currentSession } from "@/src/server/session.ts";
import { landingFor } from "@/src/lib/roles.ts";
import { SignInForm } from "./SignInForm.tsx";

export const dynamic = "force-dynamic";
export const metadata = { title: "Sign in" };

export default async function SignIn() {
  const s = await currentSession();
  if (s.kind === "staff") redirect(landingFor(s.staff.roles));
  if (s.kind === "gateway_missing") redirect("/refused?why=gateway");
  return (
    <div className="center">
      <h1>Tonightly admin</h1>
      <p className="muted">For the Tonightly team only. Sign in with your work email; we send a one-time code.</p>
      <SignInForm />
    </div>
  );
}
