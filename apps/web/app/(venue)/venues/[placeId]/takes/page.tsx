import type { Metadata } from "next";
import { TakesPage } from "../../../_components/takes/TakesPage";

export const metadata: Metadata = { title: "Takes" };

export default function Page() {
  return <TakesPage />;
}
