"use client";
import { Button, Text } from "@tonightly/ui-web";

/** Something failed while loading a venue page (the claim link's listing, for example). */
export default function VenueError({ reset }: { error: Error; reset: () => void }) {
  return (
    <main className="v-narrow" id="main">
      <section className="v-card" aria-labelledby="v-err">
        <Text variant="title-2" as="h1" id="v-err">We couldn&apos;t open this page</Text>
        <Text variant="body" color="text-2" as="p">That&apos;s on our side. Try again in a moment. If it keeps happening, start again from <a href="/venues">Your venues</a>.</Text>
        <div className="v-actions"><Button onClick={reset}>Try again</Button></div>
      </section>
    </main>
  );
}
