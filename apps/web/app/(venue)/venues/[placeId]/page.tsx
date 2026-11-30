import type { Metadata } from "next";
import { ListingPage } from "../../_components/listing/ListingPage";

export const metadata: Metadata = { title: "Listing" };

export default function Page() {
  return <ListingPage />;
}
