// The shape of search and the map while they load: the page's own rows at their real heights, still, so nothing jumps.
import { Skeleton } from "@tonightly/ui-web";

export function FindLoading({ map }: { map: boolean }) {
  return (
    <div aria-hidden>
      <div className={map ? "c-toolbar c-toolbar-map" : "c-toolbar"}>
        {map ? null : <div className="c-row-between c-find-head"><Skeleton width="45%" height={38} /><Skeleton width={90} height={38} radius="var(--radius-pill)" /></div>}
        <div className="c-find-row"><div className="c-find"><Skeleton height={52} radius="1rem" /></div>{map ? <Skeleton width={84} height={38} radius="var(--radius-pill)" /> : null}</div>
        <div className="c-pickrow">{[86, 108, 98, 60].map((w) => <Skeleton key={w} width={w} height={32} radius="var(--radius-pill)" />)}</div>
      </div>
      {map ? <div className="c-map" style={{ marginTop: "0.5rem" }} /> : <div className="c-told"><Skeleton width={90} height={16} />{[0, 1, 2, 3].map((n) => <Skeleton key={n} height={130} radius="var(--radius-lg)" />)}</div>}
    </div>
  );
}
