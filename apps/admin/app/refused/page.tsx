import { signOut } from "@/src/server/actions.ts";

export const metadata = { title: "Not allowed" };

export default async function Refused({ searchParams }: { searchParams: Promise<{ why?: string }> }) {
  const { why } = await searchParams;
  return (
    <div className="center" data-testid="refused">
      <h1>Not allowed</h1>
      {why === "gateway" ? (
        <p>The admin console opens only through the team&apos;s access gateway (single sign-on with two-factor). Ask the founder for access.</p>
      ) : (
        <p>This console is for the Tonightly team. Your account has no staff role, or it is suspended.</p>
      )}
      <form action={signOut}>
        <button type="submit">Sign out</button>
      </form>
    </div>
  );
}
