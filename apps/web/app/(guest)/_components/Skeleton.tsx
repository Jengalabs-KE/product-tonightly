import type { ReactNode } from "react";

/*
 * Loading, in the shape of what is coming (design/MOTION.md): still blocks, no shimmer and no ring.
 * The words are for screen readers. Styles: `.g-skel*` in _styles/guest.css.
 */

export function Bar({ w = "100%", h = "0.875rem", round }: { w?: string; h?: string; round?: boolean }) {
  return <span className={round ? "g-skel g-skel-round" : "g-skel"} style={{ width: w, height: h }} />;
}

/** The invite card: who, what, when. */
export function HeroSkeleton() {
  return (
    <div className="g-hero" aria-hidden>
      <div className="g-hero-head">
        <Bar w="2.75rem" h="2.75rem" round />
        <div className="g-skel-lines">
          <Bar w="45%" />
          <Bar w="75%" h="1.75rem" />
        </div>
      </div>
      <Bar w="60%" />
    </div>
  );
}

function Card({ label, children }: { label?: string; children: ReactNode }) {
  return (
    <div className="g-card g-skel-card" role={label ? "status" : undefined} aria-live={label ? "polite" : undefined} data-testid={label ? "card-loading" : undefined}>
      {label ? <span className="tn-sr">{label}</span> : null}
      {children}
    </div>
  );
}

/** A plan: its question, then places to pick from. `art={false}`: a list with no pictures. */
export function PlanCardSkeleton({ label, art = true }: { label: string; art?: boolean }) {
  return (
    <Card label={label}>
      <Bar w="55%" h="1.5rem" />
      {[0, 1].map((i) => (
        <div key={i} className="g-skel-row" aria-hidden>
          {art ? <span className="g-skel g-skel-art" /> : null}
          <div className="g-skel-lines">
            <Bar w="70%" />
            <Bar w="45%" />
          </div>
        </div>
      ))}
    </Card>
  );
}

/** A party answer: the question, the three answers, the button. */
export function RsvpCardSkeleton({ label }: { label: string }) {
  return (
    <Card label={label}>
      <Bar w="55%" h="1.5rem" />
      <div className="g-row" aria-hidden>
        <Bar w="6rem" h="2.5rem" />
        <Bar w="6rem" h="2.5rem" />
        <Bar w="6rem" h="2.5rem" />
      </div>
      <Bar w="8rem" h="3.25rem" />
    </Card>
  );
}

/** Where it is: the pin and two lines. */
export function WhereSkeleton() {
  return (
    <div className="g-card g-skel-row" aria-hidden>
      <Bar w="1.375rem" h="1.375rem" round />
      <div className="g-skel-lines">
        <Bar w="30%" />
        <Bar w="80%" />
      </div>
    </div>
  );
}

/** The form to host a party: its title and first fields. */
export function HostFormSkeleton() {
  return (
    <div className="c-wrap c-narrow g-skel-form" data-testid="host-loading">
      <span className="tn-sr" role="status">Loading…</span>
      {/* Busy is the grey blocks only: on the whole area it could hold back the word above. */}
      <div className="c-stack" aria-busy="true">
        <Bar w="45%" h="2rem" />
        <Bar w="80%" />
        {[0, 1, 2].map((i) => (
          <div key={i} className="g-skel-lines" aria-hidden>
            <Bar w="30%" />
            <Bar h="3rem" />
          </div>
        ))}
      </div>
    </div>
  );
}
