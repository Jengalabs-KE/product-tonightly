import type { Metadata } from "next";
import { MenuPage } from "../../../_components/menu/MenuPage";

export const metadata: Metadata = { title: "Menu and allergens" };

export default function Page() {
  return <MenuPage />;
}
