import type { Metadata } from "next";
import { PlusNotOpenView } from "@/src/consumer/plus/Plus";

export const metadata: Metadata = { title: "Payment is not open yet", robots: { index: false } };

export default function PlusNotOpenPage() {
  return <PlusNotOpenView />;
}
