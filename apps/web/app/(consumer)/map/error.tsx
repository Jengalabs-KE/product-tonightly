"use client";
// A search page that broke while rendering (the route's own failures show a notice in the page).
import { Button, Notice, Text } from "@tonightly/ui-web";

export default function MapError({ reset }: { error: Error; reset: () => void }) {
  return (
    <div className="c-wrap" data-testid="map-crash">
      <Text variant="title-1" as="h1">Map</Text>
      <Notice tone="warning">The map hit a problem. Nothing was lost.</Notice>
      <Button size="sm" onClick={reset}>Try again</Button>
    </div>
  );
}
