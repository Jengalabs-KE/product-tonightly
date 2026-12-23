/**
 * The phone's own tools the night uses: opening links in other apps, the share sheet, the calendar
 * file and local alerts for the home-safe check. Behind one interface so screen tests can see what
 * would have opened, and so nothing here runs a network call of its own.
 *
 * The calendar file on a phone needs `expo-file-system` and `expo-sharing`, which are not in
 * apps/mobile/package.json yet (request to the integrator). They are loaded only if present; until
 * then the phone opens Google Calendar's "add event" page instead. The web preview downloads the
 * .ics file.
 */
import * as Notifications from "expo-notifications";
import { Linking, Platform, Share } from "react-native";

declare const require: (id: string) => unknown;

export interface NightDevice {
  open(url: string): Promise<boolean>;
  share(text: string, title?: string): Promise<void>;
  /** Saves or shares the .ics file. False when the phone cannot, so the caller can fall back. */
  calendarFile(name: string, ics: string): Promise<boolean>;
  /** Local alerts for the home-safe check. Returns false when the phone won't show them. */
  scheduleAlerts(planId: string, times: readonly number[], words: { title: string; body: string; url: string }): Promise<boolean>;
  /** Throws when the phone would not cancel one. */
  cancelAlerts(planId: string): Promise<void>;
  /** Copies text where the phone allows it (the web preview, or a phone with `expo-clipboard`); false otherwise. */
  copy(text: string): Promise<boolean>;
}

type Clipboard = { setStringAsync(text: string): Promise<boolean | void> };
type FileSystem = { cacheDirectory: string | null; writeAsStringAsync(uri: string, s: string): Promise<void> };
type Sharing = { isAvailableAsync(): Promise<boolean>; shareAsync(uri: string, o?: { mimeType?: string; UTI?: string; dialogTitle?: string }): Promise<void> };

// Literal names: the bundler resolves each require at build time and lets a missing one throw at run time.
function loadFileSystem(): FileSystem | null {
  try {
    return require("expo-file-system/legacy") as FileSystem;
  } catch {
    try {
      return require("expo-file-system") as FileSystem;
    } catch {
      return null;
    }
  }
}

function loadClipboard(): Clipboard | null {
  try {
    return require("expo-clipboard") as Clipboard;
  } catch {
    return null;
  }
}

function loadSharing(): Sharing | null {
  try {
    return require("expo-sharing") as Sharing;
  } catch {
    return null;
  }
}

/** Our own IDs, so a check set before the app restarted can still be cancelled. */
const alertId = (planId: string, i: number) => `homesafe-${planId}-${i}`;
const MAX_ALERTS = 3;

export const phoneDevice: NightDevice = {
  async open(url) {
    try {
      await Linking.openURL(url);
      return true;
    } catch {
      return false;
    }
  },
  async share(text, title) {
    try {
      await Share.share(Platform.OS === "ios" ? { message: text } : { message: text, title });
    } catch {
      // The person closed the sheet, or the browser has no share: nothing to do.
    }
  },
  async calendarFile(name, ics) {
    if (Platform.OS === "web") {
      try {
        const blob = new Blob([ics], { type: "text/calendar;charset=utf-8" });
        const href = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = href;
        a.download = name;
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(href), 10_000);
        return true;
      } catch {
        return false;
      }
    }
    const fs = loadFileSystem();
    const sharing = loadSharing();
    if (!fs?.cacheDirectory || !sharing) return false;
    try {
      if (!(await sharing.isAvailableAsync())) return false;
      const uri = `${fs.cacheDirectory}${name}`;
      await fs.writeAsStringAsync(uri, ics);
      await sharing.shareAsync(uri, { mimeType: "text/calendar", UTI: "com.apple.ical.ics", dialogTitle: "Add to calendar" });
      return true;
    } catch {
      return false;
    }
  },
  async scheduleAlerts(planId, times, words) {
    if (Platform.OS === "web") return false;
    try {
      const p = await Notifications.getPermissionsAsync();
      if (!p.granted) return false;
      await phoneDevice.cancelAlerts(planId).catch(() => undefined);
      let i = 0;
      for (const at of times.slice(0, MAX_ALERTS)) {
        if (at <= Date.now()) continue;
        await Notifications.scheduleNotificationAsync({
          identifier: alertId(planId, i++),
          content: { title: words.title, body: words.body, data: { url: words.url } },
          trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: new Date(at), channelId: "plans" },
        });
      }
      return true;
    } catch {
      return false;
    }
  },
  async cancelAlerts(planId) {
    if (Platform.OS === "web") return;
    await Promise.all(Array.from({ length: MAX_ALERTS }, (_, i) => Notifications.cancelScheduledNotificationAsync(alertId(planId, i))));
  },
  async copy(text) {
    try {
      if (Platform.OS === "web") {
        const nav = (globalThis as { navigator?: { clipboard?: { writeText(t: string): Promise<void> } } }).navigator;
        if (!nav?.clipboard) return false;
        await nav.clipboard.writeText(text);
        return true;
      }
      // `expo-clipboard` is not an app dependency yet: used when the build has it, else the caller opens the share sheet.
      const clip = loadClipboard();
      if (!clip) return false;
      await clip.setStringAsync(text);
      return true;
    } catch {
      return false;
    }
  },
};

/** For screen tests: records what would have opened. */
export function fakeDevice(o: { alerts?: boolean; calendarFile?: boolean; clipboard?: boolean } = {}): NightDevice & {
  opened: string[];
  shared: string[];
  copied: string[];
  files: Array<{ name: string; ics: string }>;
  alerts: Map<string, number[]>;
} {
  const d = {
    opened: [] as string[],
    shared: [] as string[],
    copied: [] as string[],
    files: [] as Array<{ name: string; ics: string }>,
    alerts: new Map<string, number[]>(),
    async open(url: string) {
      d.opened.push(url);
      return true;
    },
    async share(text: string) {
      d.shared.push(text);
    },
    async calendarFile(name: string, ics: string) {
      if (o.calendarFile === false) return false;
      d.files.push({ name, ics });
      return true;
    },
    async scheduleAlerts(planId: string, times: readonly number[]) {
      if (o.alerts === false) return false;
      d.alerts.set(planId, [...times]);
      return true;
    },
    async cancelAlerts(planId: string) {
      d.alerts.delete(planId);
    },
    async copy(text: string) {
      if (!o.clipboard) return false;
      d.copied.push(text);
      return true;
    },
  };
  return d;
}
