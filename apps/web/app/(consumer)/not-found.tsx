import { EmptyState, Text } from "@tonightly/ui-web";
import { ButtonLink } from "@/src/consumer/components/links";

export default function NotFound() {
  return (
    <div className="c-wrap c-narrow c-stack" style={{ paddingTop: "2rem", alignItems: "center", textAlign: "center" }}>
      <Text variant="title-1" as="h1">We can&apos;t find that page</Text>
      <EmptyState kind="no-results" title="It may have moved or closed." body="Try Explore, or ask Tilly." />
      <ButtonLink href="/explore">Explore Nairobi</ButtonLink>
    </div>
  );
}
