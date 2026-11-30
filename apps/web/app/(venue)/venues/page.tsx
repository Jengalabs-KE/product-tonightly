import type { Metadata } from "next";
import { VenueHome } from "../_components/VenueHome";

export const metadata: Metadata = { title: "Your venues" };

export default function VenuesPage() {
  return <VenueHome />;
}
