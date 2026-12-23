// The map's still drawing (explore/motion.css) holds its place until the map is here.
import { Text } from "@tonightly/ui-web";
import "../explore/motion.css";

export default function MapLoading() {
  return (
    <div className="c-wrap" aria-busy="true" data-testid="map-loading">
      <Text variant="title-1" as="h1">Map</Text>
      <div className="c-map" aria-label="Loading the map" />
    </div>
  );
}
