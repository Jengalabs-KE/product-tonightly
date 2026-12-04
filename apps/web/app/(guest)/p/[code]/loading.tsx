import { Frame } from "../../_components/guest/Frame";

/**
 * Shown while the server asks the API for the plan. No plan data, only a calm line, so a slow
 * connection never shows an empty or half-built page.
 */
export default function GuestPlanLoading() {
  return (
    <Frame>
      <section className="pg-msg" role="status" aria-live="polite" data-testid="plan-loading">
        <h1 className="pg-h2">Opening your plan…</h1>
        <p className="pg-lead">One moment.</p>
      </section>
    </Frame>
  );
}
