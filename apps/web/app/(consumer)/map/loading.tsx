import { FindLoading } from "@/src/consumer/components/FindLoading";

export default function MapLoading() {
  return (
    <div className="c-wrap" aria-busy="true" data-testid="map-loading">
      <h1 className="tn-sr">Map</h1>
      <p role="status" className="tn-sr">Loading the map…</p>
      <FindLoading map />
    </div>
  );
}
