import { loadU1, scenarioOf } from "../../_lib/u1/load";
import { EventsView, eventChipOf } from "../EventsDataView";

type SP = Record<string, string | string[] | undefined>;

export default async function U1EventsPage({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const now = new Date();
  return <EventsView data={await loadU1(scenarioOf(sp.state), now)} chip={eventChipOf(sp.chip)} now={now} />;
}
