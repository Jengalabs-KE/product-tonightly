// Any address that matches no page. Shared by every route group, so it stands alone (no session).
import "@/src/consumer/consumer.css";
import type { Metadata } from "next";
import { EmptyState, Text } from "@tonightly/ui-web";
import { AskForm } from "@/src/consumer/components/AskForm";
import { ButtonLink } from "@/src/consumer/components/links";
import { Logo } from "@/src/consumer/components/Logo";

export const metadata: Metadata = { title: "Page not found", robots: { index: false } };

export default function NotFound() {
  return (
    <main className="c-wrap c-narrow c-stack" style={{ paddingTop: "1.5rem", alignItems: "center", textAlign: "center" }}>
      <Logo />
      <Text variant="title-1" as="h1">We can&apos;t find that page</Text>
      <EmptyState kind="no-results" title="It may have moved or closed." body="Try Explore, or ask Tilly." />
      <div style={{ width: "100%" }}><AskForm id="nf-ask" /></div>
      <ButtonLink href="/explore">Explore Nairobi</ButtonLink>
    </main>
  );
}
