// The app is called Plansy. This fails when the old working name comes back anywhere a user, a guest,
// a venue or staff could read it: screens, titles, messages, templates, store copy, file names.
// Code names stay (package names, variables, database names, storage keys, the app's slug and scheme),
// and each kind is listed below. Add to the list only for a name no person ever reads.
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const ROOT = fileURLToPath(new URL("../../", import.meta.url));

const AREAS = [
  "apps/web", "apps/mobile", "apps/admin", "apps/api/src",
  "packages/ui-web", "packages/ui-native", "packages/contracts/src",
  "services/notify", "services/whatsapp", "services/agents/src", "services/payments/src", "services/trust/src",
  "docs/store", "scripts/render-icons.mjs",
];

const OLD = /tonightly/i;

/** Code names, anywhere. All are case-sensitive, so a capitalised name in a sentence never passes. */
const CODE_NAMES: RegExp[] = [
  /@tonightly\//g, // workspace packages
  /\b(?:NEXT_PUBLIC_)?TONIGHTLY_[A-Z0-9_]+/g, // environment variables
  /\btonightly_[a-z0-9_]+/g, // databases, Python modules, enum values
  /_tonightly\b/g, // database containers
  /\btonightly:\/\//g, // the app's deep link scheme
  /\(\?:tonightly\|plansy\)/g, // a link pattern that accepts both schemes
  // Storage keys on the phone and database session settings.
  /\btonightly\.(?:session|first-open-seen|onboarding|device-id|ask|hub|settings|low-data|night|plan\.outbox|actor|source|admin_listing|appeal_notice|wa_writer|notify_dry_run|storage_reason|terms\.accepted)\b/g,
  /\btonightly-(?:api|notify)\b/g, // token issuer and service names
  /\b(?:ratings|r|o)\??\.tonightly\b/g, // the API's rating field, read
  /\btonightly: (?=z\.|\{)/g, // the API's rating field, declared
  /\btonightly(?:Rating|Shortcodes)\b/g, // code identifiers
  /\bstaff\.tonightly\.test\b/g, // made-up staff emails in the admin seed
  /https:\/\/tonightly\.invalid\b/g, // a base URL used only to parse paths
  /\.replace\(\/(?:\\b)?Tonightly(?:\\b)?\/g, "Plansy"\)/g, // guards that turn the old name into the new one
];

/** Code names allowed in one file only. */
const CODE_NAMES_IN: Record<string, RegExp[]> = {
  "apps/mobile/app.json": [/"(?:slug|scheme)": "tonightly"/g],
  "apps/mobile/src/shell/links.ts": [/\bSCHEME = "tonightly"/g],
  // A made-up API reply: the rating field, spelled as the API sends it and the web reads it.
  "apps/web/scripts/first-screen-replies.json": [/"tonightly": \{/g],
  // The calendar event id. Calendars use it to match an event they already hold, so it never changes.
  "apps/web/app/(guest)/_lib/ics.ts": [/\$\{esc\(e\.uid\)\}@tonightly\b/g],
  // Storage keys on the phone and in the browser. Renaming one would lose what a person has saved.
  "apps/mobile/src/features/onboarding/phoneKept.ts": [/"tonightly\.phone\.saves"/g],
  "apps/mobile/src/features/settings/appearance.ts": [/"tonightly\.(?:theme|reduce-motion)"/g],
  "apps/mobile/src/features/suggest/afterSave/controller.ts": [/`tonightly\.aftersave\.(?:settings|last-tray)\.\$\{who\}`/g],
  "apps/web/src/consumer/session/SignIn.tsx": [/`tonightly\.terms\.\$\{userId\}`/g, /"tonightly\.web\.answers"/g],
  "apps/web/src/consumer/session/terms.ts": [/`tonightly\.terms\.\$\{userId\}`/g],
  "apps/web/src/consumer/session/browserKept.ts": [/"tonightly\.browser\.saves"/g],
  "apps/mobile/src/features/plan/data/remindSheet.ts": [/`tonightly\.plan\.remind-sheet\.\$\{userId\}`/g],
  "apps/mobile/src/shell/leaving.ts": [/"tonightly\.leaving"/g],
  "apps/mobile/src/shell/push.ts": [/"tonightly\.push(?:-stop)?"/g],
  "apps/web/src/consumer/session/SessionProvider.tsx": [/"tonightly\.web\.answers"/g],
  // The pattern that picks which stored keys to clear at sign-out.
  "apps/web/src/consumer/session/browserKeys.ts": [/\/\^\(tn\|tonightly\|plansy\)\\\.\//g, /\/\^tonightly\\\.terms\\\.\//g],
  // More storage keys, each only as written.
  "apps/mobile/src/features/tonight/planHeld.ts": [/`tonightly\.today\.plan\.\$\{userId\}`/g],
  "apps/web/app/(guest)/_lib/store.ts": [/`tonightly\.terms\.\$\{userId\}`/g],
  "apps/web/src/consumer/me/tillyAnswer.ts": [/"tonightly\.tilly-known"/g],
};

/** Not read by anyone outside the team: tests, developer tools and developer notes. */
function skipped(path: string): boolean {
  if (/\.(png|jpe?g|gif|webp|ico|ttf|otf|woff2?|m4a|mp3|mp4|pdf|zip)$/i.test(path)) return true;
  if (/(^|\/)(test|tests|__tests__|_tests|test-offline|__snapshots__|__fixtures__|fixtures|e2e|_e2e|dev)\//.test(path)) return true;
  if (/\.(test|spec)\.[a-z]+$/.test(path)) return true;
  if (/(^|\/)(package\.json|\.env[^/]*)$/.test(path)) return true;
  // Markdown is developer notes, except the store pages and the WhatsApp wording sent to Meta.
  return path.endsWith(".md") && !path.startsWith("docs/store/") && !path.startsWith("services/whatsapp/meta/");
}

function leftover(path: string, line: string): boolean {
  let rest = line;
  for (const allowed of [...CODE_NAMES, ...(CODE_NAMES_IN[path] ?? [])]) rest = rest.replace(allowed, "");
  return OLD.test(rest);
}

const files = execFileSync("git", ["ls-files", "-z", "--cached", "--others", "--exclude-standard", "--", ...AREAS], { cwd: ROOT, encoding: "utf8", maxBuffer: 32 * 1024 * 1024 })
  .split("\0")
  .filter((f) => f && existsSync(ROOT + f));

describe("the old name is not shown to anyone", () => {
  const read = files.filter((f) => !skipped(f));

  it("looks at every area", () => {
    for (const area of AREAS) expect(read.some((f) => f === area || f.startsWith(`${area}/`)), area).toBe(true);
    expect(read.length).toBeGreaterThan(500);
  });

  it("no file is named after it", () => {
    expect(files.filter((f) => OLD.test(f))).toEqual([]);
  });

  it("no line of screen text, message, template or store copy says it", () => {
    const hits: string[] = [];
    for (const file of read) {
      readFileSync(ROOT + file, "utf8").split("\n").forEach((line, i) => {
        if (leftover(file, line)) hits.push(`${file}:${i + 1}: ${line.trim().slice(0, 160)}`);
      });
    }
    expect(hits).toEqual([]);
  });

  it("would catch it in the places it used to be", () => {
    for (const visible of [
      "Your Tonightly code is 123456.", "Tilly, Tonightly's booking assistant", "<h1>TONIGHTLY</h1>",
      'aria-label="Tonightly home"', 'a.download = "tonightly-plan.ics";', "https://tonightly.example/p/K7Q2XD",
      '"name": "tonightly",', "On tonightly.", "senderName: e.SMS_SENDER_NAME ?? \"Tonightly\"",
    ]) expect(leftover("apps/web/x.tsx", visible), visible).toBe(true);
  });

  it("leaves code names and the ordinary word tonight alone", () => {
    for (const code of [
      'import { Mark } from "@tonightly/ui-web";', "process.env.TONIGHTLY_DB_URL", 'const KEY = "tonightly.session";',
      "tonightly://plan/1", 'export const ISSUER = "tonightly-api";', "What's on tonight?",
    ]) expect(leftover("apps/web/x.tsx", code), code).toBe(false);
    expect(leftover("apps/mobile/app.json", '    "slug": "tonightly",')).toBe(false);
    // A storage key is allowed only as written, in its own file.
    const theme = "apps/mobile/src/features/settings/appearance.ts";
    expect(leftover(theme, 'export const THEME_KEY = "tonightly.theme";')).toBe(false);
    expect(leftover(theme, 'export const OTHER_KEY = "tonightly.other";')).toBe(true);
    expect(leftover("apps/web/x.tsx", 'const KEY = "tonightly.theme";')).toBe(true);
  });
});
