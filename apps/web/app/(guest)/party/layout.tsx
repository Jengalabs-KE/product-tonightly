import { notFoundWhenPartiesOff } from "./_lib/off";

// The setting (PARTIES) is read on each request, not when the site is built.
export const dynamic = "force-dynamic";

/** Parties are behind one setting. Above the pages' loading state, so a closed address answers 404 at once. */
export default function PartyLayout({ children }: { children: React.ReactNode }) {
  notFoundWhenPartiesOff();
  return children;
}
