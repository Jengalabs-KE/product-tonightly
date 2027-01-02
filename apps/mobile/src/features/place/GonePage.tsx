/** A place or event that is not there any more: what is so, and one way on. Trying again would not help. */
import { EmptyState } from "@tonightly/ui-native/v2";

export function GonePage({ title, body, onSearch }: { title: string; body?: string; onSearch: () => void }) {
  return <EmptyState icon="magnifying-glass" title={title} body={body} action="Search Plansy" onAction={onSearch} />;
}
