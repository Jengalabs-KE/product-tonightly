/**
 * B17 Seen, and the host for B17's other social pages until B12 adds their own routes
 * (see ../me/nav.ts): `/seen?view=feed|take|write|takes|user|crews|people|mine`, plus this folder's own
 * `/seen?view=find` (find friends) and `/seen?view=invite&token=…` (a friend's invite link; links.ts).
 */
import { TakesFeed } from "../takes/Feed";
import { useLocalSearchParams } from "expo-router";
import { CrewsScreen, MineScreen, PeopleScreen, UserScreen } from "../me";
import { param } from "../me/nav";
import { NewTakeScreen, PlaceTakesScreen, TakeScreen } from "../takes";
import { SeenFeedScreen } from "./Feed";
import { FindFriendsScreen } from "./FindFriends";
import { InviteScreen } from "./Invite";

export { SeenFeedScreen } from "./Feed";
export { FindFriendsScreen } from "./FindFriends";
export { InviteScreen } from "./Invite";

type P = Record<string, string | string[] | undefined>;

export function SeenScreen() {
  const params = useLocalSearchParams<P>();
  switch (param(params.view)) {
    case "feed":
      return <TakesFeed />;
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
    case "mine":
      return <MineScreen params={params} />;
    case "people":
      return <PeopleScreen params={params} />;
    case "find":
      return <FindFriendsScreen />;
    case "invite":
      return <InviteScreen token={param(params.token) ?? ""} />;
    default:
      return <SeenFeedScreen />;
  }
}
