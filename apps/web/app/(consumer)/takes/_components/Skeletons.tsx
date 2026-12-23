// What shows while the Takes and Seen pages load (M9-12): grey blocks in the shape of the page. Nothing moves.
import { Skeleton } from "@tonightly/ui-web";

const col = (gap: number | string) => ({ display: "flex", flexDirection: "column", gap } as const);
const row = (gap: number | string) => ({ display: "flex", flexWrap: "wrap", alignItems: "center", gap } as const);

/** One Take card: who and where, the stars, a line of words, then what can be tapped. */
export function TakeCardSkeleton({ actions = true }: { actions?: boolean }) {
  return (
    <div className="c-panel-flat" style={col("0.75rem")}>
      <div style={{ ...row("0.75rem"), flexWrap: "nowrap" }}>
        <Skeleton width={36} height={36} radius={18} />
        <div style={{ ...col(8), flex: 1 }}><Skeleton width="55%" height={14} /><Skeleton width={96} height={14} /></div>
      </div>
      <Skeleton width="85%" height={16} />
      {actions ? <div style={row("0.5rem")}><Skeleton width={84} height={32} radius={16} /><Skeleton width={84} height={32} radius={16} /></div> : null}
    </div>
  );
}

export function TakeListSkeleton({ label, cards = 3, actions }: { label: string; cards?: number; actions?: boolean }) {
  return (
    <div role="progressbar" aria-label={label} aria-busy="true" style={col("0.75rem")}>
      {Array.from({ length: cards }, (_, i) => <TakeCardSkeleton key={i} actions={actions} />)}
    </div>
  );
}

/** People rows on Find friends: a face, a name, a line and the Follow button. */
export function PeopleSkeleton({ rows = 2 }: { rows?: number }) {
  return (
    <div role="progressbar" aria-label="Loading people" aria-busy="true" style={{ marginTop: "0.75rem" }}>
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} style={{ ...row("0.75rem"), flexWrap: "nowrap", minHeight: 58 }}>
          <Skeleton width={32} height={32} radius={16} />
          <div style={{ ...col(8), flex: 1 }}><Skeleton width="45%" height={14} /><Skeleton width="30%" height={12} /></div>
          <Skeleton width={72} height={32} radius={16} />
        </div>
      ))}
    </div>
  );
}

/** A friend's invite: their face, who invited you, one line and the button, centred as the page is. */
export function InviteSkeleton() {
  return (
    <div role="progressbar" aria-label="Loading the invite" aria-busy="true" style={{ ...col("0.875rem"), alignItems: "center", width: "100%" }}>
      <Skeleton width={64} height={64} radius={32} />
      <Skeleton width="80%" height={28} />
      <Skeleton width="90%" height={18} />
      <Skeleton width={160} height={44} radius={22} />
    </div>
  );
}

/** One Take on its own page: who, the stars, the words and the two buttons under them. */
export function TakePageSkeleton() {
  return (
    <div className="c-wrap c-narrow c-stack" role="progressbar" aria-label="Loading the Take" aria-busy="true" style={{ paddingTop: "1.5rem", maxWidth: 640 }}>
      <div style={col(8)}><Skeleton width="45%" height={14} /><Skeleton width={180} height={36} /><Skeleton width="55%" height={16} /></div>
      <div style={col(8)}><Skeleton height={16} /><Skeleton height={16} /><Skeleton width="65%" height={16} /></div>
      <div style={row("0.5rem")}><Skeleton width={120} height={36} radius={18} /><Skeleton width={120} height={36} radius={18} /></div>
    </div>
  );
}

/** "Did you go?": the question, one line and the two answers. */
export function AskSkeleton() {
  return (
    <div className="c-wrap c-narrow c-stack" role="progressbar" aria-label="Loading" aria-busy="true" style={{ paddingTop: "2rem", maxWidth: 560 }}>
      <Skeleton width="80%" height={34} />
      <Skeleton width="60%" height={18} />
      <div style={row("0.5rem")}><Skeleton width={128} height={44} radius={22} /><Skeleton width={148} height={44} radius={22} /></div>
    </div>
  );
}
