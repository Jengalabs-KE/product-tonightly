/**
 * B17 Seen, and the host for B17's other social pages until B12 adds their own routes
 * (see ../me/nav.ts): `/seen?view=take|write|takes|user|crews|people`.
 */
import { useLocalSearchParams } from "expo-router";
import { CrewsScreen, PeopleScreen, UserScreen } from "../me";
import { param } from "../me/nav";
import { NewTakeScreen, PlaceTakesScreen, TakeScreen } from "../takes";
import { SeenFeedScreen } from "./Feed";

export { SeenFeedScreen } from "./Feed";

type P = Record<string, string | string[] | undefined>;

export function SeenScreen() {
  const params = useLocalSearchParams<P>();
  switch (param(params.view)) {
    case "take":
      return <TakeScreen params={params} />;
    case "write":
      return <NewTakeScreen params={params} />;
    case "takes":
      return <PlaceTakesScreen params={params} />;
    case "user":
      return <UserScreen params={params} />;
    case "crews":
      return <CrewsScreen />;
    case "people":
      return <PeopleScreen params={params} />;
    default:
      return <SeenFeedScreen />;
  }
}
