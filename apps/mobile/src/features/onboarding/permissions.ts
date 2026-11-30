import * as Contacts from "expo-contacts";
import * as Location from "expo-location";

/**
 * The phone's own permission pop-ups. Called only after the person said yes to our ask
 * (docs/legal/07 rule 6). Location is "while using the app" only, never "always".
 */
export interface Permissions {
  location(): Promise<boolean>;
  contacts(): Promise<boolean>;
}

export const devicePermissions: Permissions = {
  async location() {
    try {
      return (await Location.requestForegroundPermissionsAsync()).granted;
    } catch {
      return false;
    }
  },
  async contacts() {
    try {
      return (await Contacts.requestPermissionsAsync()).granted;
    } catch {
      return false;
    }
  },
};
