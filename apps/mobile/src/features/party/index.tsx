// Parties on the phone (V14, PW): host a party, share its link, see answers. Guests answer on the
// web (/party/<code>). Route files in app/ re-export these (see README.md for the three lines).
// While parties are off (./on.ts) every one of them is the ordinary "We can't find that page".
import type { ComponentType } from "react";
import { NotFoundScreen } from "@/src/shell/NotFound";
import { partiesInApp } from "./on";
import { NewPartyScreen as NewParty } from "./screens/NewParty";
import { PartiesScreen as Parties } from "./screens/Parties";
import { PartyScreen as Party } from "./screens/Party";

const whenOn = (Screen: ComponentType) => function PartyRoute() {
  return partiesInApp() ? <Screen /> : <NotFoundScreen />;
};

export const NewPartyScreen = whenOn(NewParty);
export const PartyScreen = whenOn(Party);
export const PartiesScreen = whenOn(Parties);
export { NEW_PARTY_PATH } from "./screens/Parties";
