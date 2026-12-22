import { Frame } from "../../_components/guest/Frame";
import { Logo } from "../../_components/guest/Logo";

const bar = (width: string, height: number, marginTop = 0) => <span className="pg-skel" style={{ width, height, marginTop }} />;

/**
 * Shown while the server asks the API for the plan: the shape of the page that is coming (the poster,
 * then the places), with no plan data in it. Still: no shimmer and no ring.
 */
export default function GuestPlanLoading() {
  return (
    <Frame bar="wide">
      <div className="pg-hero" aria-hidden>
        <div className="pg-hero-top">
          <Logo height={22} tone="white" />
          <span className="pg-bar-note">No app needed</span>
        </div>
        {bar("8rem", 26)}
        {bar("70%", 28, 10)}
        {bar("45%", 16, 8)}
      </div>
      <div className="pg-section pg-pad" role="status" aria-live="polite" data-testid="plan-loading">
        <span className="tn-sr">Opening your plan…</span>
        {bar("60%", 22)}
        {bar("80%", 16, 8)}
        <div className="pg-stack" aria-hidden>
          {[0, 1].map((i) => (
            <div key={i} className="pg-opt">
              <span className="pg-thumb" />
              <div className="pg-opt-body">
                {bar("75%", 16)}
                {bar("50%", 12, 8)}
              </div>
              {bar("4.5rem", 44)}
            </div>
          ))}
        </div>
      </div>
    </Frame>
  );
}
