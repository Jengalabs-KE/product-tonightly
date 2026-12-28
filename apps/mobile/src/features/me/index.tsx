/**
 * B17 Me: your profile (the Me tab), someone else's profile, people and Crews.
 * The tab keeps a way to sign in when signed out (B12's stub did; Settings has Sign out).
 */
import { useLocalSearchParams } from "expo-router";
import { NotFoundScreen } from "@/src/shell/NotFound";
import { isUuid, param } from "./nav";
import { CrewsList, PeopleList, UserProfile } from "./People";
import { MeProfile, Mine } from "./Profile";

export { CrewsList, PeopleList, UserProfile } from "./People";
export { MeProfile } from "./Profile";

type P = Record<string, string | string[] | undefined>;

export function MeScreen() {
  return <MeProfile />;
}

/** Someone's profile: `id`. */
export function UserScreen({ params: given }: { params?: P } = {}) {
  const local = useLocalSearchParams<P>();
  const id = param((given ?? local).id);
  return isUuid(id) ? <UserProfile userId={id} /> : <NotFoundScreen />;
}

/** `list`: followers or following. */
export function PeopleScreen({ params: given }: { params?: P } = {}) {
  const local = useLocalSearchParams<P>();
  const list = param((given ?? local).list);
  return <PeopleList list={list === "followers" ? "followers" : "following"} />;
}

/** `list`: your Takes, your saved places or your lists, pushed over Me. */
export function MineScreen({ params: given }: { params?: P } = {}) {
  const local = useLocalSearchParams<P>();
  const list = param((given ?? local).list);
  return <Mine list={list === "spots" || list === "lists" ? list : "takes"} />;
}

export function CrewsScreen() {
  return <CrewsList />;
}
