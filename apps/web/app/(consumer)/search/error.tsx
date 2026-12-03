"use client";
// A search page that broke while rendering (the route's own failures show a notice in the page).
import { Button, Notice, Text } from "@tonightly/ui-web";

export default function SearchError({ reset }: { error: Error; reset: () => void }) {
  return (
    <div className="c-wrap" data-testid="search-crash">
      <Text variant="title-1" as="h1">Search</Text>
      <Notice tone="warning">Search hit a problem. Nothing was lost.</Notice>
      <Button size="sm" onClick={reset}>Try again</Button>
    </div>
  );
}
