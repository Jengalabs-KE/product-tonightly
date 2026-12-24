// The Activity list's "Show more": the place in the list the server hands out must be one the
// contract takes back (packages/contracts/src/notify.ts, ActivityQuery).
import { ActivityQuery } from "@tonightly/contracts";
import { describe, expect, it } from "vitest";
import { listActivity, parseCursor } from "../src/api";
import type { NotifyDb } from "../src/db";

const ID = "00000000-0000-4000-8000-000000000009";
const USER = "00000000-0000-4000-8000-000000000001";

/** A database that answers with these rows, newest first. */
const dbWith = (createdKey: string): NotifyDb =>
  ({
    service: async () =>
      [1, 2].map(() => ({
        id: ID, type: "plan_invite", content: { title: "You're invited", body: "You in?", url: "tonightly://tonight" },
        createdAt: new Date("2027-02-05T11:00:00.000Z"), createdKey, openedAt: null,
      })),
  }) as unknown as NotifyDb;

describe("Show more", () => {
  // As Postgres prints a timestamptz: in UTC, and in zones with hour and part-hour offsets.
  it.each(["2027-02-05 11:00:00.123456+00", "2027-02-05 14:00:00.123456+03", "2027-02-05 16:30:00.123456+05:30"])(
    "takes back the next page's place for a row made at %s",
    async (createdKey) => {
      const { nextBefore } = await listActivity(dbWith(createdKey), USER, { limit: 1 });
      const q = ActivityQuery.safeParse({ before: nextBefore, limit: "30" });
      expect(q.error?.issues).toBeUndefined();
      expect(parseCursor(q.data!.before)).toEqual({ at: createdKey, id: ID });
    },
  );
});
