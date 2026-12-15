import { loadU1, scenarioOf } from "../../../_lib/u1/load";
import { EventPageView } from "../../EventsDataView";

type SP = Record<string, string | string[] | undefined>;

export default async function U1EventPage({ params, searchParams }: { params: Promise<{ eventId: string }>; searchParams: Promise<SP> }) {
  const [{ eventId }, sp] = await Promise.all([params, searchParams]);
  const now = new Date();
  return <EventPageView data={await loadU1(scenarioOf(sp.state), now)} eventId={eventId} now={now} />;
}
