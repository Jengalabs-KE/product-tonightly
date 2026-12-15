import type { Metadata } from "next";
import { PlusUpgradeView } from "@/src/consumer/plus/Plus";

export const metadata: Metadata = { title: "Plansy Plus", robots: { index: false } };

export default function PlusUpgradePage() {
  return <PlusUpgradeView />;
}
