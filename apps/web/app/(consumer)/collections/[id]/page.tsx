// One collection: a published one by its ID, or one of the six occasions by its name.
import type { Metadata } from "next";
import Link from "next/link";
import { Notice, Text } from "@tonightly/ui-web";
import { CollectionRows } from "@/src/consumer/components/CollectionRows";
import { collectionHref, loadCollection } from "@/src/consumer/lib/collections";
import { serverApi } from "@/src/consumer/lib/server-api";

export const dynamic = "force-dynamic";

type Props = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  const view = await loadCollection(serverApi(300), id);
  if (view.state !== "ok") return { title: "Collection", robots: { index: false } };
  return { title: `${view.title} in Nairobi`, description: view.blurb ?? `${view.title}: places and events on Plansy.`, alternates: { canonical: collectionHref(id) } };
}

export default async function CollectionPage({ params }: Props) {
  const { id } = await params;
  const view = await loadCollection(serverApi(300), id);

  return (
    <div className="c-wrap" style={{ paddingTop: "1.5rem", paddingBottom: "2rem" }}>
      <p style={{ margin: 0 }}>
        <Link href="/#collections" className="tn-t-label">← All collections</Link>
      </p>
      {view.state === "ok" ? (
        <>
          <Text variant="title-1" as="h1">{view.title}</Text>
          {view.blurb ? <p className="c-muted">{view.blurb}</p> : null}
          <CollectionRows rows={view.rows} now={new Date()} />
        </>
      ) : view.state === "down" ? (
        <>
          <Text variant="title-1" as="h1">Collection</Text>
          <Notice tone="warning">We can&apos;t reach our listings right now. Try again in a moment.</Notice>
        </>
      ) : (
        <>
          <Text variant="title-1" as="h1">This collection isn&apos;t available right now</Text>
          <p className="c-muted">It may be getting a fresh check, or what was in it has finished.</p>
          <p>
            <Link href="/">Back to home</Link> · <Link href="/explore">Explore places</Link> · <Link href="/events">See events</Link>
          </p>
        </>
      )}
    </div>
  );
}
