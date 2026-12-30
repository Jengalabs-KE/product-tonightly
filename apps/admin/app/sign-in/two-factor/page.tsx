import { redirect } from "next/navigation";
import { currentSession } from "@/src/server/session.ts";
import { signOut } from "@/src/server/actions.ts";
import { OUTAGE_PATH } from "@/src/server/outage.ts";
import { TwoFactorForm } from "./TwoFactorForm.tsx";

export const dynamic = "force-dynamic";
export const metadata = { title: "Second step" };

export default async function TwoFactor() {
  const s = await currentSession();
  if (s.kind === "unavailable") redirect(OUTAGE_PATH);
  if (s.kind === "none") redirect("/sign-in");
  if (s.kind === "staff") redirect("/");
  if (s.kind !== "needs_mfa") redirect("/refused?why=not-staff");
  return (
    <div className="center">
      <h1>One more step</h1>
      <p className="muted">Staff accounts need a second factor. Enter the 6-digit code from your authenticator app.</p>
      <TwoFactorForm />
      <form action={signOut} style={{ marginTop: 12 }}>
        <button type="submit">Sign out, or use another account</button>
      </form>
    </div>
  );
}
