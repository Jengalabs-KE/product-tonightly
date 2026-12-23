import { alreadyHere, IF_THATS_YOU } from "../../_lib/guest/signedIn";

/** Said before the tap, so nobody joins under their own name by surprise. */
export const signedInLine = (firstName: string | null) => `You're signed in${firstName ? ` as ${firstName}` : ""}, so your answer counts as you.`;

/**
 * Someone is signed in on the guest page. With no guest here, their answer is theirs. When this browser already
 * holds a guest's place, the page does not guess whose it is: they say so, and only their yes moves it.
 */
export function SignedInHere({ firstName, guest, busy, onMe, onNotMe }: {
  firstName: string | null; guest: string | null; busy: boolean; onMe: () => void; onNotMe: () => void;
}) {
  if (guest === null) return <p className="pg-fn" style={{ marginBottom: 12 }} data-testid="as-you">{signedInLine(firstName)}</p>;
  return (
    <div className="pg-panel" data-testid="whose-place">
      <p className="pg-label">{alreadyHere(guest)}</p>
      <p className="pg-sub">You&apos;re signed in{firstName ? ` as ${firstName}` : ""}. {IF_THATS_YOU}</p>
      <div className="pg-center">
        <button type="button" className="pg-btn pg-btn--sm" disabled={busy} onClick={onMe}>That&apos;s me, move it to my account</button>
        <button type="button" className="pg-btn pg-btn--sm pg-btn--plain" disabled={busy} onClick={onNotMe}>That&apos;s not me</button>
      </div>
    </div>
  );
}
