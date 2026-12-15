import type { Metadata } from "next";
import { PlusCompareView } from "@/src/consumer/plus/Plus";

export const metadata: Metadata = { title: "Plansy plans", robots: { index: false } };

export default function PlusComparePage() {
  return <PlusCompareView />;
}
