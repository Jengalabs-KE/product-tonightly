import { afterAll, describe, expect, it } from "vitest";
// Until B09 exports ./notify from @tonightly/contracts' index (STATUS.md request), read the file directly.
import { ActivityList, DryRunReport, NotificationSettings, NotificationType, notifyRoutes, UpdateNotificationSettingBody } from "../../../../packages/contracts/src/notify";
import { getSettings, listActivity, updateSetting } from "../../src/api";
import { CATALOGUE } from "../../src/catalogue";
import { MockPush } from "../../src/channels/mock";
import { DEFAULT_CONFIG } from "../../src/config";
import { dryRunWeek } from "../../src/dry-run";
import { Notifier } from "../../src/service";
import { zoned } from "../../src/time";
import { closeAll, person, plan, service } from "./world";

afterAll(closeAll);

describe("services/notify answers in the contract's shapes", () => {
  it("every catalogue type is a valid NotificationType", () => {
    for (const d of CATALOGUE) expect(NotificationType.safeParse(d.type).success, d.type).toBe(true);
  });
  it("settings, Activity and the dry run parse", async () => {
    const a = await person("Wanjiru");
    const p = await plan(a, { start: zoned("2027-02-06", "20:00", "Africa/Nairobi"), status: "locked" });
    const now = zoned("2027-02-05", "14:00", "Africa/Nairobi");
    await new Notifier({ db: service(), push: new MockPush(), clock: () => now, config: DEFAULT_CONFIG }).send({ userId: a.id, type: "plan_locked", payload: { planId: p.id } });
    const body = UpdateNotificationSettingBody.parse({ quietHours: { from: 1320, to: 420 } });
    await updateSetting(service(), a.id, "all", body);
    const settings = await getSettings(service(), a.id);
    expect(() => NotificationSettings.parse(settings)).not.toThrow();
    const act = await listActivity(service(), a.id);
    expect(act.items).toHaveLength(1);
    expect(() => ActivityList.parse(act)).not.toThrow();
    const report = await dryRunWeek(service(), a.id, { from: zoned("2027-02-05", "00:00", "Africa/Nairobi"), days: 2, config: DEFAULT_CONFIG });
    expect(() => DryRunReport.parse(report)).not.toThrow();
  });
  it("the routes are user-only, except the dry run (ops and founder)", () => {
    for (const [name, r] of Object.entries(notifyRoutes)) {
      if (name === "notifyDryRun") expect(r).toMatchObject({ access: "staff", staffRoles: ["ops", "founder"] });
      else expect(r.access, name).toBe("user");
    }
  });
});
