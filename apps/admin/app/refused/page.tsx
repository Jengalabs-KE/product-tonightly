import { signOut } from "@/src/server/actions.ts";
import { OUTAGE_MESSAGE } from "@/src/server/outage.ts";

export async function generateMetadata({ searchParams }: { searchParams: Promise<{ why?: string }> }) {
  return { title: (await searchParams).why === "unavailable" ? "Try again soon" : "Not allowed" };
}

export default async function Refused({ searchParams }: { searchParams: Promise<{ why?: string }> }) {
  const { why } = await searchParams;
  if (why === "unavailable") {
    return (
      <div className="center" data-testid="unavailable">
        <h1>Plansy admin</h1>
        <p role="alert">{OUTAGE_MESSAGE}</p>
        <a href="/">Try again</a>
      </div>
    );
  }
  return (
    <div className="center" data-testid="refused">
      <h1>Not allowed</h1>
      {why === "gateway" ? (
        <p>The admin console opens only through the team&apos;s access gateway (single sign-on with two-factor). Ask the founder for access.</p>
      ) : (
        <p>This console is for the Plansy team. Your account has no staff role, or it is suspended.</p>
      )}
      <form action={signOut}>
        <button type="submit">Sign out</button>
      </form>
    </div>
  );
}
